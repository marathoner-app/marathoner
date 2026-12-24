import { canonicalJson } from "../domain/materialCommands/contract";
import { evaluateFiveDayNextWeek, type FiveDayNextWeekAnswers, type FiveDayNextWeekChoice } from "../domain/training/fiveDayNextWeek";
import { decodeSavedFiveDayNextWeek, type FiveDayNextWeekApproval, type SavedFiveDayNextWeek } from "./fiveDayNextWeekDecision";
import type { FiveDayWeekEvidenceSnapshot } from "./fiveDayWeekEvidenceClient";
import type { WeekTransport } from "./reviewedWeekClient";

export type { SavedFiveDayNextWeek } from "./fiveDayNextWeekDecision";

export type FiveDayNextWeekRequest =
  | { action: "load"; expectedOwnerId: string }
  | { action: "save"; expectedOwnerId: string; expectedRevision: number; mutation: FiveDayNextWeekApproval; requestId: string };

export interface FiveDayNextWeekClient {
  load(): Promise<SavedFiveDayNextWeek | null>;
  save(evidence: FiveDayWeekEvidenceSnapshot, answers: FiveDayNextWeekAnswers, choice: FiveDayNextWeekChoice, requestId: string, expectedRevision?: number): Promise<SavedFiveDayNextWeek>;
}

export function createFiveDayNextWeekClient(ownerId: string, transport: WeekTransport<FiveDayNextWeekRequest>): FiveDayNextWeekClient {
  function checkOwner() {
    if (!ownerId || transport.currentOwner() !== ownerId) throw new Error("Your account changed. Reopen Training Check.");
  }
  async function request(envelope: FiveDayNextWeekRequest) {
    checkOwner();
    const result = await transport.call(envelope);
    checkOwner();
    if (!result || typeof result !== "object" || !("plan" in result)) throw new Error("The next-week response could not be read.");
    return result.plan === null ? null : decodeSavedFiveDayNextWeek(result.plan);
  }
  return {
    load: () => request({ action: "load", expectedOwnerId: ownerId }),
    async save(evidence, answers, choice, requestId, expectedRevision = 0) {
      const week = evaluateFiveDayNextWeek(evidence, answers)[choice];
      if (!week) throw new Error("Preview an available week before accepting it.");
      // Bind approval to the dated evidence AND schedule the runner saw. A new activity
      // can change the evidence even when no manual report revision has changed.
      const observed = canonicalJson([evidence, week]);
      const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(observed));
      const reviewedDigest = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
      const saved = await request({ action: "save", expectedOwnerId: ownerId, expectedRevision,
        mutation: { answers, choice, reviewedDigest }, requestId });
      if (!saved || saved.revision !== expectedRevision + 1 || saved.choice !== choice || canonicalJson(saved.answers) !== canonicalJson(answers)
        || canonicalJson([saved.evidence, saved.week]) !== observed) {
        throw new Error("Could not confirm the approved week. Reopen Training Check.");
      }
      return saved;
    },
  };
}
