import { formatTrainingMinutes } from "./trainingMinutes.js";
import { isDateOnly, type DateOnly } from "./dates.js";
import { addDays, isWeekday, scheduleWeekdays, weekdays } from "./rehearsalWeekCalendar.js";
import type { Weekday } from "./types.js";

export const THREE_DAY_CALENDAR_VERSION = "three-day-marathon@1" as const;

export interface ThreeDayCalendarInput {
  readonly earliestStartDate: string;
  readonly raceDate: string | null;
  readonly fixedDay: Weekday;
  readonly growingDay: Weekday;
  readonly longDay: Weekday;
  readonly familiarLongMinutes: number;
  readonly dayLimitsMinutes: Partial<Record<Weekday, number>>;
  readonly cutoffMinutes: number | null;
  /** Exchange only the two ordinary outings in these selected weeks. */
  readonly ordinarySwapWeeks?: readonly number[];
}

export interface ThreeDayCalendarWorkout {
  readonly week: number;
  readonly date: DateOnly;
  readonly day: Weekday;
  readonly role: "fixed" | "growing" | "long" | "race";
  readonly minutes: number | null;
  readonly measured: boolean;
  readonly originalDate?: DateOnly;
  readonly skipped?: boolean;
}

export interface ThreeDayCalendarWeek {
  readonly phase: "building" | "lighter" | "taper" | "race";
  readonly week: number;
  readonly startDate: DateOnly;
  /** Time for the required training outings. Race duration is unknown. */
  readonly totalMinutes: number;
  readonly workouts: readonly ThreeDayCalendarWorkout[];
}

export interface ThreeDayCalendarConflict {
  readonly kind: "input" | "start" | "spacing" | "limit";
  readonly message: string;
  readonly week: number | null;
  readonly day: Weekday | null;
}

export interface ThreeDayCalendarResult {
  readonly status: "fits" | "undated" | "conflict" | "invalid";
  readonly startDate: DateOnly | null;
  readonly weeks: readonly ThreeDayCalendarWeek[];
  readonly conflicts: readonly ThreeDayCalendarConflict[];
  readonly busiestWeek: ThreeDayCalendarWeek | null;
  readonly longestWeekday: ThreeDayCalendarWorkout | null;
  readonly longestGrowingDay: ThreeDayCalendarWorkout | null;
  readonly peakLongRun: ThreeDayCalendarWorkout | null;
}

// Original, provisional rehearsal prescription. Each row specifies minutes for
// the growing easy day and longer day. "familiar" uses the runner's comfortable
// shorter outing from base building. The event has no prescribed finish time.
const schedule: readonly (readonly [number, number | "familiar" | "race"])[] = [
  [30, 60], [30, "familiar"], [35, 75], [30, "familiar"],
  [40, 95], [35, "familiar"], [45, 115], [35, "familiar"],
  [45, 135], [40, "familiar"], [50, 155], [40, "familiar"],
  [50, 175], [45, "familiar"], [55, 195], [40, "familiar"],
  [55, 210], [40, "familiar"], [30, "familiar"], [20, "race"],
];

export function isFamiliarLongMinutes(value: unknown): value is number {
  if (typeof value !== "number" || value < 1 || value >= 60) return false;
  const seconds = value * 60;
  // A whole-second base dose can accumulate floating-point noise as easy minutes are added.
  return Math.abs(seconds - Math.round(seconds)) <= Number.EPSILON * seconds * 4 && Math.round(seconds) < 3600;
}

const measuredWeeks = new Set([5, 9, 13, 17]);
const oneDayMs = 86_400_000;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null &&
    (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);
}

function isMinutes(value: unknown, min: number, max: number): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= min && value <= max;
}

