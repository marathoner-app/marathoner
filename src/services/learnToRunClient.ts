import type { DateOnly, IanaTimeZone } from "../domain/training/dates";
import {
  decodeSavedLearnToRun,
  LEARN_TO_RUN_VERSION,
  type LearnToRunAction,
  type SavedLearnToRun,
} from "../domain/training/learnToRun";

export type { SavedLearnToRun, LearnToRunAction };
export interface LearnToRunClient {
  load(): Promise<SavedLearnToRun | null>;
  save(
    expectedRevision: number,
    action: LearnToRunAction,
    reviewDate: DateOnly,
    requestId: string,
  ): Promise<SavedLearnToRun>;
}

export type LearnToRunRequest =
  | { action: "load"; expectedOwnerId: string }
  | {
      action: "save";
      expectedOwnerId: string;
      expectedRevision: number;
      requestId: string;
      mutation: {
        version: typeof LEARN_TO_RUN_VERSION;
        action: LearnToRunAction;
        reviewDate: DateOnly;
        deviceTimeZone: IanaTimeZone;
      };
    };

export function createLearnToRunClient(
  ownerId: string,
  transport: {
    currentOwner(): string | null;
    call(request: LearnToRunRequest): Promise<unknown>;
  },
  deviceTimeZone: IanaTimeZone,
): LearnToRunClient {
  function checkOwner() {
    if (!ownerId || transport.currentOwner() !== ownerId) {
      throw new Error("Your signed-in account changed. Reopen the learn-to-run week for this account.");
    }
  }
  async function request(envelope: LearnToRunRequest) {
    checkOwner();
    const response = await transport.call(envelope);
    checkOwner();
    if (!response || typeof response !== "object" || !("plan" in response)) {
      throw new Error("The learn-to-run service returned an unreadable response.");
    }
    return response.plan === null ? null : decodeSavedLearnToRun(response.plan);
  }

  return {
    load: () => request({ action: "load", expectedOwnerId: ownerId }),
    async save(expectedRevision, action, reviewDate, requestId) {
      const saved = await request({
        action: "save", expectedOwnerId: ownerId, expectedRevision, requestId,
        mutation: { version: LEARN_TO_RUN_VERSION, deviceTimeZone, reviewDate, action },
      });
      if (!saved || saved.revision !== expectedRevision + 1) {
        throw new Error("The learn-to-run save could not be confirmed. Reopen your saved week.");
      }
      return saved;
    },
  };
}
