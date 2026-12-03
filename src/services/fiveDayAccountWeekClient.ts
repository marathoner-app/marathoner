import {
  decodeSavedFiveDayAccountWeek,
  type FiveDayAccountMutation,
  type SavedFiveDayAccountWeek,
} from "../domain/training/fiveDayAccountWeek";
import type { WeekTransport } from "./reviewedWeekClient";
import { canonicalJson } from "../domain/materialCommands/contract";

export interface FiveDayAccountWeekClient {
  load(): Promise<SavedFiveDayAccountWeek | null>;
  save(expectedRevision: number, mutation: FiveDayAccountMutation, requestId: string): Promise<SavedFiveDayAccountWeek>;
}

export type FiveDayAccountWeekRequest =
  | { action: "load"; expectedOwnerId: string }
  | { action: "save"; expectedOwnerId: string; expectedRevision: number; mutation: FiveDayAccountMutation; requestId: string };

export function createFiveDayAccountWeekClient(
  ownerId: string, transport: WeekTransport<FiveDayAccountWeekRequest>,
): FiveDayAccountWeekClient {
  function assertSameAccount() {
    if (!ownerId || transport.currentOwner() !== ownerId) {
      throw new Error("Your signed-in account changed. Reopen the five-day rehearsal for this account.");
    }
  }

  async function request(envelope: FiveDayAccountWeekRequest) {
    assertSameAccount();
    const response = await transport.call(envelope);
    assertSameAccount();
    if (!response || typeof response !== "object" || !("plan" in response)) {
      throw new Error("The five-day rehearsal service returned an unreadable response.");
    }
    return response.plan === null ? null : decodeSavedFiveDayAccountWeek(response.plan);
  }

  return {
    load: () => request({ action: "load", expectedOwnerId: ownerId }),
    async save(expectedRevision, mutation, requestId) {
      const saved = await request({ action: "save", expectedOwnerId: ownerId, expectedRevision, mutation, requestId });
      if (!saved || saved.revision !== expectedRevision + 1 ||
          (mutation.kind === "start" ? saved.accepted !== null : canonicalJson(saved.accepted) !== canonicalJson(mutation))) {
        throw new Error("The five-day save could not be confirmed. Reopen your saved week.");
      }
      return saved;
    },
  };
}
