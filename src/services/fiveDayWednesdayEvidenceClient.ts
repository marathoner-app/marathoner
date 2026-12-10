import {
  decodeFiveDayWednesdayEvidence,
  type FiveDayWednesdayEvidence,
  type FiveDayWednesdayMutation,
} from "../domain/training/fiveDayWednesdayEvidence";
import type { WeekTransport } from "./reviewedWeekClient";

export type FiveDayWednesdayEvidenceSnapshot = FiveDayWednesdayEvidence & { readonly revision: number };

export type FiveDayWednesdayEvidenceRequest =
  | { action: "load"; expectedOwnerId: string }
  | { action: "save"; expectedOwnerId: string; expectedRevision: number; mutation: FiveDayWednesdayMutation; requestId: string };

export interface FiveDayWednesdayEvidenceClient {
  load(): Promise<FiveDayWednesdayEvidenceSnapshot | null>;
  save(expectedRevision: number, mutation: FiveDayWednesdayMutation, requestId: string): Promise<FiveDayWednesdayEvidenceSnapshot>;
}

function matchesSavedChoice(snapshot: FiveDayWednesdayEvidenceSnapshot, mutation: FiveDayWednesdayMutation) {
  if (snapshot.weekStart !== mutation.weekStart) return false;
  switch (mutation.kind) {
    case "clear": return snapshot.status === "unreported" && !snapshot.needsReview;
    case "skip": return snapshot.status === "skipped";
    case "confirm": return snapshot.creditedRunId === mutation.runId || snapshot.needsReview;
    // A replay can arrive after Track removed or relinked the confirmed activity.
    case "feedback": return snapshot.needsReview || (snapshot.creditedRunId === mutation.runId
      && snapshot.effort === mutation.effort && snapshot.recovery === mutation.recovery);
  }
}

export function createFiveDayWednesdayEvidenceClient(
  ownerId: string, transport: WeekTransport<FiveDayWednesdayEvidenceRequest>,
): FiveDayWednesdayEvidenceClient {
  function checkOwner() {
    if (!ownerId || transport.currentOwner() !== ownerId) {
      throw new Error("Your signed-in account changed. Reopen Training Check for this account.");
    }
  }
  async function request(envelope: FiveDayWednesdayEvidenceRequest) {
    checkOwner();
    const response = await transport.call(envelope);
    checkOwner();
    if (!response || typeof response !== "object" || !("evidence" in response)) {
      throw new Error("The Wednesday evidence service returned an unreadable response.");
    }
    if (response.evidence === null) return null;
    if (!response.evidence || typeof response.evidence !== "object" || !("revision" in response.evidence)) {
      throw new Error("The Wednesday evidence revision is missing.");
    }
    const { revision, ...projection } = response.evidence;
    if (typeof revision !== "number" || !Number.isSafeInteger(revision) || revision < 0) {
      throw new Error("The Wednesday evidence revision is invalid.");
    }
    return { ...decodeFiveDayWednesdayEvidence(projection), revision };
  }
  return {
    load: () => request({ action: "load", expectedOwnerId: ownerId }),
    async save(expectedRevision, mutation, requestId) {
      const saved = await request({ action: "save", expectedOwnerId: ownerId, expectedRevision, mutation, requestId });
      if (!saved || saved.revision !== expectedRevision + 1 || !matchesSavedChoice(saved, mutation)) {
        throw new Error("The Wednesday report could not be confirmed. Reopen Training Check.");
      }
      return saved;
    },
  };
}
