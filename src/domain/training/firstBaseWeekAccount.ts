import { canonicalJson } from "../materialCommands/contract.js";
import { isIanaTimeZone, type DateOnly, type IanaTimeZone } from "./dates.js";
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

export interface FirstBaseWeekMutation {
  readonly acceptance: FirstBaseWeekAcceptance;
  readonly deviceTimeZone: IanaTimeZone;
}

export function isFirstBaseWeekMutation(value: unknown): value is FirstBaseWeekMutation {
  return !!value && typeof value === "object" && Object.keys(value).length === 2 &&
    "acceptance" in value && isFirstBaseWeekAcceptance(value.acceptance) &&
    "deviceTimeZone" in value && isIanaTimeZone(value.deviceTimeZone);
}

export function acceptedFirstBaseWeek(
  acceptance: FirstBaseWeekAcceptance,
  revision: number,
): SavedFirstBaseWeek {
  const decision = evaluateFirstBaseWeek(acceptance.input, acceptance.weekStart);
  if (decision.kind !== "preview") {
    throw new Error("This history and check-in do not support starting the base week.");
  }
  return { ...acceptance, revision, week: decision.week };
}

export function decodeSavedFirstBaseWeek(value: unknown): SavedFirstBaseWeek {
  if (!value || typeof value !== "object") throw new Error("The saved base week is unreadable.");
  const { revision, week, ...acceptance } = value as Record<string, unknown>;
  if (!isFirstBaseWeekAcceptance(acceptance) || typeof revision !== "number" ||
      !Number.isSafeInteger(revision) || revision < 1 || !week) {
    throw new Error("The saved base week or its version needs review.");
  }
  const saved = acceptedFirstBaseWeek(acceptance, revision);
  if (canonicalJson(week) !== canonicalJson(saved.week)) {
    throw new Error("The stored workouts differ from the accepted base-week proposal.");
  }
  return saved;
}
