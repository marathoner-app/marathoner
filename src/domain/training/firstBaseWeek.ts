import { createDateOnly, isDateOnly, type DateOnly } from "./dates.js";
import type { Weekday } from "./types.js";

export const FIRST_BASE_WEEK_VERSION = "first-base-week@1";
const extraEasyMinutes = 2;
const weekdays: readonly Weekday[] = [
  "monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday",
];

const historyOptions = [
  "comfortable_full", "travel_miss", "shorter", "difficult", "break", "unknown",
] as const;
export type FirstBaseWeekHistory = typeof historyOptions[number];

type RunningMode =
  | { readonly kind: "continuous" }
  | { readonly kind: "run_walk"; readonly runSeconds: number; readonly walkSeconds: number };
interface FamiliarOuting {
  readonly day: Weekday;
  readonly minutes: number;
}

export interface FirstBaseWeekInput {
  readonly outings: readonly FamiliarOuting[];
  readonly longerDay: Weekday;
  readonly mode: RunningMode;
  /** Up to three weeks of reported training, oldest first, compared with these outings and mode. */
  readonly weeks: readonly FirstBaseWeekHistory[];
  readonly ready: boolean | null;
  readonly repeatable: boolean | null;
  readonly safety: "clear" | "concern" | "unknown";
}

export interface FirstBaseWeek {
  readonly version: typeof FIRST_BASE_WEEK_VERSION;
  readonly weekStart: DateOnly;
  readonly mode: RunningMode;
  readonly workouts: readonly (FamiliarOuting & {
    readonly usualMinutes: number;
    readonly date: DateOnly;
    readonly longer: boolean;
  })[];
  readonly totalMinutes: number;
}

export type FirstBaseWeekDecision =
  | { readonly kind: "preview"; readonly qualifyingWeeks: number; readonly week: FirstBaseWeek }
  | { readonly kind: "hold"; readonly qualifyingWeeks: number;
      readonly reason: "safety" | "check_in" | "recent_history" | "not_ready" };

function hasFields(value: unknown, fields: readonly string[]): value is Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const keys = Object.keys(value);
  return keys.length === fields.length && fields.every((field) => keys.includes(field));
}

function isWholeAmount(value: unknown, maximum: number): value is number {
  return typeof value === "number" && Number.isInteger(value) && value > 0 && value <= maximum;
}

function isWeekday(value: unknown): value is Weekday {
  return weekdays.some((day) => day === value);
}

export function isFirstBaseRunningMode(value: unknown): value is RunningMode {
  if (hasFields(value, ["kind"])) return value.kind === "continuous";
  return hasFields(value, ["kind", "runSeconds", "walkSeconds"]) && value.kind === "run_walk"
    && isWholeAmount(value.runSeconds, 86_400) && isWholeAmount(value.walkSeconds, 86_400);
}

function isOuting(value: unknown): value is FamiliarOuting {
  return hasFields(value, ["day", "minutes"])
    && isWeekday(value.day) && typeof value.minutes === "number"
    && value.minutes > 0 && value.minutes <= 1_440
    && Math.round(value.minutes * 60) / 60 === value.minutes;
}

export function isFirstBaseWeekInput(value: unknown): value is FirstBaseWeekInput {
  if (!hasFields(value, ["outings", "longerDay", "mode", "weeks", "ready", "repeatable", "safety"])) {
    return false;
  }
  const { outings, longerDay, weeks, ready, repeatable, safety } = value;
  if (!Array.isArray(outings) || outings.length !== 3) return false;
  const scheduled = Array.from<unknown>(outings);
  if (!scheduled.every(isOuting)) return false;
  const usual = scheduled.find((outing) => outing.day === longerDay);
  return new Set(scheduled.map((outing) => outing.day)).size === 3
    && usual !== undefined && usual.minutes + extraEasyMinutes <= 1_440
    && isFirstBaseRunningMode(value.mode)
    && Array.isArray(weeks) && weeks.length >= 1 && weeks.length <= 3
    && Array.from(weeks).every((week) => historyOptions.some((option) => option === week))
    && (typeof ready === "boolean" || ready === null)
    && (typeof repeatable === "boolean" || repeatable === null)
    && (safety === "clear" || safety === "concern" || safety === "unknown");
}

function daysSinceMonday(date: DateOnly): number {
  return (new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7;
}

function dateAtOffset(date: DateOnly, offset: number): DateOnly {
  const result = new Date(`${date}T00:00:00Z`);
  result.setUTCDate(result.getUTCDate() + offset);
  return createDateOnly(result.toISOString().split("T")[0]);
}

export function firstBaseWeekStart(reviewDate: DateOnly): DateOnly {
  return dateAtOffset(reviewDate, (7 - daysSinceMonday(reviewDate)) % 7);
}

export function firstBaseWeekHistoryRanges(reviewDate: DateOnly) {
  const currentMonday = dateAtOffset(reviewDate, -daysSinceMonday(reviewDate));
  return [-21, -14, -7].map((offset) => ({
    start: dateAtOffset(currentMonday, offset),
    end: dateAtOffset(currentMonday, offset + 6),
  }));
}

export function isFirstBaseWeekStart(value: unknown): value is DateOnly {
  if (!isDateOnly(value) || daysSinceMonday(value) !== 0) return false;
  try {
    dateAtOffset(value, 6);
    return true;
  } catch {
    return false;
  }
}

export function isFirstBaseWeekReviewDate(value: unknown): value is DateOnly {
  if (!isDateOnly(value)) return false;
  try {
    firstBaseWeekHistoryRanges(value);
    return isFirstBaseWeekStart(firstBaseWeekStart(value));
  } catch {
    return false;
  }
}

export function qualifyingFirstBaseWeekIndices(weeks: readonly FirstBaseWeekHistory[]): readonly number[] {
  const qualifying: number[] = [];
  weeks.forEach((week, index) => {
    if (week === "comfortable_full") qualifying.push(index);
    else if (week !== "travel_miss") qualifying.length = 0;
  });
  return qualifying;
}

export function evaluateFirstBaseWeek(input: FirstBaseWeekInput, weekStart: DateOnly): FirstBaseWeekDecision {
  if (!isFirstBaseWeekInput(input) || !isFirstBaseWeekStart(weekStart)) {
    throw new Error("The first base week needs a valid three-day routine and week start.");
  }
  const qualifyingWeeks = qualifyingFirstBaseWeekIndices(input.weeks).length;
  if (input.safety === "concern") return { kind: "hold", reason: "safety", qualifyingWeeks };
  if (input.safety === "unknown" || input.ready === null || input.repeatable === null) {
    return { kind: "hold", reason: "check_in", qualifyingWeeks };
  }
  if (!input.ready || !input.repeatable) return { kind: "hold", reason: "not_ready", qualifyingWeeks };
  if (qualifyingWeeks < 2) return { kind: "hold", reason: "recent_history", qualifyingWeeks };

  const workouts = input.outings.map(({ day, minutes: usualMinutes }) => {
    const longer = day === input.longerDay;
    return {
      date: dateAtOffset(weekStart, weekdays.indexOf(day)),
      day,
      usualMinutes,
      minutes: longer ? usualMinutes + extraEasyMinutes : usualMinutes,
      longer,
    };
  }).sort((left, right) => left.date.localeCompare(right.date));

  return {
    kind: "preview",
    qualifyingWeeks,
    week: {
      version: FIRST_BASE_WEEK_VERSION,
      weekStart,
      mode: { ...input.mode },
      workouts,
      totalMinutes: workouts.reduce((total, workout) => total + workout.minutes, 0),
    },
  };
}
