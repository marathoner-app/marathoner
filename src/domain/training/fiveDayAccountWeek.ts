import { isOptionalDays, optionalConflicts, type OptionalDays } from "./fiveDayOptional.js";
import { isDateOnly, type DateOnly } from "./dates.js";
import { buildFiveDayOpening } from "./fiveDayOpening.js";
import type { FiveDayOpeningReports } from "./fiveDayOpeningCredit.js";
import type { Weekday } from "./types.js";
import { evaluateFiveDayTrainingCheck, type FiveDayCheckPreview } from "./fiveDayTrainingCheck.js";
import { milesToMeters } from "./units.js";
import { addDays, scheduleWeekdays, weekdays } from "./rehearsalWeekCalendar.js";

const version = "five-day-account-week@1";
const openings = buildFiveDayOpening("seven-day").options;
const familiar = openings.find(option => option.id === "retain")!;
const redistributed = openings.find(option => option.id === "redistribute")!;
export function startingMiles(day: Weekday, total: FiveDayTrainingStart["weeklyMiles"]) {
  if (total === 25 && day === "wednesday") return 4;
  return (total === 30 ? redistributed : familiar).days.find(row => row.day === day)!.miles;
}

export interface FiveDayAccountFeedback {
  readonly feel: "manageable" | "hard" | null;
  readonly wouldRepeat: boolean | null;
  readonly wednesdayAvailable: boolean;
  readonly wednesdayLimitMinutes: number | null;
}

interface AcceptWednesday extends FiveDayAccountFeedback {
  readonly kind: "acceptWednesday";
  readonly reviewedWeekStart: DateOnly;
}

export interface FiveDayTrainingStart {
  readonly optionalDays?: OptionalDays;
  readonly kind: "startTraining";
  readonly reviewedWeekStart: DateOnly;
  readonly weeklyMiles: 24 | 25 | 30;
  readonly elapsedMinutesPerMile: number | null;
}

export type FiveDayAccountMutation = { readonly kind: "start" } | AcceptWednesday | FiveDayTrainingStart;

interface SavedPracticeExample {
  readonly version: typeof version;
  readonly revision: 1 | 2;
  readonly openingStartDate: DateOnly;
  readonly goalWeeklyMiles: 30;
  readonly raceDate: null;
  readonly reports: FiveDayOpeningReports;
  readonly accepted: AcceptWednesday | null;
}

interface SavedTrainingStart {
  readonly version: "five-day-training-start@1";
  readonly revision: 1;
  readonly openingStartDate: DateOnly;
  readonly goalWeeklyMiles: 30;
  readonly raceDate: null;
  readonly reports: FiveDayOpeningReports;
  readonly accepted: FiveDayTrainingStart;
}

export type SavedFiveDayAccountWeek = SavedPracticeExample | SavedTrainingStart;

const retainedDays = familiar.days.filter(day => day.miles > 0).map(day => day.day);

/** Check the demands of this particular opening against the runner's saved profile. */
export function fitsFiveDayTrainingStart(profile: {
  experienceLevel?: unknown; currentWeeklyDistance?: unknown; currentRunningFrequencyDaysPerWeek?: unknown;
  longestRecentRunDistance?: unknown; preferredLongRunDay?: unknown; availableTrainingDays?: unknown;
} | null, weeklyMiles: 24 | 25 | 30): boolean {
  if (!profile || profile.experienceLevel !== "consistent") return false;
  const days = profile.availableTrainingDays;
  return typeof profile.currentWeeklyDistance === "number" && profile.currentWeeklyDistance >= milesToMeters(weeklyMiles)
    && typeof profile.currentRunningFrequencyDaysPerWeek === "number" && profile.currentRunningFrequencyDaysPerWeek >= 5
    && typeof profile.longestRecentRunDistance === "number" && profile.longestRecentRunDistance >= milesToMeters(9)
    && (!profile.preferredLongRunDay || profile.preferredLongRunDay === "sunday")
    && Array.isArray(days) && retainedDays.every(day => days.includes(day));
}

