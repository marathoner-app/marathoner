import { isOptionalDays, optionalConflicts, type OptionalDays } from "./fiveDayOptional.js";
import { isDateOnly, type DateOnly } from "./dates.js";
import { evaluateFiveDayWeek } from "./fiveDayOpening.js";
import { fiveDayReviewMiles as formatMiles, validFiveDayTargets, type FiveDayWeekEvidence } from "./fiveDayWeekEvidence.js";
import { addDays, scheduleWeekdays, weekdays } from "./rehearsalWeekCalendar.js";
import type { Weekday } from "./types.js";

export type FiveDayGrowthDay = "tuesday" | "wednesday" | "thursday";
export type FiveDayNextWeekChoice = "repeat" | "increase";
export interface FiveDaySkipAnswer {
  readonly reason: "travel" | "schedule" | "felt_hard" | "other";
  readonly affectsNextWeek: boolean;
}

export interface FiveDayNextWeekAnswers {
  readonly optionalDays?: OptionalDays;
  readonly weekFeel: "comfortable" | "hard" | null;
  readonly wouldRepeat: boolean | null;
  readonly growDay: FiveDayGrowthDay | null;
  readonly timeLimitMinutes: number | null;
  /** Elapsed time, including stops, supplied when checking a personal weekday limit. */
  readonly elapsedMinutesForFourMiles?: number;
  readonly spacingWorks: boolean | null;
  readonly skips: Readonly<Record<string, FiveDaySkipAnswer>>;
}

export const initialFiveDayNextWeekAnswers: FiveDayNextWeekAnswers = {
  weekFeel: null, wouldRepeat: null, growDay: null, timeLimitMinutes: null, spacingWorks: null, skips: {},
};

export interface FiveDayNextWeekPreview {
  readonly optionalDays?: OptionalDays;
  readonly version: "five-day-next-week@1" | "five-day-next-week@2";
  readonly elapsedMinutesPerMile?: number | null;
  readonly choice: FiveDayNextWeekChoice;
  readonly sourceWeekStart: DateOnly;
  readonly startDate: DateOnly;
  readonly previousTotalMiles: number;
  readonly totalMiles: number;
  readonly goalWeeklyMiles: 30;
  readonly days: readonly {
    readonly day: Weekday;
    readonly date: DateOnly;
    readonly previousMiles: number;
    readonly miles: number;
    readonly estimatedMinutes: number | null;
  }[];
}

const growthDays: readonly FiveDayGrowthDay[] = ["tuesday", "wednesday", "thursday"];
// v1 follows the accepted, all-easy 25-mile practice week. Its worked elapsed pace is 10 min/mi.
const exampleElapsedPace = 10;

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function hasFields(value: unknown, keys: readonly string[]): value is Record<string, unknown> {
  return record(value) && Object.keys(value).length === keys.length && keys.every(key => Object.prototype.hasOwnProperty.call(value, key));
}
function isGrowthDay(value: unknown): value is FiveDayGrowthDay {
  return growthDays.some(day => day === value);
}

export function isFiveDayNextWeekAnswers(value: unknown): value is FiveDayNextWeekAnswers {
  if (!record(value)) return false;
  const extras = "optionalDays" in value;
  if (extras && !isOptionalDays(value.optionalDays)) return false;
  const hasPace = "elapsedMinutesForFourMiles" in value;
  if (!hasFields(value, ["weekFeel", "wouldRepeat", "growDay", "timeLimitMinutes", "spacingWorks", "skips",
    ...(extras ? ["optionalDays"] : []), ...(hasPace ? ["elapsedMinutesForFourMiles"] : [])])) return false;
  if (hasPace && ((!extras && value.timeLimitMinutes === null) || typeof value.elapsedMinutesForFourMiles !== "number"
    || !Number.isFinite(value.elapsedMinutesForFourMiles) || value.elapsedMinutesForFourMiles / 4 <= 0)) return false;
  return (value.weekFeel === null || value.weekFeel === "comfortable" || value.weekFeel === "hard")
    && (value.wouldRepeat === null || typeof value.wouldRepeat === "boolean")
    && (value.growDay === null || isGrowthDay(value.growDay))
    && (value.timeLimitMinutes === null || (isGrowthDay(value.growDay) && typeof value.timeLimitMinutes === "number"
      && Number.isFinite(value.timeLimitMinutes) && value.timeLimitMinutes >= 0))
    && (value.spacingWorks === null || typeof value.spacingWorks === "boolean")
    && record(value.skips) && Object.keys(value.skips).length <= 5
    && Object.entries(value.skips).every(([date, answer]) => isDateOnly(date)
      && hasFields(answer, ["reason", "affectsNextWeek"]) && typeof answer.affectsNextWeek === "boolean"
      && ["travel", "schedule", "felt_hard", "other"].some(reason => reason === answer.reason));
}

