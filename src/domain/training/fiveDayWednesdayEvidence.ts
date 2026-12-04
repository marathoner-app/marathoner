import { dateOnlyInTimeZone, isDateOnly, isIanaTimeZone, isUtcDateTime,
  type DateOnly, type IanaTimeZone, type UtcDateTime } from "./dates.js";
import { restoreFiveDayAccountWeek, type SavedFiveDayAccountWeek } from "./fiveDayAccountWeek.js";
import { isCompletedRunIdValue } from "./identifiers.js";
import { addDays } from "./rehearsalWeekCalendar.js";
import type { CompletedRun, PerceivedEffort } from "./types.js";
import { METERS_PER_MILE } from "./units.js";

type Effort = "manageable" | "unusually_hard" | null;
type Recovery = "recovered" | "still_recovering" | null;
type Feedback = { readonly effort: Effort; readonly recovery: Recovery };
type WeekKey = { readonly weekStart: DateOnly };

export type FiveDayWednesdayMutation = WeekKey & (
  | { readonly kind: "confirm"; readonly runId: string }
  | { readonly kind: "skip" | "clear" }
  | ({ readonly kind: "feedback"; readonly runId: string } & Feedback)
);

// Only a runner's decision is saved. Activity facts are read again from Track on every check.
export type FiveDayWednesdayReport = WeekKey & Feedback & {
  readonly resolution: { readonly kind: "confirmed"; readonly runId: string } | { readonly kind: "skipped" };
};

interface RecordedOuting {
  readonly runId: string;
  readonly date: DateOnly;
  readonly miles: number;
  readonly startedAt: UtcDateTime;
  readonly timeZone: IanaTimeZone;
  readonly durationSeconds: number;
  readonly source: "manual" | NonNullable<CompletedRun["importProvider"]>;
  readonly recordedEffort: PerceivedEffort | null;
}

export interface FiveDayWednesdayEvidence extends WeekKey, Feedback {
  readonly wednesdayDate: DateOnly;
  readonly plannedWednesdayMiles: number;
  readonly plannedSundayMiles: number;
  readonly plannedWeekMiles: number;
  readonly actualMiles: number;
  readonly optionalMiles: number;
  readonly optionalRuns: readonly RecordedOuting[];
  readonly candidates: readonly (RecordedOuting & { readonly eligible: boolean })[];
  readonly creditedRunId: string | null;
  readonly needsReview: boolean;
  readonly status: "unreported" | "skipped" | "completed" | "completed_unusually_hard";
}