// Tuesday is the first outing. Once it has passed, offer the next complete five-day week.
export function firstFiveDayWeekStart(today: DateOnly): DateOnly {
  const daysSinceMonday = (dayOfWeek(today) + 6) % 7;
  return addDays(today, daysSinceMonday <= 1 ? -daysSinceMonday : 7 - daysSinceMonday);
}

export function fiveDayTrainingStartPreview(start: FiveDayTrainingStart): FiveDayCheckPreview {
  const days = scheduleWeekdays(start.reviewedWeekStart, weekdays).map(({ day, date }) => {
    const familiarRun = familiar.days.find(row => row.day === day)!;
    const miles = startingMiles(day, start.weeklyMiles);
    return { day, date, kind: familiarRun.kind, previousMiles: miles, miles, deltaMiles: 0, effort: familiarRun.effort };
  });
  return { version: "five-day-training-check@1", kind: "hold", startDate: start.reviewedWeekStart, raceDate: null,
    days, workout: null, previousTotalMiles: start.weeklyMiles, totalMiles: start.weeklyMiles,
    ...(start.optionalDays && { optionalDays: start.optionalDays }),
    conflicts: optionalConflicts(start.reviewedWeekStart, start.optionalDays, start.elapsedMinutesPerMile),
    reviewedEvidence: JSON.stringify(start) };
}

// Explicitly synthetic worked history. A start never reads or writes real activities.
// This v1 example has five required completions and a two-mile optional Monday.
const exampleMiles = {
  monday: 2, tuesday: 4, wednesday: 3, thursday: 4, saturday: 4, sunday: 9,
} as const satisfies Partial<Record<Weekday, number>>;

function exampleReports(): FiveDayOpeningReports {
  return Object.fromEntries(Object.entries(exampleMiles)
    .map(([day, actualMiles]) => [day, { outcome: "completed", actualMiles }]));
}

function hasFields(value: unknown, fields: readonly string[]): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    && Object.keys(value).length === fields.length && fields.every(field => Object.prototype.hasOwnProperty.call(value, field));
}

function isAcceptance(value: unknown): value is AcceptWednesday {
  return hasFields(value, ["kind", "reviewedWeekStart", "feel", "wouldRepeat", "wednesdayAvailable", "wednesdayLimitMinutes"])
    && value.kind === "acceptWednesday" && isDateOnly(value.reviewedWeekStart)
    && (value.feel === "manageable" || value.feel === "hard" || value.feel === null)
    && (typeof value.wouldRepeat === "boolean" || value.wouldRepeat === null)
    && typeof value.wednesdayAvailable === "boolean"
    && (value.wednesdayLimitMinutes === null || (typeof value.wednesdayLimitMinutes === "number" &&
      Number.isFinite(value.wednesdayLimitMinutes) && value.wednesdayLimitMinutes >= 0));
}

function isTrainingStart(value: unknown): value is FiveDayTrainingStart {
  const extras = !!value && typeof value === "object" && "optionalDays" in value;
  return hasFields(value, ["kind", "reviewedWeekStart", "weeklyMiles", "elapsedMinutesPerMile", ...(extras ? ["optionalDays"] : [])])
    && (!extras || isOptionalDays(value.optionalDays)) && value.kind === "startTraining"
    && isDateOnly(value.reviewedWeekStart) && dayOfWeek(value.reviewedWeekStart) === 1
    && (value.weeklyMiles === 24 || value.weeklyMiles === 25 || value.weeklyMiles === 30)
    && (value.elapsedMinutesPerMile === null || (typeof value.elapsedMinutesPerMile === "number"
      && Number.isFinite(value.elapsedMinutesPerMile) && value.elapsedMinutesPerMile > 0));
}