export function fiveDayDecisionPace(evidence: FiveDayWeekEvidence, answers: FiveDayNextWeekAnswers) {
  return answers.elapsedMinutesForFourMiles === undefined ? evidence.elapsedMinutesPerMile : answers.elapsedMinutesForFourMiles / 4;
}

// This decision follows the reviewed week immediately. A later gap needs newer training evidence.
export function elapsedFiveDayFollowup(weekStart: DateOnly, today: DateOnly): string | null {
  const lastOuting = addDays(weekStart, 13);
  if (today <= lastOuting) return null;
  return `The follow-up week ended on ${lastOuting}. Review your training since that week before choosing a new schedule.`;
}

function buildNextWeek(sourceWeekStart: DateOnly, choice: FiveDayNextWeekChoice, growDay: FiveDayGrowthDay | null,
  previousTotalMiles: number, targets: readonly number[], elapsedPace?: number | null, optionalDays?: OptionalDays): FiveDayNextWeekPreview {
  const pace = elapsedPace === undefined ? exampleElapsedPace : elapsedPace;
  const startDate = addDays(sourceWeekStart, 7);
  const days = scheduleWeekdays(startDate, weekdays).map(({ day, date }, index) => {
    const previousMiles = targets[index];
    const miles = previousMiles + (choice === "increase" && day === growDay ? 1 : 0);
    return { day, date, previousMiles, miles, estimatedMinutes: pace === null ? null : Math.ceil(miles * pace) };
  });
  return { version: elapsedPace === undefined ? "five-day-next-week@1" : "five-day-next-week@2",
    ...(optionalDays && { optionalDays }),
    ...(elapsedPace === undefined ? {} : { elapsedMinutesPerMile: elapsedPace }), choice, sourceWeekStart, startDate,
    previousTotalMiles, totalMiles: days.reduce((sum, day) => sum + day.miles, 0), goalWeeklyMiles: 30, days };
}

