import { isDateOnly } from "./dates.js";
import type { FiveDayMarathonCalendar, FiveDayMarathonOuting } from "./fiveDayMarathonCalendar.js";
import type { FiveDayScenario } from "./fiveDayOpening.js";
import type { Weekday } from "./types.js";

export interface FiveDayMarathonEvidence {
  readonly repeatableWeeklyMiles: number | null;
  readonly repeatableEasyMiles: number | null;
  readonly repeatableLongRunMiles: number | null;
  readonly regularWeeklyLongRun: boolean | null;
  readonly spacingConfirmed: boolean | null;
  readonly longRunDay: Weekday | null;
  readonly availableTrainingDays: readonly Weekday[] | null;
  readonly unavailableDates: readonly string[];
  readonly earliestStartDate: string | null;
  readonly raceDayAvailable: boolean | null;
  readonly elapsedMinutesPerMile: number | null;
  readonly dayLimitsMinutes: Readonly<Partial<Record<Weekday, number>>>;
}

export interface FiveDayMarathonFinding {
  readonly kind: "conflict" | "unknown";
  readonly code: "weekly-distance" | "ordinary-run" | "long-run" | "weekly-rhythm" | "spacing"
    | "long-run-day" | "calendar-start" | "availability" | "time-limit" | "race-day";
  readonly message: string;
  readonly weekNumber?: number;
  readonly date?: string;
  readonly day?: Weekday;
  readonly plannedMiles?: number;
  readonly estimatedMinutes?: number;
  readonly limitMinutes?: number;
}

// Evidence supplied by the two fictional runners. A practice choice or a single
// high-mileage week does not change these reports of what feels repeatable.
export function fiveDayMarathonEvidence(scenario: FiveDayScenario): FiveDayMarathonEvidence {
  return {
    repeatableWeeklyMiles: 30, repeatableEasyMiles: 6,
    repeatableLongRunMiles: scenario === "four-day" ? 12 : 9,
    regularWeeklyLongRun: true, spacingConfirmed: true, longRunDay: "sunday",
    availableTrainingDays: ["tuesday", "wednesday", "thursday", "saturday", "sunday"],
    unavailableDates: [], earliestStartDate: "2027-01-04", raceDayAvailable: true,
    elapsedMinutesPerMile: 10, dayLimitsMinutes: {},
  };
}

const name = (day: Weekday) => day[0].toUpperCase() + day.slice(1);
const dated = (outing: FiveDayMarathonOuting) => ({
  weekNumber: outing.week, date: outing.date, day: outing.day, plannedMiles: outing.miles,
});

function checkOpening(calendar: FiveDayMarathonCalendar, evidence: FiveDayMarathonEvidence) {
  const findings: FiveDayMarathonFinding[] = [];
  const opening = calendar.weeks[0];
  function distance(
    code: "weekly-distance" | "ordinary-run" | "long-run",
    familiar: number | null, target: number, label: string, outing?: FiveDayMarathonOuting,
  ) {
    const details = outing ? dated(outing) : { weekNumber: opening.week, plannedMiles: target };
    if (familiar === null || !Number.isFinite(familiar) || familiar < 0) {
      if (code === "ordinary-run") {
        if (findings.some(finding => finding.code === code)) return;
        findings.push({ kind: "unknown", code, weekNumber: opening.week, message: "Confirm a repeatable distance for your ordinary easy runs so the opening outings can be checked." });
        return;
      }
      findings.push({ ...details, code, kind: "unknown", message: `Confirm the miles you can comfortably repeat for ${label}. The opening asks for ${target} miles.` });
    } else if (target > familiar) {
      const gap = Number((target - familiar).toFixed(2));
      findings.push({ ...details, code, kind: "conflict", message: `The opening asks for ${target} miles for ${label}. You report ${familiar} repeatable miles. That leaves a gap of ${gap} ${gap === 1 ? "mile" : "miles"}.` });
    }
  }
  distance("weekly-distance", evidence.repeatableWeeklyMiles, opening.trainingMiles, "a full week");
  for (const run of opening.workouts) {
    if (run.kind === "long") distance("long-run", evidence.repeatableLongRunMiles, run.miles, `the ${name(run.day)} long run`, run);
    if (run.kind === "easy") distance("ordinary-run", evidence.repeatableEasyMiles, run.miles, `the ${name(run.day)} easy run`, run);
  }

  if (evidence.regularWeeklyLongRun !== true) findings.push({
    code: "weekly-rhythm", kind: evidence.regularWeeklyLongRun === null ? "unknown" : "conflict",
    message: evidence.regularWeeklyLongRun === null ? "Confirm whether you regularly do a weekly long run." : "This calendar starts with a long run every week. You can keep building that rhythm in your familiar week.",
  });
  if (evidence.spacingConfirmed !== true) findings.push({
    code: "spacing", kind: evidence.spacingConfirmed === null ? "unknown" : "conflict",
    message: evidence.spacingConfirmed === null ? "Confirm that these five days, including consecutive outings, fit your recovery and routine." : "The spacing of these five runs does not fit the routine you confirmed.",
  });
  if (evidence.longRunDay !== calendar.longRunDay) findings.push({
    code: "long-run-day", kind: evidence.longRunDay === null ? "unknown" : "conflict",
    message: evidence.longRunDay === null ? "Choose your usual long-run day." : `This calendar keeps the long run on ${name(calendar.longRunDay)}. Your chosen day is ${name(evidence.longRunDay)}.`,
  });
  return findings;
}

