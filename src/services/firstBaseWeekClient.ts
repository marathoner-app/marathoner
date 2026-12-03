import { FIRST_BASE_WEEK_VERSION, type FirstBaseWeekInput } from "../domain/training/firstBaseWeek";
import { canonicalJson } from "../domain/materialCommands/contract";
import type { BaseWeekCheckAction } from "../domain/training/baseWeekCheck";
import {
  baseCheckMutationVersion,
  decodeSavedFirstBaseWeek,
  type FirstBaseWeekMutation,
  type SavedFirstBaseWeek,
} from "../domain/training/firstBaseWeekAccount";
import type { DateOnly, IanaTimeZone } from "../domain/training/dates";

export type { SavedFirstBaseWeek };
export interface FirstBaseWeekClient {
  load(): Promise<SavedFirstBaseWeek | null>;
  save(
    expectedRevision: number, input: FirstBaseWeekInput,
    reviewDate: DateOnly, weekStart: DateOnly, requestId: string,
  ): Promise<SavedFirstBaseWeek>;
  saveCheck(
    expectedRevision: number, check: BaseWeekCheckAction, reviewDate: DateOnly, requestId: string,
  ): Promise<SavedFirstBaseWeek>;
}

export type FirstBaseWeekRequest =
  | { action: "load"; expectedOwnerId: string }
  | {
      action: "save"; expectedOwnerId: string; expectedRevision: number;
      mutation: FirstBaseWeekMutation; requestId: string;
    };

export function createFirstBaseWeekClient(
  ownerId: string,
  transport: {
    currentOwner(): string | null;
    call(request: FirstBaseWeekRequest): Promise<unknown>;
  },
  deviceTimeZone: IanaTimeZone,
): FirstBaseWeekClient {
  function checkOwner() {
    if (!ownerId || transport.currentOwner() !== ownerId) {
      throw new Error("Your signed-in account changed. Reopen the base week for this account.");
    }
  }
  async function request(envelope: FirstBaseWeekRequest) {
    checkOwner();
    const response = await transport.call(envelope);
    checkOwner();
    if (!response || typeof response !== "object" || !("plan" in response)) {
      throw new Error("The first base week service returned an unreadable response.");
    }
    return response.plan === null ? null : decodeSavedFirstBaseWeek(response.plan);
  }
  async function save(expectedRevision: number, requestId: string, mutation: FirstBaseWeekMutation) {
    const saved = await request({ action: "save", expectedOwnerId: ownerId, expectedRevision, requestId, mutation });
    const lastReview = saved?.baseReviews?.[saved.baseReviews.length - 1] ?? saved?.followUp;
    const reviewConfirmed = !("check" in mutation) || (lastReview?.reviewDate === mutation.reviewDate &&
      canonicalJson(lastReview.action) === canonicalJson(mutation.check));
    if (!saved || saved.revision !== expectedRevision + 1 || !reviewConfirmed) {
      throw new Error("The base week save could not be confirmed. Reopen the saved week.");
    }
    return saved;
  }
  return {
    load: () => request({ action: "load", expectedOwnerId: ownerId }),
    save: (revision, input, reviewDate, weekStart, requestId) => save(revision, requestId, {
      acceptance: { version: FIRST_BASE_WEEK_VERSION, input, reviewDate, weekStart }, deviceTimeZone,
    }),
    saveCheck: (revision, check, reviewDate, requestId) => save(revision, requestId, {
      version: baseCheckMutationVersion(check), check, reviewDate, deviceTimeZone,
    }),
  };
}