// Reopen the exact accepted v1 calendar, including the dates and the distance of every easy run.
export function isFiveDayNextWeekPreview(value: unknown): value is FiveDayNextWeekPreview {
  if (!record(value)) return false;
  const live = value.version === "five-day-next-week@2";
  const extras = "optionalDays" in value;
  if (extras && (!live || !isOptionalDays(value.optionalDays))) return false;
  const pace = live ? value.elapsedMinutesPerMile : undefined;
  if (live && !(pace === null || (typeof pace === "number" && Number.isFinite(pace) && pace > 0))) return false;
  if (!hasFields(value, ["version", "choice", "sourceWeekStart", "startDate", "previousTotalMiles", "totalMiles", "goalWeeklyMiles", "days", ...(extras ? ["optionalDays"] : []), ...(live ? ["elapsedMinutesPerMile"] : [])])
    || (!live && value.version !== "five-day-next-week@1") || !isDateOnly(value.sourceWeekStart)
    || new Date(value.sourceWeekStart + "T00:00:00Z").getUTCDay() !== 1
    || (value.choice !== "repeat" && value.choice !== "increase") || (!live && value.previousTotalMiles !== 25) || (value.previousTotalMiles === 30 && value.choice !== "repeat")
    || value.goalWeeklyMiles !== 30 || !Array.isArray(value.days) || value.days.length !== 7) return false;
  const days: unknown[] = value.days;
  const targets = days.map(day => record(day) ? day.previousMiles : undefined);
  if (!validFiveDayTargets(targets, value.previousTotalMiles, live)) return false;
  const growing = days.find(day => record(day) && day.previousMiles !== day.miles);
  let growDay: FiveDayGrowthDay | null = null;
  if (value.choice === "increase") {
    if (!record(growing) || !isGrowthDay(growing.day)) return false;
    growDay = growing.day;
  }
  const expected = buildNextWeek(value.sourceWeekStart, value.choice, growDay, value.previousTotalMiles, targets as number[], live ? pace as number | null : undefined);
  if (isOptionalDays(value.optionalDays) && optionalConflicts(expected.startDate, value.optionalDays,
    expected.elapsedMinutesPerMile ?? null).length) return false;
  return value.startDate === expected.startDate && value.totalMiles === expected.totalMiles
    && expected.days.every((row, index) => {
      const actual = days[index];
      return hasFields(actual, ["day", "date", "previousMiles", "miles", "estimatedMinutes"])
        && row.day === actual.day && row.date === actual.date && row.miles === actual.miles
        && row.previousMiles === actual.previousMiles && row.estimatedMinutes === actual.estimatedMinutes;
    });
}

function missingChecks(evidence: FiveDayWeekEvidence, answers: FiveDayNextWeekAnswers) {
  const reasons: string[] = [];
  const skippedDays = evidence.days.filter(day => day.status === "skipped");
  if (skippedDays.length > 1) {
    reasons.push("You missed several prescribed outings. Review how many days and miles you can repeat before choosing the next schedule.");
  }
  const ratedEveryRun = evidence.requiredCompleted > 0 && evidence.days.every(day => day.status === "skipped" || day.effort !== null);
  if (answers.weekFeel === null && !ratedEveryRun) {
    reasons.push("Tell Training Check how the week felt overall, or review the individual outings.");
  }
  if (answers.wouldRepeat === null) reasons.push("Say whether these five running days felt repeatable.");
  if (answers.wouldRepeat === false) reasons.push("Revisit the five-day schedule before planning another week at this load.");
  for (const date of Object.keys(answers.skips)) {
    if (!evidence.days.some(day => day.date === date && day.status === "skipped")) {
      reasons.push("An outing in your skip report has changed. Review the latest week.");
      break;
    }
  }
  for (const outing of evidence.days) {
    const day = outing.day[0].toUpperCase() + outing.day.slice(1);
    if (outing.needsReview || outing.status === "unreported") {
      reasons.push(`Review ${day} and confirm a recorded run or mark the outing as skipped.`);
    } else if (outing.status === "skipped") {
      const skip = answers.skips[outing.date];
      if (!skip) reasons.push(`Say why you skipped ${day} and whether it affects the coming week.`);
      else if (skip.affectsNextWeek) reasons.push(`The reason you skipped ${day} still affects next week. Revisit that day's schedule before accepting it.`);
    } else {
      const credited = outing.candidates.find(run => run.runId === outing.creditedRunId);
      if (!outing.workoutAssessment && credited && credited.miles < outing.plannedMiles && formatMiles.format(credited.miles) !== formatMiles.format(outing.plannedMiles)) {
        reasons.push(`Your credited ${day} run covered ${formatMiles.format(credited.miles)} of ${outing.plannedMiles} planned miles. Review the distance you can comfortably repeat on that day before planning next week.`);
      }
      if (outing.recovery === "still_recovering" || (outing.effort === "unusually_hard" && !outing.recovery)) {
        reasons.push(`Check in on recovery from ${day} before choosing next week.`);
      }
      const recorded = credited?.recordedEffort;
      if (!outing.effort && (recorded === "harder_than_expected" || recorded === "much_harder_than_expected")) {
        reasons.push(`Your ${day} run was logged as harder than expected. Review how that outing felt.`);
      }
    }
  }
  return reasons;
}