export function isFiveDayAccountMutation(value: unknown): value is FiveDayAccountMutation {
  return (hasFields(value, ["kind"]) && value.kind === "start") || isAcceptance(value) || isTrainingStart(value);
}

// V1 saves a decision against this dated workout pattern, not a copy of the whole table.
// Reject replay if a future fixture or adaptation rule would change an already reviewed week.
const v1Targets = [
  ["monday", 0, 0], ["tuesday", 4, 4], ["wednesday", 3, 4], ["thursday", 4, 4],
  ["friday", 0, 0], ["saturday", 4, 4], ["sunday", 9, 9],
] as const;

function verifyV1Targets(week: FiveDayCheckPreview, openingStart: DateOnly, kind: "hold" | "mileage") {
  const start = addDays(openingStart, 7);
  if (week.version !== "five-day-training-check@1" || week.kind !== kind
    || week.startDate !== start || week.raceDate !== null || week.workout !== null
    || week.previousTotalMiles !== 24 || week.totalMiles !== (kind === "hold" ? 24 : 25)
    || week.days.length !== v1Targets.length || !v1Targets.every(([day, before, after], index) => {
      const row = week.days[index];
      const miles = kind === "hold" ? before : after;
      return row.day === day && row.date === addDays(start, index) && row.previousMiles === before
        && row.miles === miles && row.deltaMiles === miles - before && row.effort === (miles ? "easy" : null)
        && row.kind === (!miles ? "off" : day === "sunday" ? "long" : "easy");
    })) {
    throw new Error("The saved five-day practice schedule no longer matches its original version.");
  }
}

export function evaluateFiveDayAccountWednesday(plan: SavedFiveDayAccountWeek, feedback: FiveDayAccountFeedback) {
  const result = evaluateFiveDayTrainingCheck({
    opening: familiar,
    openingStartDate: plan.openingStartDate,
    raceDate: plan.raceDate,
    reports: plan.reports,
    feel: feedback.feel,
    wouldRepeat: feedback.wouldRepeat,
    wantsFaster: false,
    growDay: "wednesday",
    limits: {
      elapsedMinutesPerMile: 10,
      dayLimitsMinutes: feedback.wednesdayLimitMinutes === null ? {} : { wednesday: feedback.wednesdayLimitMinutes },
      unavailableDays: feedback.wednesdayAvailable ? [] : ["wednesday"],
    },
  });
  verifyV1Targets(result.hold, plan.openingStartDate, "hold");
  if (result.change) verifyV1Targets(result.change, plan.openingStartDate, "mileage");
  return result;
}

// Rebuild the exact v1 Wednesday from the saved opening. Clients cannot supply distances.
function checkedWednesday(plan: SavedFiveDayAccountWeek, mutation: AcceptWednesday) {
  const { change, reasons } = evaluateFiveDayAccountWednesday(plan, mutation);
  if (mutation.reviewedWeekStart !== addDays(plan.openingStartDate, 7)) {
    throw new Error("That preview belongs to another week. Reload the saved week before comparing it.");
  }
  if (!change || change.conflicts.length) {
    throw new Error((change?.conflicts.length ? change.conflicts : reasons).join(" "));
  }
  return change;
}

export function restoreFiveDayAccountWeek(plan: SavedFiveDayAccountWeek) {
  if (plan.version === "five-day-training-start@1") return fiveDayTrainingStartPreview(plan.accepted);
  if (plan.accepted) return checkedWednesday(plan, plan.accepted);
  return evaluateFiveDayAccountWednesday(plan, {
    feel: null, wouldRepeat: null, wednesdayAvailable: true, wednesdayLimitMinutes: null,
  }).hold;
}

