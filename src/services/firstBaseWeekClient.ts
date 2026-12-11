import { FIRST_BASE_WEEK_VERSION, type FirstBaseWeekInput } from "../domain/training/firstBaseWeek";
import { canonicalJson } from "../domain/materialCommands/contract";
import type { BaseWeekCheckAction } from "../domain/training/baseWeekCheck";
import {
  baseCheckMutationVersion,
  decodeSavedFirstBaseWeek,
  type FirstBaseWeekSource,
  type FirstBaseWeekMutation,
  type SavedFirstBaseWeek,
} from "../domain/training/firstBaseWeekAccount";
import type { DateOnly, IanaTimeZone } from "../domain/training/dates";

export type { SavedFirstBaseWeek };
export interface FirstBaseWeekClient {
  load(): Promise<SavedFirstBaseWeek | null>;
  save(
    expectedRevision: number, input: FirstBaseWeekInput,
    reviewDate: DateOnly, weekStart: DateOnly, requestId: string, source?: FirstBaseWeekSource,
  ): Promise<SavedFirstBaseWeek>;
  saveCheck(
    expectedRevision: number, check: BaseWeekCheckAction, reviewDate: DateOnly, requestId: string,
  ): Promise<SavedFirstBaseWeek>;
}

export type FirstBaseWeekRequest = (
  | { action: "load"; expectedOwnerId: string }
  | {
      action: "save"; expectedOwnerId: string; expectedRevision: number;
      mutation: FirstBaseWeekMutation; requestId: string;
    }) & { readonly trainingWeek?: true };

export function createFirstBaseWeekClient(
  ownerId: string,
  transport: {
    currentOwner(): string | null;
    call(request: FirstBaseWeekRequest): Promise<unknown>;
  },
  deviceTimeZone: IanaTimeZone,
  trainingWeek = false,
): FirstBaseWeekClient {
  function checkOwner() {
    if (!ownerId || transport.currentOwner() !== ownerId) {
      throw new Error("Your signed-in account changed. Reopen the base week for this account.");
    }
  }
  async function request(envelope: FirstBaseWeekRequest) {
    checkOwner();
    const response = await transport.call(trainingWeek ? { ...envelope, trainingWeek: true } : envelope);
    checkOwner();
    if (!response || typeof response !== "object" || !("plan" in response)) {
      throw new Error("The first base week service returned an unreadable response.");
    }
    if (response.plan === null) return null;
    const saved = decodeSavedFirstBaseWeek(response.plan);
    if (Boolean(saved.source) !== trainingWeek) throw new Error("The saved base week belongs to another calendar.");
    return saved;
  }
  async function save(expectedRevision: number, requestId: string, mutation: FirstBaseWeekMutation) {
    const saved = await request({ action: "save", expectedOwnerId: ownerId, expectedRevision, requestId, mutation });
    const lastReview = saved?.baseReviews?.[saved.baseReviews.length - 1] ?? saved?.followUp;
    const reviewConfirmed = !("check" in mutation) || (lastReview?.reviewDate === mutation.reviewDate &&
      canonicalJson(lastReview.action) === canonicalJson(mutation.check));
    const openingConfirmed = !("acceptance" in mutation) || (saved && !saved.followUp &&
      saved.reviewDate === mutation.acceptance.reviewDate && saved.weekStart === mutation.acceptance.weekStart &&
      canonicalJson(saved.input) === canonicalJson(mutation.acceptance.input) &&
      canonicalJson(saved.source ?? null) === canonicalJson(mutation.acceptance.source ?? null));
    if (!saved || saved.revision !== expectedRevision + 1 || !reviewConfirmed || !openingConfirmed) {
      throw new Error("The base week save could not be confirmed. Reopen the saved week.");
    }
    return saved;
  }
  return {
    load: () => request({ action: "load", expectedOwnerId: ownerId }),
    save: (revision, input, reviewDate, weekStart, requestId, source) => save(revision, requestId, {
      acceptance: { version: FIRST_BASE_WEEK_VERSION, input, reviewDate, weekStart, ...(source && { source }) }, deviceTimeZone,
    }),
    saveCheck: (revision, check, reviewDate, requestId) => save(revision, requestId, {
      version: baseCheckMutationVersion(check), check, reviewDate, deviceTimeZone,
    }),
  };
}