function scheduleConflicts(preview: FiveDayNextWeekPreview, answers: FiveDayNextWeekAnswers) {
  const { growDay, timeLimitMinutes } = answers;
  return evaluateFiveDayWeek("seven-day", preview.days, {
    elapsedMinutesPerMile: preview.elapsedMinutesPerMile === undefined ? exampleElapsedPace : preview.elapsedMinutesPerMile,
    dayLimitsMinutes: growDay && timeLimitMinutes !== null ? { [growDay]: timeLimitMinutes } : {},
    spacingConfirmed: preview.choice === "increase" ? answers.spacingWorks === true : undefined,
  }).conflicts;
}

export function evaluateFiveDayNextWeek(evidence: FiveDayWeekEvidence, answers: FiveDayNextWeekAnswers): {
  repeat: FiveDayNextWeekPreview | null;
  increase: FiveDayNextWeekPreview | null;
  reasons: string[];
} {
  // Review a pain report from any recorded outing, including an unmatched or optional run.
  if (evidence.optionalRuns.some(run => run.unusualPain === true)
    || evidence.days.some(day => day.candidates.some(run => run.unusualPain === true))) {
    return { repeat: null, increase: null, reasons: [
      "Pause running and follow up on the pain or concerning symptoms you reported before planning another outing.",
    ] };
  }
  if (!isFiveDayNextWeekAnswers(answers)) return { repeat: null, increase: null, reasons: ["Review the weekly answers and selected weekday limit."] };
  if (evidence.elapsedMinutesPerMile === undefined && (answers.elapsedMinutesForFourMiles !== undefined || answers.optionalDays)) {
    return { repeat: null, increase: null, reasons: ["This practice example uses its original elapsed pace."] };
  }
  const pace = fiveDayDecisionPace(evidence, answers);
  const reasons = missingChecks(evidence, answers);
  const total = evidence.plannedWeekMiles;
  const targets = scheduleWeekdays(evidence.weekStart, weekdays).map(({ day }) =>
    evidence.days.find(outing => outing.day === day)?.plannedMiles ?? 0);
  if (!validFiveDayTargets(targets, total, evidence.elapsedMinutesPerMile !== undefined)) return { repeat: null, increase: null, reasons: ["Review the distances in your approved week."] };
  const repeat = buildNextWeek(evidence.weekStart, "repeat", null, total, targets, pace, answers.optionalDays);
  reasons.push(...optionalConflicts(repeat.startDate, answers.optionalDays, pace ?? null));
  reasons.push(...scheduleConflicts(repeat, answers));
  if (reasons.length) return { repeat: null, increase: null, reasons };
  if (evidence.days.some(day => day.workoutAssessment === "shortened")) {
    reasons.push("You shortened a run. Your recorded miles count. You can review a repeat week without adding the remaining miles.");
  } else if (evidence.requiredCompleted < 5) {
    reasons.push(`You completed ${evidence.requiredCompleted} of five prescribed runs. Your ${formatMiles.format(evidence.actualMiles)} recorded miles include ${formatMiles.format(evidence.optionalMiles)} optional miles. You can repeat the ${total}-mile week.`);
  }
  if (answers.weekFeel === "hard" || evidence.days.some(day => day.effort === "unusually_hard")) {
    reasons.push("You reported unusually hard running this week. Repeat the familiar distances and check in again.");
  }
  if (reasons.length || total === 30) return { repeat, increase: null, reasons };
  if (!answers.growDay) return { repeat, increase: null, reasons: ["Choose a weekday with room for one more easy mile to compare it with repeating this week."] };
  const increase = buildNextWeek(evidence.weekStart, "increase", answers.growDay, total, targets, pace, answers.optionalDays);
  const conflicts = scheduleConflicts(increase, answers);
  return { repeat, increase: conflicts.length ? null : increase, reasons: conflicts };
}
