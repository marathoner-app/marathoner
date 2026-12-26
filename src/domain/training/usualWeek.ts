import { isDateOnly, type DateOnly } from "./dates.js";
import { addDays, isWeekday, scheduleWeekdays } from "./rehearsalWeekCalendar.js";
import type { Weekday } from "./types.js";
import { createDistanceMeters, METERS_PER_MILE, type DistanceUnit } from "./units.js";

export type UsualRun = { day: Weekday; meters: number };
export type UsualWeek = { revision: number; start: DateOnly; runs: UsualRun[] };
export type RoutineReview = {
  previous: UsualWeek | null;
  start: DateOnly;
  available: Weekday[];
  count: number;
  weekly: number;
  longest: number;
  unit: DistanceUnit;
  hold: string | null;
  digest: string;
};
export type RoutineChoice = {
  start: DateOnly;
  runs: UsualRun[];
  confirmed: true;
  comfortable: boolean;
  digest: string;
};

function validRuns(value: unknown): value is UsualRun[] {
  return Array.isArray(value) && value.length >= 1 && value.length <= 7 &&
    Array.from(value).every(run => run && typeof run === "object" && Object.keys(run).length === 2 &&
      isWeekday(run.day) && Number.isSafeInteger(run.meters) && run.meters > 0) &&
    new Set(value.map(run => run.day)).size === value.length;
}

export function decodeUsualWeek(value: unknown): UsualWeek {
  const week = value as Partial<UsualWeek> | null;
  if (!week || !isDateOnly(week.start) || !validRuns(week.runs) || !Number.isSafeInteger(week.revision) ||
      !week.revision || week.revision < 1) throw new Error("Check your saved routine.");
  return { revision: week.revision, start: week.start, runs: week.runs };
}

export function isRoutineChoice(input: unknown): input is RoutineChoice {
  const value = input as Partial<RoutineChoice> | null;
  return !!value && Object.keys(value).length === 5 && isDateOnly(value.start) && validRuns(value.runs) &&
    value.confirmed === true && typeof value.comfortable === "boolean" &&
    typeof value.digest === "string" && /^[a-f0-9]{64}$/.test(value.digest);
}

export function routineOutings(week: Pick<UsualWeek, "start" | "runs">) {
  const distances = new Map(week.runs.map(run => [run.day, run.meters]));
  return scheduleWeekdays(week.start, Array.from(distances.keys())).map(({ day, date }) => ({
    date, kind: "run" as const, meters: createDistanceMeters(distances.get(day)!),
  }));
}

export function routineScale(unit: DistanceUnit) {
  return unit === "mile" ? METERS_PER_MILE : 1000;
}

// Keep week boundaries anchored to the original calendar after a missed check-in.
// Move past elapsed weekdays only when an outing would otherwise be backdated.
export function routineStart(today: DateOnly, previous: UsualWeek | null) {
  if (!previous) return today;
  const elapsed = Math.floor((Date.parse(today) - Date.parse(previous.start)) / 604800000);
  const start = addDays(previous.start, 7 * Math.max(1, elapsed));
  return routineOutings({ ...previous, start })[0].date < today ? addDays(start, 7) : start;
}

export function routineProblem(review: RoutineReview, runs: UsualRun[]): string | null {
  if (review.hold) return review.hold;
  if (runs.length !== review.count) return "Choose your usual " + review.count + (review.count === 1 ? " day." : " days.");
  if (!validRuns(runs) || runs.some(run => !review.available.includes(run.day))) {
    return "Enter a distance for each of your running days.";
  }
  if (runs.some(run => run.meters > review.longest)) return "Keep each run within your longest recent distance.";
  // Individual outings and profile totals are rounded to whole meters independently.
  if (runs.reduce((sum, run) => sum + run.meters, 0) > review.weekly + Math.floor(runs.length / 2)) {
    return "Keep the total within your usual weekly distance.";
  }
  if (review.previous && runs.some(run => !review.previous?.runs.some(
    saved => saved.day === run.day && saved.meters === run.meters,
  ))) return "Review the original days and distances before repeating this week.";
  return null;
}