export function isThreeDayCalendarInput(value: unknown): value is ThreeDayCalendarInput {
  const keys = ["earliestStartDate", "raceDate", "fixedDay", "growingDay", "longDay",
    "familiarLongMinutes", "dayLimitsMinutes", "cutoffMinutes"];
  if (!isRecord(value)) return false;
  if (Object.prototype.hasOwnProperty.call(value, "ordinarySwapWeeks")) {
    keys.push("ordinarySwapWeeks");
    const swaps = value.ordinarySwapWeeks;
    if (!Array.isArray(swaps) || swaps.length > schedule.length ||
        !Array.from(swaps).every((week) => Number.isInteger(week) && week >= 1 && week <= schedule.length) ||
        new Set(swaps).size !== swaps.length) return false;
  }
  if (Object.keys(value).length !== keys.length ||
      !keys.every((key) => Object.prototype.hasOwnProperty.call(value, key)) ||
      !isDateOnly(value.earliestStartDate) ||
      (value.raceDate !== null && !isDateOnly(value.raceDate)) ||
      !isWeekday(value.fixedDay) || !isWeekday(value.growingDay) || !isWeekday(value.longDay) ||
      new Set([value.fixedDay, value.growingDay, value.longDay]).size !== 3 ||
      !isFamiliarLongMinutes(value.familiarLongMinutes) ||
      (value.cutoffMinutes !== null && !isMinutes(value.cutoffMinutes, 1, 1440)) ||
      !isRecord(value.dayLimitsMinutes)) return false;
  return Object.entries(value.dayLimitsMinutes).every(([day, limit]) =>
    isWeekday(day) && isMinutes(limit, 0, 1440));
}

function invalid(message: string): ThreeDayCalendarResult {
  return { status: "invalid", startDate: null, weeks: [], busiestWeek: null,
    longestWeekday: null, longestGrowingDay: null, peakLongRun: null,
    conflicts: [{ kind: "input", week: null, day: null, message }] };
}

// For an undated comparison, make the first sample week end on the runner's
// usual long day. Dated weeks count back from the actual event weekday.
function calendarStart(input: ThreeDayCalendarInput): DateOnly | null {
  const anchor = input.raceDate ?? input.earliestStartDate;
  const date = new Date(anchor + "T00:00:00Z");
  const offset = input.raceDate === null
    ? (weekdays.indexOf(input.longDay) + 1 - date.getUTCDay() + 7) % 7
    : 1 - schedule.length * 7;
  date.setUTCDate(date.getUTCDate() + offset);
  const start = date.toISOString().split("T")[0];
  date.setUTCDate(date.getUTCDate() + schedule.length * 7 - 1);
  return isDateOnly(start) && isDateOnly(date.toISOString().split("T")[0]) ? start : null;
}

export function threeDayWeekPhase(week: number): ThreeDayCalendarWeek["phase"] | undefined {
  const long = schedule[week - 1]?.[1];
  if (long === undefined) return undefined;
  return long === "race" ? "race" : week >= 18 ? "taper" : long === "familiar" ? "lighter" : "building";
}

function makeWeek(input: ThreeDayCalendarInput, start: DateOnly, index: number): ThreeDayCalendarWeek {
  const [growingMinutes, long] = schedule[index];
  const week = index + 1;
  const startDate = addDays(start, index * 7);
  const eventDay = weekdays[new Date(addDays(startDate, 6) + "T00:00:00Z").getUTCDay()];
  // In race week the event replaces the longer outing. When the race itself
  // occupies an ordinary day, use the usual longer day for that short outing.
  const raceWeek = long === "race";
  const usualFixed = raceWeek && eventDay === input.fixedDay ? input.longDay : input.fixedDay;
  const usualGrowing = raceWeek && eventDay === input.growingDay ? input.longDay : input.growingDay;
  const swap = input.ordinarySwapWeeks?.includes(week);
  const fixedDay = swap ? usualGrowing : usualFixed;
  const growingDay = swap ? usualFixed : usualGrowing;
  const otherDay = raceWeek ? eventDay : input.longDay;
  const fixedMinutes = week <= 17 ? 30 : [25, 20, 15][week - 18];
  const workouts = scheduleWeekdays(startDate, [fixedDay, growingDay, otherDay])
    .map(({ day, date }): ThreeDayCalendarWorkout => {
      if (day === fixedDay) return { week, date, day, role: "fixed", minutes: fixedMinutes, measured: false };
      if (day === growingDay) return { week, date, day, role: "growing", minutes: growingMinutes, measured: false };
      if (long === "race") return { week, date, day, role: "race", minutes: null, measured: false };
      return { week, date, day, role: "long",
        minutes: long === "familiar" ? Math.round(input.familiarLongMinutes * 60) / 60 : long,
        measured: input.cutoffMinutes !== null && measuredWeeks.has(week) };
    });
  const phase = threeDayWeekPhase(week)!;
  return { week, startDate, workouts, phase,
    totalMinutes: workouts.reduce((total, run) => total + (run.minutes ?? 0), 0) };
}

