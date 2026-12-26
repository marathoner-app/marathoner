import { dateOnlyInTimeZone, isDateOnly, isIanaTimeZone, isUtcDateTime,
  type DateOnly, type IanaTimeZone, type UtcDateTime } from "./dates.js";
import { developmentWeekPlanIds, developmentWeekWorkoutId } from "./developmentWeekIds.js";
import { startingMiles, restoreFiveDayAccountWeek, type SavedFiveDayAccountWeek } from "./fiveDayAccountWeek.js";
import { isCompletedRunIdValue } from "./identifiers.js";
import { addDays } from "./rehearsalWeekCalendar.js";
import type { CompletedRun, PerceivedEffort, Weekday, WorkoutAssessment } from "./types.js";
import { METERS_PER_MILE } from "./units.js";

// Keep credited activity distances and target comparisons at the precision shown in Training Check.
export const fiveDayReviewMiles = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });

type Effort = "manageable" | "unusually_hard" | null;
type Recovery = "recovered" | "still_recovering" | null;
type Feedback = { readonly effort: Effort; readonly recovery: Recovery };
type WeekKey = { readonly weekStart: DateOnly };

export type FiveDayOutingMutation = WeekKey & (
  | { readonly kind: "confirm"; readonly runId: string }
  | { readonly kind: "skip" | "clear" }
  | ({ readonly kind: "feedback"; readonly runId: string } & Feedback)
);

// Only a runner's decision is saved. Activity facts are read again from Track on every check.
export type FiveDayOutingReport = WeekKey & Feedback & {
  readonly resolution: { readonly kind: "confirmed" | "track"; readonly runId: string } | { readonly kind: "skipped" };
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
  readonly unusualPain?: boolean;
}

export type FiveDayWeekMutation = FiveDayOutingMutation & { readonly date: DateOnly };
export type FiveDayWeekReports = Readonly<Partial<Record<DateOnly, FiveDayOutingReport>>>;

export interface FiveDayOutingEvidence extends Feedback {
  readonly day: Weekday;
  readonly date: DateOnly;
  readonly plannedMiles: number;
  /** All distinct Track records on this date, including any second outing. */
  readonly recordedMiles: number;
  readonly candidates: readonly (RecordedOuting & { readonly eligible: boolean })[];
  readonly creditedRunId: string | null;
  readonly workoutAssessment?: WorkoutAssessment;
  /** A durable Track link credited this outing without a separate Training Check report. */
  readonly creditedFromTrack?: true;
  readonly needsReview: boolean;
  readonly status: "unreported" | "skipped" | "completed" | "completed_unusually_hard";
}

