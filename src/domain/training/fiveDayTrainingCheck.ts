import type { DateOnly } from "./dates.js";
import { evaluateFiveDayWeek, type FiveDayOpeningDay, type FiveDayOpeningLimits, type FiveDayOpeningOption } from "./fiveDayOpening.js";
import { summarizeFiveDayOpeningCredit, type FiveDayOpeningReports } from "./fiveDayOpeningCredit.js";
import { addDays, scheduleWeekdays, weekdays } from "./rehearsalWeekCalendar.js";
import type { Weekday } from "./types.js";

// Original, unreviewed practice workout. Everything fits inside the familiar distance.
export const fiveDayEffortDraft = {
  version: "five-day-controlled-stretches@1",
  repetitions: 4,
  seconds: 20,
  recoverySeconds: 90,
  cue: "Pick up the pace to a controlled effort you could repeat. Keep it relaxed.",
  instructions: "Start easy. Between stretches, jog easily for at least 90 seconds and longer if you need it. Finish easy. You can leave out a stretch and still finish at your usual distance.",
} as const;

export interface FiveDayCheckInput {
  readonly opening: FiveDayOpeningOption;
  readonly openingStartDate: DateOnly;
  readonly raceDate: DateOnly | null;
  readonly reports: FiveDayOpeningReports;
  readonly feel: "manageable" | "hard" | null;
  readonly wouldRepeat: boolean | null;
  readonly wantsFaster: boolean;
  readonly growDay: Weekday | null;
  readonly limits?: FiveDayOpeningLimits;
}

export interface FiveDayCheckPreview {
  readonly optionalDays?: import("./fiveDayOptional.js").OptionalDays;
  readonly version: "five-day-training-check@1";
  readonly kind: "hold" | "effort" | "mileage";
  readonly startDate: DateOnly;
  readonly raceDate: DateOnly | null;
  readonly days: readonly {
    readonly day: Weekday;
    readonly date: DateOnly;
    readonly kind: FiveDayOpeningDay["kind"];
    readonly previousMiles: number;
    readonly miles: number;
    readonly deltaMiles: number;
    readonly effort: "easy" | "stretches" | null;
  }[];
  readonly workout: typeof fiveDayEffortDraft | null;
  readonly previousTotalMiles: number;
  readonly totalMiles: number;
  readonly conflicts: readonly string[];
  /** Binds an in-memory preview to the practice log and preferences it was based on. */
  readonly reviewedEvidence: string;
}

// Weekday order is fixed so equivalent ledgers compare equally after an edit.
function evidenceForCheck(input: FiveDayCheckInput) {
  const { limits } = input;
  return JSON.stringify({
    opening: input.opening.id, feel: input.feel, wouldRepeat: input.wouldRepeat,
    wantsFaster: input.wantsFaster, growDay: input.growDay,
    elapsedMinutesPerMile: limits?.elapsedMinutesPerMile === undefined ? 10 : limits.elapsedMinutesPerMile,
    spacingConfirmed: limits?.spacingConfirmed,
    repeatableWeeklyMiles: limits?.repeatableWeeklyMiles,
    repeatableEasyMiles: limits?.repeatableEasyMiles,
    repeatableLongRunMiles: limits?.repeatableLongRunMiles,
    days: weekdays.map(day => ({
      day, report: input.reports[day], unavailable: limits?.unavailableDays?.includes(day) ?? false,
      limitMinutes: limits?.dayLimitsMinutes?.[day],
    })),
  });
}

function preview(input: FiveDayCheckInput, kind: FiveDayCheckPreview["kind"]): FiveDayCheckPreview {
  const { opening, limits } = input;
  const scenario = opening.id === "split" ? "four-day" : "seven-day";
  const targets = opening.days.map(({ day, miles }) => ({
    day, miles: kind === "mileage" && day === input.growDay ? miles + 1 : miles,
  }));
  const checked = evaluateFiveDayWeek(scenario, targets, limits);
  const startDate = addDays(input.openingStartDate, 7);
  const days = scheduleWeekdays(startDate, weekdays).map(({ day, date }) => {
    const run = checked.days.find(row => row.day === day)!;
    const previousMiles = opening.days.find(row => row.day === day)!.miles;
    const effort = kind === "effort" && day === "tuesday" ? "stretches" as const : run.effort;
    return { day, date, kind: run.kind, previousMiles, miles: run.miles, deltaMiles: run.miles - previousMiles, effort };
  });
  return {
    version: "five-day-training-check@1", kind, startDate, raceDate: input.raceDate, days,
    workout: kind === "effort" ? fiveDayEffortDraft : null,
    previousTotalMiles: opening.totalMiles, totalMiles: checked.totalMiles, conflicts: checked.conflicts,
    reviewedEvidence: evidenceForCheck(input),
  };
}

export function evaluateFiveDayTrainingCheck(input: FiveDayCheckInput) {
  const { opening, feel, wouldRepeat } = input;
  const credit = summarizeFiveDayOpeningCredit(opening.days.filter(run => run.miles > 0).map(run => run.day), input.reports);
  const hold = preview(input, "hold");
  const reasons: string[] = [];
  if (credit.requiredCompleted < credit.requiredTotal) {
    reasons.push(`You completed ${credit.requiredCompleted} of five required runs. Extra mileage counts toward your total. Each required outing needs its own completion before exploring a change.`);
  }
  if (feel === null) reasons.push("Tell Training Check how the five-day rhythm felt.");
  if (feel === "hard") reasons.push("Five days felt unusually hard. You can hold the familiar week and check in again.");
  if (wouldRepeat === null) reasons.push("Say whether you would repeat this five-day rhythm.");
  if (wouldRepeat === false) reasons.push("You would not repeat this rhythm yet. Leave any increase for a later check-in.");

  let change: FiveDayCheckPreview | null = null;
  if (reasons.length === 0) {
    if (opening.id === "split" && input.wantsFaster) change = preview(input, "effort");
    else if (opening.id === "split") reasons.push("You can keep all five days easy. Comparing faster stretches is optional, even with a time goal.");
    else if (opening.id === "retain" && opening.days.some(run => run.kind === "easy" && run.day === input.growDay)) {
      change = preview(input, "mileage");
    } else if (opening.id === "retain") reasons.push("Choose one ordinary run that has room for another mile, or keep your familiar week.");
    else reasons.push("This practice check covers a change from the familiar 24-mile opening. You can hold the 30-mile week you chose.");
  }
  return { credit, hold, change, reasons };
}

// Only the exact preview the runner approved can become their practice week.
// Canceling discards the preview. A completed check cannot be applied twice.
export function acceptFiveDayCheck(input: FiveDayCheckInput, reviewed: FiveDayCheckPreview, previouslyAccepted: FiveDayCheckPreview | null) {
  if (previouslyAccepted) return null;
  const { hold, change } = evaluateFiveDayTrainingCheck(input);
  const fresh = reviewed.kind === "hold" ? hold : change;
  if (!fresh || fresh.conflicts.length || JSON.stringify(reviewed) !== JSON.stringify(fresh)) return null;
  return fresh;
}
