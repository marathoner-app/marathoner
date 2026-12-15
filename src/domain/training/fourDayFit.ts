import { isDateOnly } from "./dates.js";
import type { FourDayCalendar, FourRuns } from "./fourDayCalendar.js";

export interface FourDayFitInput {
  readonly usualMiles: FourRuns;
  readonly repeatableWeeklyMiles: number;
  readonly repeatableLongRunMiles: number;
  readonly repeatableEasyRunMiles: number;
  readonly weeklyRhythmConfirmed: boolean;
  readonly spacingConfirmed: boolean;
  readonly earliestStartDate: string;
  readonly elapsedSecondsPerMile?: number;
  readonly dayLimitsMinutes: readonly [number | null, number | null, number | null, number | null];
}

export interface FourDayConflict {
  readonly reason: string;
  readonly week?: number;
  readonly date?: string;
  readonly miles?: number;
  readonly estimatedMinutes?: number;
  readonly limitMinutes?: number;
}

export interface FourDayOption {
  readonly calendar: FourDayCalendar;
  readonly conflicts: readonly FourDayConflict[];
  readonly comparison: {
    readonly weeklyDelta: number;
    readonly longRunDelta: number;
    readonly dayDeltas: FourRuns;
  };
  readonly priority?: "weeklyMiles" | "longRun";
}

export interface FourDayFitResult {
  readonly recommended: readonly FourDayOption[];
  readonly alternatives: readonly FourDayOption[];
  readonly unavailable: readonly FourDayOption[];
  readonly inputIssues: readonly string[];
}

function validateInput(input: FourDayFitInput): string[] {
  const issues: string[] = [];
  const miles = [
    ...input.usualMiles,
    input.repeatableWeeklyMiles,
    input.repeatableLongRunMiles,
    input.repeatableEasyRunMiles,
  ];
  if (miles.some((value) => !Number.isFinite(value) || value < 0)) {
    issues.push("Enter a distance of zero or more miles for each training distance.");
  }
  if (!isDateOnly(input.earliestStartDate)) issues.push("Enter a valid date to start training.");
  if (
    input.elapsedSecondsPerMile !== undefined &&
    (!Number.isFinite(input.elapsedSecondsPerMile) || input.elapsedSecondsPerMile <= 0)
  ) {
    issues.push("Enter a positive elapsed pace or leave it blank.");
  }
  if (
    input.dayLimitsMinutes.some((value) => value !== null && (!Number.isFinite(value) || value < 0))
  ) {
    issues.push("Enter each daily limit in minutes or leave it blank.");
  }
  return issues;
}

function compareOpening(calendar: FourDayCalendar, input: FourDayFitInput): FourDayOption {
  const opening = calendar.weeks[0];
  const [tuesday, thursday, saturday, sunday] = opening.miles;
  const weeklyMiles = tuesday + thursday + saturday + sunday;
  const dayDeltas: FourRuns = [
    tuesday - input.usualMiles[0],
    thursday - input.usualMiles[1],
    saturday - input.usualMiles[2],
    sunday - input.usualMiles[3],
  ];
  const conflicts: FourDayConflict[] = [];
  if (!input.weeklyRhythmConfirmed) {
    conflicts.push({
      reason: "Confirm that a weekly long run is part of your recent, repeatable four-day routine.",
    });
  }
  if (!input.spacingConfirmed) {
    conflicts.push({
      reason:
        "This calendar requires Tuesday, Thursday, Saturday and Sunday, including a run the day before your long run.",
    });
  }
  if (weeklyMiles > input.repeatableWeeklyMiles) {
    conflicts.push({
      reason: `The ${weeklyMiles}-mile opening week exceeds the ${input.repeatableWeeklyMiles} miles you can comfortably repeat.`,
      week: 1,
    });
  }
  if (sunday > input.repeatableLongRunMiles) {
    conflicts.push({
      reason: `The opening long run exceeds your repeatable ${input.repeatableLongRunMiles}-mile long run.`,
      week: 1,
      date: opening.dates[3],
      miles: sunday,
    });
  }
  for (const [index, miles] of [tuesday, thursday, saturday].entries()) {
    if (miles > input.repeatableEasyRunMiles) {
      conflicts.push({
        reason: `This opening workout exceeds your repeatable ${input.repeatableEasyRunMiles}-mile ordinary run.`,
        week: 1,
        date: opening.dates[index],
        miles,
      });
    }
  }
  // The authored block begins on Monday, one day before its first required run.
  const firstMonday = new Date(`${opening.dates[0]}T00:00:00Z`);
  firstMonday.setUTCDate(firstMonday.getUTCDate() - 1);
  const startDate = firstMonday.toISOString().slice(0, 10);
  if (input.earliestStartDate > startDate) {
    conflicts.push({
      reason: "The full 20-week block starts before your first available training date.",
      date: startDate,
    });
  }
  conflicts.push(...timeConflicts(calendar, input));
  return {
    calendar,
    conflicts,
    comparison: {
      dayDeltas,
      weeklyDelta: weeklyMiles - input.usualMiles.reduce((sum, miles) => sum + miles, 0),
      longRunDelta: dayDeltas[3],
    },
  };
}