export interface FiveDayWeekEvidence extends WeekKey {
  /** The account runner’s estimate. Older worked examples use their original pace. */
  readonly elapsedMinutesPerMile?: number | null;
  readonly plannedWeekMiles: number;
  readonly goalWeeklyMiles: number;
  readonly actualMiles: number;
  readonly optionalMiles: number;
  readonly optionalRuns: readonly RecordedOuting[];
  readonly requiredCompleted: number;
  readonly days: readonly FiveDayOutingEvidence[];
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

export function isFiveDayOutingMutation(value: unknown): value is FiveDayOutingMutation {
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

function isReport(value: unknown): value is FiveDayOutingReport {
  if (!object(value) || !fields(value, ["weekStart", "resolution", "effort", "recovery"])
    || !isDateOnly(value.weekStart) || !isEffort(value.effort) || !isRecovery(value.recovery)
    || !object(value.resolution)) return false;
  const resolution = value.resolution;
  return (resolution.kind === "skipped" && fields(resolution, ["kind"]) && value.effort === null && value.recovery === null)
    || ((resolution.kind === "confirmed" || resolution.kind === "track") && fields(resolution, ["kind", "runId"]) && isCompletedRunIdValue(resolution.runId));
}

export function decodeFiveDayOutingReport(value: unknown): FiveDayOutingReport | null {
  if (value === null || isReport(value)) return value;
  throw new Error("The saved outing report could not be read.");
}

function describeRun(run: CompletedRun, date: DateOnly): RecordedOuting {
  return { runId: run.id, date, miles: run.distance / METERS_PER_MILE,
    startedAt: run.startedAt, timeZone: run.timeZone, durationSeconds: run.duration,
    source: run.importProvider ?? "manual", recordedEffort: run.perceivedEffort ?? null,
    ...(run.unusualPain === undefined ? {} : { unusualPain: run.unusualPain }) };
}

export function isFiveDayWeekMutation(value: unknown): value is FiveDayWeekMutation {
  if (!object(value)) return false;
  const { date, ...mutation } = value;
  return isDateOnly(date) && isFiveDayOutingMutation(mutation);
}

// These dates and distances identify the accepted v1 schedule used by this rehearsal.
const requiredDays = [
  { offset: 1, day: "tuesday" },
  { offset: 2, day: "wednesday" },
  { offset: 3, day: "thursday" },
  { offset: 5, day: "saturday" },
  { offset: 6, day: "sunday" },
] as const;

export function decodeFiveDayWeekReports(value: unknown, weekStart: DateOnly): FiveDayWeekReports {
  if (!object(value)) throw new Error("The saved outing reports could not be read.");
  const dates = new Set(requiredDays.map(day => addDays(weekStart, day.offset)));
  const assigned = new Set<string>();
  const reports: Partial<Record<DateOnly, FiveDayOutingReport>> = {};
  for (const [date, report] of Object.entries(value)) {
    if (!isDateOnly(date) || !dates.has(date) || !isReport(report) || report.weekStart !== weekStart) {
      throw new Error("An outing report belongs to a different week or an unsupported date.");
    }
    if (report.resolution.kind !== "skipped") {
      const { runId } = report.resolution;
      if (assigned.has(runId)) throw new Error("One activity was assigned to two outings.");
      assigned.add(runId);
    }
    reports[date] = report;
  }
  return reports;
}

function latestRecords(runs: readonly CompletedRun[]) {
  const byId = new Map<string, CompletedRun>();
  for (const run of runs) {
    const previous = byId.get(run.id);
    if (!previous || Date.parse(run.updatedAt) > Date.parse(previous.updatedAt)) byId.set(run.id, run);
  }
  return byId.values();
}

function summarizeOuting(
  day: Weekday, date: DateOnly, plannedMiles: number,
  runs: readonly CompletedRun[], reports: FiveDayWeekReports, planId: string | null, originalDate = date,
): FiveDayOutingEvidence {
  const report = reports[date];
  const workoutId = developmentWeekWorkoutId(originalDate);
  const linked = planId ? runs.filter(run => run.plannedWorkoutPlanId === planId
    && run.plannedWorkoutId === workoutId) : [];
  const linkedIds = new Set<string>(linked.map(run => run.id));
  const candidates = runs.map(run => ({
    ...describeRun(run, date),
    eligible: linkedIds.has(run.id) || (!run.plannedWorkoutId && !run.plannedWorkoutPlanId),
  })).sort(compareOutings);
  const resolution = report?.resolution;
  const confirmed = resolution && resolution.kind !== "skipped" ? resolution.runId : null;
  let credited = candidates.find(run => run.eligible && run.runId === confirmed &&
    (resolution?.kind !== "track" || linkedIds.has(run.runId)));
  // A Track link is itself a choice. A prior explicit skip or selection still takes priority.
  if (!report && linked.length === 1) {
    const runId = linked[0].id;
    const assignedElsewhere = Object.values(reports).some(other => other && other.resolution.kind !== "skipped"
      && other.resolution.runId === runId);
    if (!assignedElsewhere) credited = candidates.find(run => run.runId === runId);
  }
  const assessment = linked.find(run => run.id === credited?.runId)?.workoutAssessment;
  const effort = credited ? report?.effort ?? null : null;
  let status: FiveDayOutingEvidence["status"] = "unreported";
  if (report?.resolution.kind === "skipped") status = "skipped";
  if (credited) status = effort === "unusually_hard" ? "completed_unusually_hard" : "completed";
  return {
    day, date, plannedMiles, recordedMiles: sumMiles(runs), candidates, creditedRunId: credited?.runId ?? null,
    ...(assessment && { workoutAssessment: assessment }),
    ...(!report && credited ? { creditedFromTrack: true as const } : {}),
    needsReview: confirmed !== null && !credited, status, effort, recovery: credited ? report?.recovery ?? null : null,
  };
}

function compareOutings(a: RecordedOuting, b: RecordedOuting) {
  return Date.parse(a.startedAt) - Date.parse(b.startedAt) || a.runId.localeCompare(b.runId);
}

function sumMiles(runs: readonly CompletedRun[]) {
  return runs.reduce((total, run) => total + run.distance, 0) / METERS_PER_MILE;
}

export function summarizeFiveDayWeekEvidence(
  plan: SavedFiveDayAccountWeek, runs: readonly CompletedRun[], reports: FiveDayWeekReports,
): FiveDayWeekEvidence {
  if (!plan.accepted) throw new Error("Approve the five-day practice week before checking the recorded outings.");
  const week = restoreFiveDayAccountWeek(plan);
  const personal = plan.accepted.kind === "startTraining";
  return summarizeScheduledFiveDays(week, runs, reports, personal ? developmentWeekPlanIds.fiveDay : null,
    plan.accepted.kind === "startTraining" ? plan.accepted.elapsedMinutesPerMile : undefined);
}

export function summarizeScheduledFiveDays(
  week: { startDate: DateOnly; totalMiles: number; days: readonly { date: DateOnly; originalDate?: DateOnly; day: Weekday; miles: number }[] },
  runs: readonly CompletedRun[], reports: FiveDayWeekReports, planId: string | null, pace?: number | null,
): FiveDayWeekEvidence {
  const byDate = new Map(week.days.map(day => [day.date, [] as CompletedRun[]]));
  for (const run of latestRecords(runs)) {
    const date = dateOnlyInTimeZone(new Date(run.startedAt), run.timeZone);
    byDate.get(date)?.push(run);
  }
  const days: FiveDayOutingEvidence[] = [];
  const optionalRuns: RecordedOuting[] = [];
  let optionalMeters = 0;
  for (const day of week.days) {
    const records = byDate.get(day.date)!;
    if (day.miles === 0) {
      optionalRuns.push(...records.map(run => describeRun(run, day.date)));
      for (const run of records) optionalMeters += run.distance;
    } else {
      const report = reports[day.date];
      if (report && report.weekStart !== week.startDate) throw new Error("That report belongs to a different week.");
      days.push(summarizeOuting(day.day, day.date, day.miles, records, reports, planId, day.originalDate));
    }
  }
  return {
    ...(pace === undefined ? {} : { elapsedMinutesPerMile: pace }),
    weekStart: week.startDate, plannedWeekMiles: week.totalMiles, goalWeeklyMiles: 30,
    days, requiredCompleted: days.filter(day => day.creditedRunId !== null && day.workoutAssessment !== "shortened").length,
    actualMiles: sumMiles(Array.from(byDate.values()).flat()), optionalMiles: optionalMeters / METERS_PER_MILE, optionalRuns: optionalRuns.sort(compareOutings),
  };
}

export function applyFiveDayWeekEvidence(
  plan: SavedFiveDayAccountWeek, runs: readonly CompletedRun[], reports: FiveDayWeekReports, mutation: FiveDayWeekMutation,
): FiveDayWeekReports {
  return updateFiveDayReports(summarizeFiveDayWeekEvidence(plan, runs, reports), reports, mutation);
}

export function updateFiveDayReports(evidence: FiveDayWeekEvidence, reports: FiveDayWeekReports, mutation: FiveDayWeekMutation): FiveDayWeekReports {
  if (evidence.weekStart !== mutation.weekStart) throw new Error("That request belongs to a different week. Reopen Training Check.");
  const { weekStart, date } = mutation;
  const row = evidence.days.find(outing => outing.date === date);
  if (!row) throw new Error("Choose a required outing in the approved week.");
  const updated = { ...reports };
  switch (mutation.kind) {
    case "clear":
      delete updated[date];
      break;
    case "skip":
      updated[date] = { weekStart, resolution: { kind: "skipped" }, effort: null, recovery: null };
      break;
    case "confirm": {
      if (!row.candidates.some(run => run.eligible && run.runId === mutation.runId)) {
        const weekday = row.day[0].toUpperCase() + row.day.slice(1);
        throw new Error(`Choose an available ${weekday} activity without a link to another workout.`);
      }
      if (row.creditedRunId === mutation.runId) return reports;
      const previousOuting = Object.entries(reports).find(([otherDate, report]) =>
        otherDate !== date && report !== undefined && report.resolution.kind !== "skipped" && report.resolution.runId === mutation.runId);
      if (previousOuting) throw new Error(`Clear the report for ${previousOuting[0]} before assigning this activity to another date.`);
      updated[date] = { weekStart, resolution: { kind: "confirmed", runId: mutation.runId }, effort: null, recovery: null };
      break;
    }
    case "feedback": {
      const current = reports[date];
      if (row.creditedRunId !== mutation.runId) throw new Error("Confirm this recorded activity before reporting effort or recovery.");
      updated[date] = { weekStart, resolution: current?.resolution ?? { kind: "track", runId: mutation.runId },
        effort: mutation.effort, recovery: mutation.recovery };
      break;
    }
  }
  return updated;
}

export function finiteMiles(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}
export function isRecordedOuting(value: unknown): value is RecordedOuting {
  return object(value) && isCompletedRunIdValue(value.runId) && isDateOnly(value.date) && finiteMiles(value.miles)
    && isUtcDateTime(value.startedAt) && isIanaTimeZone(value.timeZone) && typeof value.durationSeconds === "number"
    && Number.isSafeInteger(value.durationSeconds) && value.durationSeconds >= 0
    && (value.unusualPain === undefined || typeof value.unusualPain === "boolean")
    && (value.source === "manual" || value.source === "garmin_connect" || value.source === "apple_health")
    && (value.recordedEffort === null || ["much_easier_than_expected", "easier_than_expected", "about_right",
      "harder_than_expected", "much_harder_than_expected"].some(effort => effort === value.recordedEffort));
}

export function isOutingFeedbackEvidence(value: Record<string, unknown>, date: DateOnly) {
  if (typeof value.needsReview !== "boolean" || !isEffort(value.effort) || !isRecovery(value.recovery)
    || !Array.isArray(value.candidates) || !value.candidates.every(entry => isRecordedOuting(entry)
      && entry.date === date && "eligible" in entry && typeof entry.eligible === "boolean")) return false;
  if (value.workoutAssessment !== undefined && (value.creditedRunId === null ||
    (value.workoutAssessment !== "shortened" && value.workoutAssessment !== "as_planned"))) return false;
  if (value.creditedFromTrack !== undefined && (value.creditedFromTrack !== true || value.creditedRunId === null
    || value.effort !== null || value.recovery !== null)) return false;
  if (value.creditedRunId === null) {
    if (value.effort !== null || value.recovery !== null) return false;
    return value.status === "unreported" || (value.status === "skipped" && !value.needsReview);
  }
  return isCompletedRunIdValue(value.creditedRunId) && !value.needsReview
    && value.candidates.some(run => run.runId === value.creditedRunId && run.eligible)
    && value.status === (value.effort === "unusually_hard" ? "completed_unusually_hard" : "completed");
}

// Check the whole Monday-first schedule. A 26-mile total alone does not tell us
// which easy run the runner lengthened. Saturday only changes in the authored 30.
export function validFiveDayTargets(miles: readonly unknown[], total: unknown, personal: boolean): total is number {
  if (miles.length !== 7 || typeof total !== "number" || !Number.isInteger(total) || total < 24 || total > 30) return false;
  if (!personal && total !== 24 && total !== 25) return false;
  const schedule = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"] as const;
  let sum = 0;
  for (const [i, day] of schedule.entries()) {
    const distance = miles[i];
    if (typeof distance !== "number" || !Number.isInteger(distance)) return false;
    const fixed = !personal || miles[5] === 5;
    const base = startingMiles(day, fixed && (total === 25 || total === 30) ? total : 24);
    const maximum = !fixed && i >= 1 && i <= 3 ? 6 : base;
    if (distance < base || distance > maximum) return false;
    sum += distance;
  }
  return sum === total;
}

function isWeekEvidence(value: unknown): value is FiveDayWeekEvidence {
  if (!object(value) || !isDateOnly(value.weekStart) || value.goalWeeklyMiles !== 30
    || !finiteMiles(value.actualMiles) || !finiteMiles(value.optionalMiles) || value.optionalMiles > value.actualMiles
    || !Array.isArray(value.optionalRuns) || !Array.isArray(value.days) || value.days.length !== requiredDays.length) return false;
  if (value.elapsedMinutesPerMile != null && (typeof value.elapsedMinutesPerMile !== "number"
    || !Number.isFinite(value.elapsedMinutesPerMile) || value.elapsedMinutesPerMile <= 0)) return false;
  const weekStart = value.weekStart;
  const optionalDates = [weekStart, addDays(weekStart, 4)];
  const seen = new Set<string>();
  function countOutings(runs: unknown[], dates: DateOnly[]): number | null {
    let meters = 0;
    for (const run of runs) {
      if (!isRecordedOuting(run) || !dates.includes(run.date) || seen.has(run.runId)) return null;
      seen.add(run.runId);
      meters += Math.round(run.miles * METERS_PER_MILE);
    }
    return meters;
  }
  const optionalMeters = countOutings(value.optionalRuns, optionalDates);
  if (optionalMeters === null || optionalMeters !== Math.round(value.optionalMiles * METERS_PER_MILE)) return false;
  let meters = optionalMeters;
  let completed = 0;
  const targets = Array<number>(7).fill(0);
  for (const [index, row] of value.days.entries()) {
    const target = requiredDays[index];
    const date = addDays(weekStart, target.offset);
    if (!object(row) || row.day !== target.day || row.date !== date || typeof row.plannedMiles !== "number"
      || !finiteMiles(row.recordedMiles) || !isOutingFeedbackEvidence(row, date) || !Array.isArray(row.candidates)) return false;
    targets[target.offset] = row.plannedMiles;
    const recordedMeters = countOutings(row.candidates, [date]);
    if (recordedMeters === null || recordedMeters !== Math.round(row.recordedMiles * METERS_PER_MILE)) return false;
    meters += recordedMeters;
    if (row.creditedRunId !== null && row.workoutAssessment !== "shortened") completed++;
  }
  return validFiveDayTargets(targets, value.plannedWeekMiles, value.elapsedMinutesPerMile !== undefined)
    && value.requiredCompleted === completed && meters === Math.round(value.actualMiles * METERS_PER_MILE);
}

export function decodeFiveDayWeekEvidence(value: unknown): FiveDayWeekEvidence {
  if (!isWeekEvidence(value)) throw new Error("The week’s activity evidence could not be read.");
  return value;
}