export function decodeSavedFiveDayAccountWeek(value: unknown): SavedFiveDayAccountWeek {
  if (hasFields(value, ["version", "revision", "openingStartDate", "goalWeeklyMiles", "raceDate", "reports", "accepted"])
    && value.version === "five-day-training-start@1" && value.revision === 1 && value.raceDate === null
    && value.goalWeeklyMiles === 30 && hasFields(value.reports, []) && isTrainingStart(value.accepted)
    && value.openingStartDate === value.accepted.reviewedWeekStart
    && !optionalConflicts(value.accepted.reviewedWeekStart, value.accepted.optionalDays, value.accepted.elapsedMinutesPerMile).length) {
    return { version: value.version, revision: 1, openingStartDate: value.accepted.reviewedWeekStart,
      accepted: value.accepted, raceDate: null, goalWeeklyMiles: 30, reports: {} };
  }
  if (!hasFields(value, ["version", "revision", "openingStartDate", "goalWeeklyMiles", "raceDate", "reports", "accepted"])
    || value.version !== version || !isDateOnly(value.openingStartDate) || dayOfWeek(value.openingStartDate) !== 1
    || value.goalWeeklyMiles !== 30 || value.raceDate !== null
    || !(value.revision === 1 && value.accepted === null || value.revision === 2 && isAcceptance(value.accepted))) {
    throw new Error("The saved five-day practice week has an unsupported format or revision.");
  }
  if (!hasFields(value.reports, Object.keys(exampleMiles))) throw new Error("The opening practice log is incomplete.");
  for (const [day, miles] of Object.entries(exampleMiles)) {
    const report = value.reports[day];
    if (!hasFields(report, ["outcome", "actualMiles"]) || report.outcome !== "completed" ||
        report.actualMiles !== miles) {
      throw new Error("The opening practice log no longer matches the saved example.");
    }
  }
  const plan: SavedFiveDayAccountWeek = {
    version, revision: value.revision, openingStartDate: value.openingStartDate,
    goalWeeklyMiles: 30, raceDate: null, reports: exampleReports(), accepted: value.accepted && { ...value.accepted },
  };
  restoreFiveDayAccountWeek(plan);
  return plan;
}

function dayOfWeek(date: DateOnly) {
  return new Date(date + "T00:00:00Z").getUTCDay();
}

export function nextFiveDayAccountWeek(current: SavedFiveDayAccountWeek | null, mutation: FiveDayAccountMutation, today: DateOnly): SavedFiveDayAccountWeek {
  if (!isFiveDayAccountMutation(mutation)) throw new Error("Invalid five-day practice choice.");
  if (mutation.kind === "startTraining") {
    if (current) throw new Error("You have already accepted a five-day week. Reopen it to continue.");
    if (mutation.reviewedWeekStart !== firstFiveDayWeekStart(today)) throw new Error("The starting week changed. Review the new dates before accepting.");
    const conflicts = optionalConflicts(mutation.reviewedWeekStart, mutation.optionalDays, mutation.elapsedMinutesPerMile, today);
    if (conflicts.length) throw new Error(conflicts.join(" "));
    return { version: "five-day-training-start@1", revision: 1, openingStartDate: mutation.reviewedWeekStart,
      goalWeeklyMiles: 30, raceDate: null, reports: {}, accepted: mutation };
  }
  if (mutation.kind === "start") {
    if (current) throw new Error("Your saved five-day example already exists. Reopen it to continue.");
    // All five outings under review must already be loggable in Track, including Sunday's long run.
    const daysSinceMonday = (dayOfWeek(today) + 6) % 7;
    const reviewedWeekStart = addDays(today, -daysSinceMonday - 7);
    const openingStartDate = addDays(reviewedWeekStart, -7);
    return { version, revision: 1, openingStartDate, goalWeeklyMiles: 30, raceDate: null, reports: exampleReports(), accepted: null };
  }
  if (!current || current.version !== version || current.revision !== 1 || current.accepted !== null) {
    throw new Error("Start the five-day example first. It allows one approved change.");
  }
  checkedWednesday(current, mutation);
  return { ...current, revision: 2, accepted: { ...mutation } };
}