export function evaluateFiveDayMarathonFit(calendar: FiveDayMarathonCalendar, evidence: FiveDayMarathonEvidence) {
  const findings = checkOpening(calendar, evidence);
  const firstOutingDate = calendar.weeks[0].workouts[0].date;
  if (!isDateOnly(evidence.earliestStartDate)) {
    findings.push({ code: "calendar-start", kind: "unknown", message: "Confirm the earliest date you can start this 20-week calendar." });
  } else if (firstOutingDate < evidence.earliestStartDate) {
    findings.push({ code: "calendar-start", kind: "conflict", message: `Race day is ${calendar.raceDate}. The first required outing is on ${firstOutingDate}, before your earliest start on ${evidence.earliestStartDate}.` });
  }
  if (evidence.availableTrainingDays === null) {
    findings.push({ code: "availability", kind: "unknown", message: "Confirm the weekdays available for training throughout the calendar." });
  }
  const missingLimitEvidence = new Set<Weekday>();
  for (const week of calendar.weeks) {
    for (const run of week.workouts) {
      const unavailableDate = evidence.unavailableDates.includes(run.date);
      if (run.kind === "race") {
        if (unavailableDate || evidence.raceDayAvailable !== true) {
          const unknown = !unavailableDate && evidence.raceDayAvailable === null;
          findings.push({ ...dated(run), code: "race-day", kind: unknown ? "unknown" : "conflict",
            message: unknown ? `Confirm availability for the marathon on ${run.date} separately from training.` : `You are unavailable for the marathon on ${run.date}.` });
        }
        continue;
      }
      if (unavailableDate || (evidence.availableTrainingDays !== null && !evidence.availableTrainingDays.includes(run.day))) {
        findings.push({ ...dated(run), code: "availability", kind: "conflict",
          message: `Week ${week.week} includes ${run.miles} miles on ${name(run.day)}, ${run.date}, a day you marked unavailable.` });
      }
      const limit = evidence.dayLimitsMinutes[run.day];
      if (limit === undefined) continue;
      const pace = evidence.elapsedMinutesPerMile;
      const invalidLimit = !Number.isFinite(limit) || limit < 0;
      if (limit === 0) {
        findings.push({ ...dated(run), code: "time-limit", kind: "conflict", limitMinutes: limit,
          message: `Week ${week.week} calls for ${run.miles} miles on ${name(run.day)}, ${run.date}. Your limit is zero minutes.` });
      } else if (invalidLimit || pace === null || !Number.isFinite(pace) || pace <= 0) {
        if (!missingLimitEvidence.has(run.day)) {
          findings.push({ code: "time-limit", kind: "unknown", day: run.day,
            message: invalidLimit ? `Enter a valid training time limit for ${name(run.day)}.` : `A recent elapsed pace, including stops, is needed to check the ${limit}-minute ${name(run.day)} limit across the calendar.` });
          missingLimitEvidence.add(run.day);
        }
      } else if (run.miles * pace > limit) {
        const estimatedMinutes = run.miles * pace;
        findings.push({ ...dated(run), code: "time-limit", kind: "conflict", estimatedMinutes, limitMinutes: limit,
          message: `Week ${week.week} calls for ${run.miles} miles on ${name(run.day)}, ${run.date}. That takes about ${Math.ceil(estimatedMinutes)} minutes at your elapsed pace. Your limit is ${limit} minutes.` });
      }
    }
  }
  return { fits: findings.length === 0, findings };
}
