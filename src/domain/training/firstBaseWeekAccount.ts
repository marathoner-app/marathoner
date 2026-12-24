import { canonicalJson } from "../materialCommands/contract.js";
import { BASE_COMPLETION_BRIDGE_VERSION, BASE_SECOND_DAY_VERSION } from "./baseBlock.js";
import {
  BASE_WEEK_CHECK_VERSION, isBaseWeekCheckAction, isBridgeChoice, isSecondDayChoice, type BaseWeekCheckAction,
} from "./baseWeekCheck.js";
import { decodeBaseProgress, reviewBaseProgress, type SavedBaseProgress } from "./baseWeekProgress.js";
import { isDateOnly, isIanaTimeZone, type DateOnly, type IanaTimeZone } from "./dates.js";
import {
  isLearnToRunAction, isLearnToRunBaseHandoffWeeks, type LearnToRunAction, type LearnToRunBaseHandoff,
} from "./learnToRun.js";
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

export type FirstBaseWeekSource = { readonly kind: "reported" } | {
  readonly starterRevision: number;
  /** Included when the runner chose base building directly from a pending check-in. */
  readonly pendingCheck?: Extract<LearnToRunAction, { kind: "check" }>;
  readonly weeks: LearnToRunBaseHandoff["weeks"];
}

function isFirstBaseWeekSource(value: unknown): value is FirstBaseWeekSource {
  if (value && typeof value === "object" && Object.keys(value).length === 1 && "kind" in value) return value.kind === "reported";
  if (!value || typeof value !== "object" || !("starterRevision" in value) || !("weeks" in value)) return false;
  const pending = "pendingCheck" in value;
  return Object.keys(value).length === (pending ? 3 : 2)
    && typeof value.starterRevision === "number" && Number.isSafeInteger(value.starterRevision) && value.starterRevision > 0
    && isLearnToRunBaseHandoffWeeks(value.weeks)
    && (!pending || (isLearnToRunAction(value.pendingCheck) && value.pendingCheck.kind === "check"));
}

export interface FirstBaseWeekAcceptance {
  readonly version: typeof FIRST_BASE_WEEK_VERSION;
  readonly reviewDate: DateOnly;
  readonly weekStart: DateOnly;
  readonly input: FirstBaseWeekInput;
  readonly source?: FirstBaseWeekSource;
}

export interface SavedFirstBaseWeek extends FirstBaseWeekAcceptance, SavedBaseProgress {
  readonly revision: number;
  readonly week: FirstBaseWeek;
}

export function isFirstBaseWeekAcceptance(value: unknown): value is FirstBaseWeekAcceptance {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const fields = value as Record<string, unknown>;
  return (
    Object.keys(fields).length === ("source" in fields ? 5 : 4) &&
    fields.version === FIRST_BASE_WEEK_VERSION &&
    isFirstBaseWeekReviewDate(fields.reviewDate) &&
    isFirstBaseWeekStart(fields.weekStart) &&
    fields.weekStart === firstBaseWeekStart(fields.reviewDate) &&
    isFirstBaseWeekInput(fields.input) &&
    ("source" in fields
      ? isFirstBaseWeekSource(fields.source) &&
        ("kind" in fields.source ? fields.input.weeks.length === 3
          : canonicalJson(fields.input.weeks) === canonicalJson(fields.source.weeks.map(week => week.outcome)))
      : fields.input.weeks.length === 3)
  );
}

export function baseCheckMutationVersion(check: BaseWeekCheckAction) {
  if (isBridgeChoice(check.choice)) return BASE_COMPLETION_BRIDGE_VERSION;
  return isSecondDayChoice(check.choice) ? BASE_SECOND_DAY_VERSION : BASE_WEEK_CHECK_VERSION;
}

export type FirstBaseWeekMutation = { readonly deviceTimeZone: IanaTimeZone } & (
  | { readonly acceptance: FirstBaseWeekAcceptance }
  | { readonly version: ReturnType<typeof baseCheckMutationVersion>; readonly check: BaseWeekCheckAction; readonly reviewDate: DateOnly }
);

export function isFirstBaseWeekMutation(value: unknown): value is FirstBaseWeekMutation {
  if (!value || typeof value !== "object" || Array.isArray(value) ||
      !("deviceTimeZone" in value) || !isIanaTimeZone(value.deviceTimeZone)) return false;
  const count = Object.keys(value).length;
  if ("acceptance" in value) return count === 2 && isFirstBaseWeekAcceptance(value.acceptance);
  return count === 4 && "check" in value && isBaseWeekCheckAction(value.check) &&
    "version" in value && value.version === baseCheckMutationVersion(value.check) &&
    "reviewDate" in value && isDateOnly(value.reviewDate);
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
  if (!Number.isSafeInteger(saved.revision + 1)) {
    throw new Error("This saved revision leaves no room for another base week.");
  }
  const decision = reviewBaseProgress(saved.week, saved, check, reviewDate);
  if (decision.kind === "hold") throw new Error(decision.reason);
  return { ...saved, revision: saved.revision + 1, ...decision.progress };
}

export function decodeSavedFirstBaseWeek(value: unknown): SavedFirstBaseWeek {
  if (!value || typeof value !== "object") throw new Error("The saved base week is unreadable.");
  const record = value as Record<string, unknown>;
  const { revision, week, followUp, baseReviews, ...acceptance } = record;
  if (!isFirstBaseWeekAcceptance(acceptance) || typeof revision !== "number" ||
      !Number.isSafeInteger(revision) || revision < 1 || !week) {
    throw new Error("The saved base week or its version needs review.");
  }
  const saved = acceptedFirstBaseWeek(acceptance, revision);
  if (canonicalJson(week) !== canonicalJson(saved.week)) {
    throw new Error("The stored workouts differ from the accepted base-week proposal.");
  }
  const checkCount = (followUp ? 1 : 0) + (Array.isArray(baseReviews) ? baseReviews.length : 0);
  if (checkCount >= revision) {
    throw new Error("The base week follow-up revision needs review.");
  }
  return { ...saved, ...decodeBaseProgress(saved.week, record) };
}
