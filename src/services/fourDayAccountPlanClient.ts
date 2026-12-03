import {
  decodeSavedFourDayPlan,
  type FourDayMutation,
  type SavedFourDayPlan,
} from "../domain/training/fourDayAccountPlan";

export interface FourDayAccountPlanClient {
  load(): Promise<SavedFourDayPlan | null>;
  save(
    expectedRevision: number,
    mutation: FourDayMutation,
    requestId: string,
  ): Promise<SavedFourDayPlan>;
}

export type FourDayAccountPlanRequest =
  | { action: "load"; expectedOwnerId: string }
  | {
      action: "save";
      expectedOwnerId: string;
      expectedRevision: number;
      mutation: FourDayMutation;
      requestId: string;
    };

interface Transport {
  currentOwner(): string | null;
  call(request: FourDayAccountPlanRequest): Promise<unknown>;
}

export function createFourDayAccountPlanClient(
  ownerId: string,
  transport: Transport,
): FourDayAccountPlanClient {
  function requireSameAccount() {
    if (!ownerId || transport.currentOwner() !== ownerId) {
      throw new Error("Your signed-in account changed. Reopen the four-day plan for this account.");
    }
  }

  async function request(envelope: FourDayAccountPlanRequest) {
    requireSameAccount();
    const response = await transport.call(envelope);
    requireSameAccount();
    if (!response || typeof response !== "object" || !("plan" in response)) {
      throw new Error("The four-day plan service returned an unreadable response.");
    }
    return response.plan === null ? null : decodeSavedFourDayPlan(response.plan);
  }

  return {
    load() {
      return request({ action: "load", expectedOwnerId: ownerId });
    },
    async save(expectedRevision, mutation, requestId) {
      // Firebase callable encoding turns undefined into null. An omitted pace is valid for
      // uncapped calendars and must arrive as an absent optional field.
      if (mutation.kind === "accept" && mutation.fit.elapsedSecondsPerMile === undefined) {
        const fit = { ...mutation.fit };
        delete fit.elapsedSecondsPerMile;
        mutation = { ...mutation, fit };
      }
      const saved = await request({
        action: "save",
        expectedOwnerId: ownerId,
        expectedRevision,
        requestId,
        mutation,
      });
      if (!saved || saved.revision !== expectedRevision + 1) {
        throw new Error("The four-day plan save could not be confirmed. Reload the saved plan.");
      }
      return saved;
    },
  };
}