function timeConflicts(calendar: FourDayCalendar, input: FourDayFitInput): FourDayConflict[] {
  const conflicts: FourDayConflict[] = [];
  if (input.dayLimitsMinutes.every((limit) => limit === null)) return conflicts;
  if (input.elapsedSecondsPerMile === undefined) {
    return [
      {
        reason:
          "Add an elapsed pace from a comparable run, including stops, to check your daily time limits.",
      },
    ];
  }
  for (const week of calendar.weeks) {
    for (const [index, miles] of week.miles.entries()) {
      if (week.race && index === 3) continue;
      const limitMinutes = input.dayLimitsMinutes[index];
      if (limitMinutes === null) continue;
      const estimatedMinutes = (miles * input.elapsedSecondsPerMile) / 60;
      if (estimatedMinutes > limitMinutes) {
        conflicts.push({
          reason: "This workout exceeds your time limit.",
          week: week.number,
          date: week.dates[index],
          miles,
          estimatedMinutes,
          limitMinutes,
        });
      }
    }
  }
  return conflicts;
}

function ordinaryRunDifference(option: FourDayOption): number {
  const [tuesday, thursday, saturday] = option.comparison.dayDeltas;
  return Math.abs(tuesday) + Math.abs(thursday) + Math.abs(saturday);
}

// A tradeoff between the familiar total and the long run belongs to the runner.
// Where both differences are equal, use the distances of the other three runs.
function closerOpening(first: FourDayOption, second: FourDayOption): boolean {
  const total = Math.abs(first.comparison.weeklyDelta);
  const long = Math.abs(first.comparison.longRunDelta);
  const otherTotal = Math.abs(second.comparison.weeklyDelta);
  const otherLong = Math.abs(second.comparison.longRunDelta);
  if (total > otherTotal || long > otherLong) return false;
  return (
    total < otherTotal ||
    long < otherLong ||
    ordinaryRunDifference(first) < ordinaryRunDifference(second)
  );
}

export function evaluateFourDayPlans(
  calendars: readonly FourDayCalendar[],
  input: FourDayFitInput,
  unavailable: readonly string[] = [],
): FourDayFitResult {
  const inputIssues = validateInput(input);
  if (inputIssues.length)
    return { inputIssues, recommended: [], alternatives: [], unavailable: [] };
  const options = calendars.map((calendar) => {
    const option = compareOpening(calendar, input);
    if (!unavailable.length) return option;
    const conflicts = [...option.conflicts];
    for (const week of calendar.weeks) {
      week.dates.forEach((date, index) => {
        if (unavailable.includes(date)) conflicts.push({
          week: week.number, date, miles: week.miles[index],
          reason: week.race && index === 3 ? "Race day is unavailable." : "You marked this day unavailable.",
        });
      });
    }
    return { ...option, conflicts };
  });
  const compatible = options.filter((option) => option.conflicts.length === 0);
  const closest = compatible.filter(
    (option) => !compatible.some((other) => closerOpening(other, option)),
  );
  const recommended = closest.map((option) => {
    const total = Math.abs(option.comparison.weeklyDelta);
    const long = Math.abs(option.comparison.longRunDelta);
    const bestTotal = closest.every((other) => total <= Math.abs(other.comparison.weeklyDelta));
    const bestLong = closest.every((other) => long <= Math.abs(other.comparison.longRunDelta));
    if (bestTotal && !bestLong) return { ...option, priority: "weeklyMiles" as const };
    if (bestLong && !bestTotal) return { ...option, priority: "longRun" as const };
    return option;
  });
  return {
    inputIssues,
    recommended,
    alternatives: compatible.filter((option) => !closest.includes(option)),
    unavailable: options.filter((option) => option.conflicts.length > 0),
  };
}
