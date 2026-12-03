import { canonicalJson } from "../materialCommands/contract.js";
import {
  BASE_WEEK_CHECK_VERSION, decodeBaseWeekCheck, evaluateBaseWeekCheck, isBaseWeekCheckAction,
  type BaseWeekCheckAction, type SavedBaseWeekCheck,
} from "./baseWeekCheck.js";
import { isDateOnly, isIanaTimeZone, type DateOnly, type IanaTimeZone } from "./dates.js";
import {
  evaluateFirstBaseWeek,
  FIRST_BASE_WEEK_VERSION,
  firstBaseWeekStart,
  isFirstBaseWeekInput,
  isFirstBaseWeekReviewDate,
  isFirstBaseWeekStart,
  type FirstBaseWeek,
  type FirstBaseWeekInput,
} from "./firstBaseWeek.js";

export interface FirstBaseWeekAcceptance {
  readonly version: typeof FIRST_BASE_WEEK_VERSION;
  readonly reviewDate: DateOnly;
  readonly weekStart: DateOnly;
  readonly input: FirstBaseWeekInput;
}

export interface SavedFirstBaseWeek extends FirstBaseWeekAcceptance {
  readonly revision: number;
  readonly week: FirstBaseWeek;
  readonly followUp?: SavedBaseWeekCheck;
}

export function isFirstBaseWeekAcceptance(value: unknown): value is FirstBaseWeekAcceptance {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const fields = value as Record<string, unknown>;
  return (
    Object.keys(fields).length === 4 &&
    fields.version === FIRST_BASE_WEEK_VERSION &&
    isFirstBaseWeekReviewDate(fields.reviewDate) &&
    isFirstBaseWeekStart(fields.weekStart) &&
    fields.weekStart === firstBaseWeekStart(fields.reviewDate) &&
    isFirstBaseWeekInput(fields.input)
  );
}

export type FirstBaseWeekMutation = { readonly deviceTimeZone: IanaTimeZone } & (
  | { readonly acceptance: FirstBaseWeekAcceptance }
  | { readonly version: typeof BASE_WEEK_CHECK_VERSION; readonly check: BaseWeekCheckAction; readonly reviewDate: DateOnly }
);

export function isFirstBaseWeekMutation(value: unknown): value is FirstBaseWeekMutation {
  if (!value || typeof value !== "object" || Array.isArray(value) ||
      !("deviceTimeZone" in value) || !isIanaTimeZone(value.deviceTimeZone)) return false;
  const count = Object.keys(value).length;
  if ("acceptance" in value) return count === 2 && isFirstBaseWeekAcceptance(value.acceptance);
  return count === 4 && "version" in value && value.version === BASE_WEEK_CHECK_VERSION &&
    "check" in value && isBaseWeekCheckAction(value.check) && "reviewDate" in value && isDateOnly(value.reviewDate);
}

export function acceptedFirstBaseWeek(
  acceptance: FirstBaseWeekAcceptance,
  revision: number,
): SavedFirstBaseWeek {
  if (!Number.isSafeInteger(revision) || revision < 1) throw new Error("Invalid base week revision.");
  const decision = evaluateFirstBaseWeek(acceptance.input, acceptance.weekStart);
  if (decision.kind !== "preview") {
    throw new Error("This history and check-in do not support starting the base week.");
  }
  return { ...acceptance, revision, week: decision.week };
}

export function acceptedFirstBaseWeekCheck(
  saved: SavedFirstBaseWeek,
  check: BaseWeekCheckAction,
  reviewDate: DateOnly,
): SavedFirstBaseWeek {
  if (saved.followUp || !Number.isSafeInteger(saved.revision + 1)) {
    throw new Error("This base week cannot accept another follow-up. Reopen your saved week.");
  }
  const decision = evaluateBaseWeekCheck(saved.week, check, reviewDate);
  if (decision.kind === "hold") throw new Error(decision.reason);
  return { ...saved, revision: saved.revision + 1, followUp: decision.check };
}

export function decodeSavedFirstBaseWeek(value: unknown): SavedFirstBaseWeek {
  if (!value || typeof value !== "object") throw new Error("The saved base week is unreadable.");
  const { revision, week, followUp, ...acceptance } = value as Record<string, unknown>;
  if (!isFirstBaseWeekAcceptance(acceptance) || typeof revision !== "number" ||
      !Number.isSafeInteger(revision) || revision < 1 || !week) {
    throw new Error("The saved base week or its version needs review.");
  }
  const saved = acceptedFirstBaseWeek(acceptance, revision);
  if (canonicalJson(week) !== canonicalJson(saved.week)) {
    throw new Error("The stored workouts differ from the accepted base-week proposal.");
  }
  if ("followUp" in value) {
    if (revision < 2) throw new Error("The base week follow-up revision needs review.");
    return { ...saved, followUp: decodeBaseWeekCheck(saved.week, followUp) };
  }
  return saved;
}