function object(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function fields(value: Record<string, unknown>, keys: readonly string[]) {
  return Object.keys(value).length === keys.length && keys.every(key => Object.prototype.hasOwnProperty.call(value, key));
}

function isEffort(value: unknown): value is Effort {
  return value === null || value === "manageable" || value === "unusually_hard";
}
function isRecovery(value: unknown): value is Recovery {
  return value === null || value === "recovered" || value === "still_recovering";
}

export function isFiveDayWednesdayMutation(value: unknown): value is FiveDayWednesdayMutation {
  if (!object(value) || !isDateOnly(value.weekStart)) return false;
  switch (value.kind) {
    case "clear":
    case "skip": return fields(value, ["kind", "weekStart"]);
    case "confirm": return fields(value, ["kind", "weekStart", "runId"]) && isCompletedRunIdValue(value.runId);
    case "feedback": return fields(value, ["kind", "weekStart", "runId", "effort", "recovery"])
      && isCompletedRunIdValue(value.runId) && isEffort(value.effort) && isRecovery(value.recovery);
    default: return false;
  }
}

function isReport(value: unknown): value is FiveDayWednesdayReport {
  if (!object(value) || !fields(value, ["weekStart", "resolution", "effort", "recovery"])
    || !isDateOnly(value.weekStart) || !isEffort(value.effort) || !isRecovery(value.recovery)
    || !object(value.resolution)) return false;
  const resolution = value.resolution;
  return (resolution.kind === "skipped" && fields(resolution, ["kind"]) && value.effort === null && value.recovery === null)
    || (resolution.kind === "confirmed" && fields(resolution, ["kind", "runId"]) && isCompletedRunIdValue(resolution.runId));
}

export function decodeFiveDayWednesdayReport(value: unknown): FiveDayWednesdayReport | null {
  if (value === null || isReport(value)) return value;
  throw new Error("The saved Wednesday report could not be read.");
}

function describeRun(run: CompletedRun, date: DateOnly): RecordedOuting {
  return { runId: run.id, date, miles: run.distance / METERS_PER_MILE,
    startedAt: run.startedAt, timeZone: run.timeZone, durationSeconds: run.duration,
    source: run.importProvider ?? "manual", recordedEffort: run.perceivedEffort ?? null };
}

// The caller supplies the account's canonical Track records. Provider deliveries are reconciled
// upstream. Similar distance or start time alone cannot establish that two different runs are one run.
export function summarizeFiveDayWednesdayEvidence(
  plan: SavedFiveDayAccountWeek, runs: readonly CompletedRun[], report: FiveDayWednesdayReport | null,
): FiveDayWednesdayEvidence {
  if (!plan.accepted) throw new Error("Approve the five-day practice week before checking Wednesday.");
  const week = restoreFiveDayAccountWeek(plan);
  if (report && report.weekStart !== week.startDate) throw new Error("That report belongs to a different week.");
  const wednesday = week.days.find(day => day.day === "wednesday")!;
  const sunday = week.days.find(day => day.day === "sunday")!;
  const byDate = new Map(week.days.map(day => [day.date, day]));
  const byId = new Map<string, CompletedRun>();
  for (const run of runs) {
    const previous = byId.get(run.id);
    if (!previous || Date.parse(run.updatedAt) > Date.parse(previous.updatedAt)) byId.set(run.id, run);
  }
  let actualMeters = 0;
  let optionalMeters = 0;
  const optionalRuns: RecordedOuting[] = [];
  const candidates: (RecordedOuting & { eligible: boolean })[] = [];
  for (const run of byId.values()) {
    const date = dateOnlyInTimeZone(new Date(run.startedAt), run.timeZone);
    const day = byDate.get(date);
    if (!day) continue;
    actualMeters += run.distance;
    if (day.kind === "off") {
      optionalMeters += run.distance;
      optionalRuns.push(describeRun(run, date));
    } else if (date === wednesday.date) {
      // The account practice week has no material plan/workout identity. A native match on
      // this date proves a link to a different schedule and cannot be borrowed for this one.
      candidates.push({ ...describeRun(run, date), eligible: !run.plannedWorkoutId && !run.plannedWorkoutPlanId });
    }
  }
  function compare(a: RecordedOuting, b: RecordedOuting) {
    return Date.parse(a.startedAt) - Date.parse(b.startedAt) || a.runId.localeCompare(b.runId);
  }
  candidates.sort(compare);
  optionalRuns.sort(compare);
  const confirmed = report?.resolution.kind === "confirmed" ? report.resolution.runId : null;
  const creditedRunId = candidates.find(run => run.runId === confirmed && run.eligible)?.runId ?? null;
  const creditedReport = creditedRunId ? report : null;
  const effort = creditedReport?.effort ?? null;
  return {
    weekStart: week.startDate, wednesdayDate: wednesday.date, plannedWednesdayMiles: wednesday.miles,
    plannedSundayMiles: sunday.miles, plannedWeekMiles: week.totalMiles,
    actualMiles: actualMeters / METERS_PER_MILE, optionalMiles: optionalMeters / METERS_PER_MILE,
    candidates, optionalRuns, creditedRunId, needsReview: confirmed !== null && creditedRunId === null,
    effort, recovery: creditedReport?.recovery ?? null,
    status: creditedRunId ? (effort === "unusually_hard" ? "completed_unusually_hard" : "completed")
      : report?.resolution.kind === "skipped" ? "skipped" : "unreported",
  };
}

export function applyFiveDayWednesdayEvidence(
  plan: SavedFiveDayAccountWeek, runs: readonly CompletedRun[], current: FiveDayWednesdayReport | null,
  mutation: FiveDayWednesdayMutation,
): FiveDayWednesdayReport | null {
  const evidence = summarizeFiveDayWednesdayEvidence(plan, runs, current);
  const { weekStart } = evidence;
  if (mutation.weekStart !== weekStart) throw new Error("That request belongs to a different week. Reopen Training Check.");
  switch (mutation.kind) {
    case "clear": return null;
    case "skip": return { weekStart, resolution: { kind: "skipped" }, effort: null, recovery: null };
    case "confirm": {
      if (!evidence.candidates.some(run => run.runId === mutation.runId && run.eligible)) {
        throw new Error("Choose an available Wednesday activity without a link to another workout.");
      }
      if (evidence.creditedRunId === mutation.runId) return current;
      return { weekStart, resolution: { kind: "confirmed", runId: mutation.runId }, effort: null, recovery: null };
    }
    case "feedback": {
      if (!current || evidence.creditedRunId !== mutation.runId) {
        throw new Error("Confirm this recorded activity before reporting effort or recovery.");
      }
      return { ...current, effort: mutation.effort, recovery: mutation.recovery };
    }
  }
}

function finiteMiles(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}
function isOuting(value: unknown): value is RecordedOuting {
  return object(value) && isCompletedRunIdValue(value.runId) && isDateOnly(value.date) && finiteMiles(value.miles)
    && isUtcDateTime(value.startedAt) && isIanaTimeZone(value.timeZone) && typeof value.durationSeconds === "number"
    && Number.isSafeInteger(value.durationSeconds) && value.durationSeconds >= 0
    && (value.source === "manual" || value.source === "garmin_connect" || value.source === "apple_health")
    && (value.recordedEffort === null || ["much_easier_than_expected", "easier_than_expected", "about_right",
      "harder_than_expected", "much_harder_than_expected"].some(effort => effort === value.recordedEffort));
}

function isEvidence(value: unknown): value is FiveDayWednesdayEvidence {
  if (!object(value) || !isDateOnly(value.weekStart) || value.wednesdayDate !== addDays(value.weekStart, 2)
    || value.plannedWednesdayMiles !== 4 || value.plannedSundayMiles !== 9 || value.plannedWeekMiles !== 25
    || !finiteMiles(value.actualMiles) || !finiteMiles(value.optionalMiles) || value.optionalMiles > value.actualMiles
    || typeof value.needsReview !== "boolean" || !isEffort(value.effort) || !isRecovery(value.recovery)
    || !Array.isArray(value.optionalRuns) || !value.optionalRuns.every(isOuting)
    || !Array.isArray(value.candidates) || !value.candidates.every(entry => isOuting(entry)
      && entry.date === value.wednesdayDate && "eligible" in entry && typeof entry.eligible === "boolean")) return false;
  if (value.creditedRunId === null) return (value.status === "unreported" || value.status === "skipped" && !value.needsReview)
    && value.effort === null && value.recovery === null;
  return isCompletedRunIdValue(value.creditedRunId) && !value.needsReview
    && value.candidates.some(run => run.runId === value.creditedRunId && run.eligible)
    && value.status === (value.effort === "unusually_hard" ? "completed_unusually_hard" : "completed");
}

export function decodeFiveDayWednesdayEvidence(value: unknown): FiveDayWednesdayEvidence {
  if (!isEvidence(value)) throw new Error("The Wednesday activity evidence could not be read.");
  return value;
}
