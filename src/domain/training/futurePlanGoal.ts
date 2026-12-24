import { isDateOnly, type DateOnly } from "./dates.js";
import { isFourDayFitInput } from "./fourDayAccountPlan.js";
import type { FourDayFitInput, FourDayFitResult } from "./fourDayFit.js";
import { recordedRhythm, trackWeeks, validWeeks, weekIssue, type RecentWeek } from "./fourDayHistory.js";
import { calendarDays, type FourDayFacts, type HistoryAnswer } from "./fourDayPersonal.js";
import type { Weekday } from "./types.js";

export type GoalTarget = "four" | "five";

// These are comparison inputs only. Never store consent to start a plan.
export interface GoalComparison {
  digest: string;
  sourceRevision: number;
  history: HistoryAnswer[];
  weeks?: RecentWeek[];
  unavailable: DateOnly[];
  fit: FourDayFitInput;
  raceDate: DateOnly;
  wednesdayLimit: number | null;
}

export interface FuturePlanGoal {
  target: GoalTarget | null;
  comparison: GoalComparison | null;
}
export interface SavedGoal extends FuturePlanGoal {
  revision: number;
}

function isComparison(value: unknown): value is GoalComparison {
  if (!value || typeof value !== "object" || Object.keys(value).length !== ("weeks" in value ? 8 : 7)) return false;
  const c = value as Record<string, unknown>;
  return typeof c.digest === "string" && /^[a-f0-9]{64}$/.test(c.digest) &&
    typeof c.sourceRevision === "number" && Number.isSafeInteger(c.sourceRevision) && c.sourceRevision >= 0 &&
    Array.isArray(c.history) && recordedRhythm(c.history) && (!("weeks" in c) || validWeeks(c.weeks)) &&
    Array.isArray(c.unavailable) && c.unavailable.length <= 140 && Array.from(c.unavailable).every(isDateOnly) &&
    isFourDayFitInput(c.fit) && isDateOnly(c.raceDate) &&
    (c.wednesdayLimit === null || typeof c.wednesdayLimit === "number" && Number.isInteger(c.wednesdayLimit) &&
      c.wednesdayLimit >= 0 && c.wednesdayLimit <= 1440);
}

export function isFuturePlanGoal(value: unknown): value is FuturePlanGoal {
  if (!value || typeof value !== "object" || Object.keys(value).length !== 2 ||
      !("target" in value) || !("comparison" in value)) return false;
  if (value.target === null) return value.comparison === null;
  return (value.target === "four" || value.target === "five") &&
    (value.comparison === null || isComparison(value.comparison));
}

export function decodeGoal(value: unknown): SavedGoal {
  if (value && typeof value === "object" && "revision" in value) {
    const { revision, ...goal } = value;
    if (typeof revision === "number" && Number.isSafeInteger(revision) && revision > 0 && isFuturePlanGoal(goal)) {
      return { ...goal, revision };
    }
  }
  throw new Error("Unreadable future plan goal.");
}

export function currentComparison(saved: SavedGoal | null, facts: FourDayFacts, revision: number) {
  const c = saved?.comparison;
  return c && !facts.hold && c.sourceRevision === revision && c.digest === facts.digest &&
    !weekIssue(facts, c.history, c.weeks ?? trackWeeks(facts)) ? c : null;
}

export function goalMilestone(target: GoalTarget, available: readonly Weekday[], longDay?: Weekday, frequency?: number) {
  const days = target === "four" ? calendarDays : [...calendarDays, "wednesday" as const];
  const missing = days.find(day => !available.includes(day));
  if (missing) {
    const name = missing[0].toUpperCase() + missing.slice(1);
    return name + " isn’t available. Keep your current days and check whether " + name + " could work each week.";
  }
  if (longDay !== "sunday") return "This plan needs a Sunday long run. Check whether Sunday can work before changing your routine.";
  if (frequency === 3) return "Your routine has three runs. Before comparing mileage, see whether a fourth easy day fits your week and recovery.";
  if (frequency === 4 && target === "five") return "Check whether splitting a familiar Tuesday run with Wednesday fits without adding weekly miles.";
  return "Review a recent week in miles, including your usual Sunday distance, to check the opening workouts.";
}

export function fourDayMilestone(result: FourDayFitResult) {
  if (result.inputIssues.length) return result.inputIssues[0];
  if (result.recommended.length) return "Your four-day opening fits all 20 weeks. Compare the openings before deciding.";
  // Prefer a calendar conflict on a plan whose opening is within this runner’s base.
  const alternatives = [...result.unavailable].sort((a, b) =>
    Math.abs(a.comparison.weeklyDelta) - Math.abs(b.comparison.weeklyDelta) ||
    Math.abs(a.comparison.longRunDelta) - Math.abs(b.comparison.longRunDelta));
  const option = alternatives.find(o => o.conflicts.every(c => c.week !== 1 || c.estimatedMinutes !== undefined))
    ?? alternatives[0];
  const conflict = option?.conflicts[0];
  if (!conflict) return "Review the dates and limits for the full 20 weeks.";
  const week = conflict.week ? "Week " + conflict.week + " · " : "";
  const date = conflict.date ? new Intl.DateTimeFormat("en-US", {
    weekday: "long", month: "short", day: "numeric", timeZone: "UTC",
  }).format(new Date(conflict.date + "T12:00:00Z")) + ". " : "";
  if (conflict.estimatedMinutes !== undefined) {
    return week + date + "About " + Math.ceil(conflict.estimatedMinutes) + " min needed, " + conflict.limitMinutes +
      " min available. Review the limit or keep your usual week.";
  }
  return week + date + conflict.reason;
}
