import type { FiveDayOutingEvidence, FiveDayOutingMutation } from "../domain/training/fiveDayWeekEvidence";
import type { WeekTransport } from "./reviewedWeekClient";

export type EvidenceSnapshot<Evidence> = Evidence & { readonly revision: number };

export type EvidenceRequest<Mutation> =
  | { action: "load"; expectedOwnerId: string }
  | { action: "save"; expectedOwnerId: string; expectedRevision: number; mutation: Mutation; requestId: string };

export interface FiveDayEvidenceClient<Evidence, Mutation> {
  load(): Promise<EvidenceSnapshot<Evidence> | null>;
  save(expectedRevision: number, mutation: Mutation, requestId: string): Promise<EvidenceSnapshot<Evidence>>;
}

type ReportedOuting = Pick<FiveDayOutingEvidence, "status" | "needsReview" | "creditedFromTrack" | "creditedRunId" | "effort" | "recovery">;

export function matchesSavedOuting(outing: ReportedOuting, mutation: FiveDayOutingMutation) {
  switch (mutation.kind) {
    case "clear": return !outing.needsReview && (outing.status === "unreported" || outing.creditedFromTrack === true);
    case "skip": return outing.status === "skipped";
    case "confirm": return outing.creditedRunId === mutation.runId || outing.needsReview;
    // A retry can arrive after Track removed or relinked a previously confirmed activity.
    case "feedback": return outing.needsReview || (
      outing.creditedRunId === mutation.runId && outing.effort === mutation.effort && outing.recovery === mutation.recovery
    );
  }
}

export function createFiveDayEvidenceClient<Evidence, Mutation>(
  ownerId: string, transport: WeekTransport<EvidenceRequest<Mutation>>,
  decode: (data: unknown) => Evidence, matchesChoice: (evidence: Evidence, mutation: Mutation) => boolean,
): FiveDayEvidenceClient<Evidence, Mutation> {
  function checkOwner() {
    if (!ownerId || transport.currentOwner() !== ownerId) {
      throw new Error("Your signed-in account changed. Reopen Training Check for this account.");
    }
  }
  async function request(envelope: EvidenceRequest<Mutation>) {
    checkOwner();
    const response = await transport.call(envelope);
    checkOwner();
    if (!response || typeof response !== "object" || !("evidence" in response)) {
      throw new Error("Training Check returned an unreadable response.");
    }
    if (response.evidence === null) return null;
    if (!response.evidence || typeof response.evidence !== "object" || !("revision" in response.evidence)) {
      throw new Error("The activity report revision is missing.");
    }
    const { revision, ...projection } = response.evidence;
    if (typeof revision !== "number" || !Number.isSafeInteger(revision) || revision < 0) {
      throw new Error("The activity report revision is invalid.");
    }
    return { ...decode(projection), revision };
  }
  return {
    load: () => request({ action: "load", expectedOwnerId: ownerId }),
    async save(expectedRevision, mutation, requestId) {
      const saved = await request({ action: "save", expectedOwnerId: ownerId, expectedRevision, mutation, requestId });
      if (!saved || saved.revision !== expectedRevision + 1 || !matchesChoice(saved, mutation)) {
        throw new Error("Your report could not be confirmed. Reopen Training Check.");
      }
      return saved;
    },
  };
}
