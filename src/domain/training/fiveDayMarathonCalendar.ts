import { isDateOnly, type DateOnly } from "./dates.js";
import { addDays, scheduleWeekdays } from "./rehearsalWeekCalendar.js";
import type { Weekday } from "./types.js";

export interface FiveDayMarathonOuting {
  readonly week: number;
  readonly day: Weekday;
  readonly date: DateOnly;
  readonly kind: "easy" | "long" | "race";
  readonly miles: number;
  readonly effort: "easy" | null;
}

type Phase = "opening" | "build" | "recovery" | "taper" | "race";

export interface FiveDayMarathonWeek {
  readonly week: number;
  readonly phase: Phase;
  readonly startDate: DateOnly;
  /** Only prescribed training. Optional outings and the race are counted separately. */
  readonly trainingMiles: number;
  readonly workouts: readonly FiveDayMarathonOuting[];
}

export interface FiveDayMarathonCalendar {
  readonly startDate: DateOnly;
  readonly raceDate: DateOnly;
  readonly longRunDay: "sunday";
  readonly weeks: readonly FiveDayMarathonWeek[];
  readonly busiestWeek: FiveDayMarathonWeek;
  readonly longestWeekday: FiveDayMarathonOuting;
  readonly peakLongRun: FiveDayMarathonOuting;
}

// Original, unreviewed rehearsal. The numbers are explicitly authored training
// miles, with the marathon represented separately in the last row. The first
// two rows deliberately hold mileage steady as the runner tries the fifth day.
type WeekTargets = readonly [phase: Phase, tue: number, wed: number, thu: number, sat: number, sun: number | "race"];
const targets: readonly WeekTargets[] = [
  ["opening",  4, 2, 6, 6, 12],
  ["build",    4, 2, 6, 6, 12],
  ["build",    4, 3, 6, 6, 13],
  ["recovery", 4, 2, 5, 5, 10],
  ["build",    4, 3, 6, 6, 13],
  ["build",    5, 3, 6, 6, 14],
  ["build",    5, 3, 7, 5, 15],
  ["recovery", 4, 3, 5, 5, 11],
  ["build",    5, 3, 7, 5, 15],
  ["build",    5, 4, 7, 5, 16],
  ["build",    5, 4, 7, 5, 17],
  ["recovery", 4, 3, 6, 5, 13],
  ["build",    5, 4, 7, 5, 17],
  ["build",    5, 4, 7, 6, 18],
  ["build",    6, 4, 8, 5, 19],
  ["recovery", 5, 3, 6, 5, 14],
  ["build",    5, 4, 7, 5, 20],
  ["taper",    4, 3, 6, 4, 14],
  ["taper",    4, 3, 5, 3, 9],
  ["race",     3, 2, 3, 2, "race"],
];

export function fiveDayWeekPhase(week: number): Phase | undefined {
  return targets[week - 1]?.[0];
}

const trainingDays: readonly Weekday[] = ["tuesday", "wednesday", "thursday", "saturday", "sunday"];

function longest(outings: readonly FiveDayMarathonOuting[]) {
  return outings.reduce((a, b) => b.miles > a.miles ? b : a);
}

// Only this fixed weekday pattern has been authored. A null result means the
// example does not cover the date. It is not a readiness decision for a runner.
export function buildFiveDayMarathonCalendar(raceDate = "2027-05-23"): FiveDayMarathonCalendar | null {
  if (!isDateOnly(raceDate)) return null;
  const start = new Date(raceDate + "T00:00:00Z");
  if (start.getUTCDay() !== 0) return null;
  start.setUTCDate(start.getUTCDate() + 1 - 7 * targets.length);
  const startDate = start.toISOString().slice(0, 10);
  if (!isDateOnly(startDate)) return null;
  const weeks = targets.map(([phase, ...distances], index): FiveDayMarathonWeek => {
    const week = index + 1;
    const monday = addDays(startDate, index * 7);
    const workouts = scheduleWeekdays(monday, trainingDays).map(({ date, day }, i): FiveDayMarathonOuting => {
      const miles = distances[i];
      if (miles === "race") return { week, date, day, kind: "race", effort: null, miles: 26.2 };
      return { week, date, day, kind: day === "sunday" ? "long" : "easy", effort: "easy", miles };
    });
    const trainingMiles = workouts.reduce((total, run) => total + (run.kind === "race" ? 0 : run.miles), 0);
    return { week, phase, startDate: monday, trainingMiles, workouts };
  });
  const workouts = weeks.flatMap(week => week.workouts);
  return {
    startDate, raceDate, longRunDay: "sunday", weeks,
    busiestWeek: weeks.reduce((a, b) => b.trainingMiles > a.trainingMiles ? b : a),
    longestWeekday: longest(workouts.filter(run => run.kind !== "race" && run.day !== "saturday" && run.day !== "sunday")),
    peakLongRun: longest(workouts.filter(run => run.kind === "long")),
  };
}