function longest(runs: readonly ThreeDayCalendarWorkout[]) {
  return runs.reduce<ThreeDayCalendarWorkout | null>((peak, run) =>
    run.minutes !== null && (peak === null || run.minutes > (peak.minutes ?? 0)) ? run : peak, null);
}

export function evaluateThreeDayCalendar(input: ThreeDayCalendarInput): ThreeDayCalendarResult {
  if (!isThreeDayCalendarInput(input)) return invalid("Use three distinct days, a familiar shorter outing below 60 minutes, valid dates and whole-minute limits.");
  const start = calendarStart(input);
  if (start === null) return invalid("Choose dates that can contain all 20 weeks.");
  const weeks = schedule.map((_, index) => makeWeek(input, start, index));
  const runs = weeks.flatMap((week) => week.workouts);
  const conflicts: ThreeDayCalendarConflict[] = [];
  if (runs[0].date < input.earliestStartDate) {
    const daysMissing = (Date.parse(input.earliestStartDate) - Date.parse(runs[0].date)) / oneDayMs;
    conflicts.push({ kind: "start", week: 1, day: runs[0].day,
      message: `Week 1 needs its first outing on ${runs[0].date}, but you can start on ${input.earliestStartDate}. The calendar is ${daysMissing} ${daysMissing === 1 ? "day" : "days"} short. Keep the base week and compare a later race to fit the full block.` });
  }
  runs.forEach((run, index) => {
    const prior = runs[index - 1];
    if (prior && Date.parse(run.date) - Date.parse(prior.date) < 2 * oneDayMs) {
      conflicts.push({ kind: "spacing", week: run.week, day: run.day,
        message: `Week ${run.week} has no recovery day between ${prior.day} (${prior.date}) and ${run.day} (${run.date}). Compare a schedule with a rest day between outings.` });
    }
    const limit = input.dayLimitsMinutes[run.day];
    if (run.minutes !== null && limit !== undefined && run.minutes > limit) {
      conflicts.push({ kind: "limit", week: run.week, day: run.day,
        message: `Week ${run.week} on ${run.day} (${run.date}) needs ${formatTrainingMinutes(run.minutes)} minutes. Your limit is ${limit} minutes.` });
    }
  });
  return { status: conflicts.length ? "conflict" : input.raceDate ? "fits" : "undated",
    startDate: start, conflicts, ...threeDayCommitments(input, weeks) };
}

/** Both accepted calendars and explicitly approved target changes use the same commitment totals. */
export function threeDayCommitments(input: ThreeDayCalendarInput, weeks: readonly ThreeDayCalendarWeek[]) {
  const runs = weeks.flatMap((week) => week.workouts).filter(run => !run.skipped);
  return {
    weeks,
    busiestWeek: weeks.slice(0, -1).reduce<ThreeDayCalendarWeek | null>(
      (peak, week) => !peak || week.totalMinutes > peak.totalMinutes ? week : peak, null),
    longestWeekday: longest(runs.filter((run) => run.day !== "saturday" && run.day !== "sunday")),
    longestGrowingDay: longest(runs.filter((run) => run.day === input.growingDay)),
    peakLongRun: longest(runs.filter((run) => run.role === "long")),
  };
}

/** Try changing only the weeks where an ordinary workout currently exceeds its
 * day's limit. The caller must evaluate the entire candidate before offering it. */
export function ordinaryLimitSwapWeeks(input: ThreeDayCalendarInput): number[] {
  const { weeks } = evaluateThreeDayCalendar(input);
  const selected = new Set(input.ordinarySwapWeeks);
  for (const { week, workouts } of weeks) {
    if (workouts.some((run) => (run.role === "fixed" || run.role === "growing") &&
        run.minutes !== null && run.minutes > (input.dayLimitsMinutes[run.day] ?? Infinity))) {
      if (selected.has(week)) selected.delete(week);
      else selected.add(week);
    }
  }
  return Array.from(selected).sort((a, b) => a - b);
}
