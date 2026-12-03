import { isDateOnly } from "./dates.js";

export const fourDayNames = ["Tuesday", "Thursday", "Saturday", "Sunday"] as const;

export type FourRuns = readonly [tuesday: number, thursday: number, saturday: number, sunday: number];
export type FourDayOpening = "30/10" | "30/12" | "35/14" | "40/16";
export type FourDaySplit = "similar" | "longerThursday";

export interface FourDayWeek {
  readonly number: number;
  readonly dates: readonly [tuesday: string, thursday: string, saturday: string, sunday: string];
  readonly miles: FourRuns;
  readonly race: boolean;
}

export interface FourDayCalendar {
  readonly opening: FourDayOpening;
  readonly split: FourDaySplit;
  readonly weeks: readonly FourDayWeek[];
}

type ShortRuns = readonly [tuesday: number, thursday: number, saturday: number];
type AuthoredWeek = readonly [similar: ShortRuns, longerThursday: ShortRuns, sunday: number];

// Draft four-day calendars from the runner pathway research (#903).
// Both splits share their Sunday. The final Sunday is the race itself.
const thirtyWithTwelve: readonly AuthoredWeek[] = [
  [[6, 6, 6], [5, 8, 5], 12],
  [[6, 6, 6], [5, 8, 5], 13],
  [[6, 7, 6], [6, 8, 5], 13],
  [[5, 6, 5], [5, 7, 4], 11],
  [[6, 6, 6], [5, 8, 5], 14],
  [[6, 7, 6], [6, 8, 5], 14],
  [[6, 7, 6], [6, 8, 5], 15],
  [[6, 6, 5], [5, 7, 5], 12],
  [[6, 7, 6], [6, 8, 5], 15],
  [[6, 7, 6], [6, 8, 5], 16],
  [[7, 7, 6], [6, 9, 5], 16],
  [[6, 6, 5], [5, 7, 5], 13],
  [[6, 7, 6], [6, 8, 5], 17],
  [[7, 7, 6], [6, 9, 5], 18],
  [[7, 7, 6], [5, 10, 5], 19],
  [[6, 6, 5], [5, 7, 5], 13],
  [[6, 6, 6], [5, 8, 5], 20],
  [[6, 6, 5], [5, 7, 5], 14],
  [[5, 5, 4], [4, 6, 4], 9],
  [[4, 3, 2], [3, 4, 2], 26.2],
];

const thirtyWithTen: readonly AuthoredWeek[] = [
  [[7, 7, 6], [6, 8, 6], 10],
  [[7, 7, 6], [6, 8, 6], 11],
  [[7, 7, 6], [6, 8, 6], 12],
  [[6, 6, 5], [5, 7, 5], 10],
  [[7, 7, 6], [6, 8, 6], 12],
  [[7, 7, 6], [6, 8, 6], 13],
  [[7, 7, 6], [6, 8, 6], 14],
  [[6, 6, 6], [5, 8, 5], 11],
  ...thirtyWithTwelve.slice(8),
];

const thirtyFiveWithFourteen: readonly AuthoredWeek[] = [
  [[7, 7, 7], [6, 9, 6], 14],
  [[7, 7, 7], [6, 9, 6], 14],
  [[7, 7, 7], [6, 9, 6], 15],
  [[6, 6, 5], [5, 7, 5], 12],
  [[7, 7, 7], [6, 9, 6], 15],
  [[7, 8, 7], [7, 9, 6], 15],
  [[7, 8, 7], [7, 9, 6], 16],
  [[6, 6, 6], [5, 8, 5], 13],
  [[7, 7, 7], [6, 9, 6], 16],
  [[7, 8, 7], [7, 9, 6], 16],
  [[7, 8, 7], [6, 10, 6], 17],
  [[6, 7, 6], [6, 8, 5], 13],
  [[7, 8, 7], [6, 10, 6], 17],
  [[7, 8, 7], [6, 10, 6], 18],
  [[7, 8, 7], [6, 10, 6], 19],
  [[6, 6, 6], [5, 8, 5], 14],
  [[7, 7, 6], [6, 8, 6], 20],
  [[6, 6, 6], [5, 8, 5], 14],
  [[5, 5, 4], [4, 6, 4], 10],
  [[4, 3, 2], [3, 4, 2], 26.2],
];

const fortyWithSixteen: readonly AuthoredWeek[] = [
  [[8, 8, 8], [7, 10, 7], 16],
  [[8, 8, 8], [7, 10, 7], 16],
  [[8, 9, 8], [8, 10, 7], 16],
  [[6, 7, 6], [5, 8, 6], 13],
  [[8, 8, 8], [7, 10, 7], 16],
  [[8, 8, 8], [7, 10, 7], 17],
  [[8, 9, 8], [8, 10, 7], 17],
  [[7, 7, 6], [6, 8, 6], 14],
  [[8, 8, 8], [7, 10, 7], 17],
  [[8, 8, 8], [7, 10, 7], 18],
  [[8, 9, 8], [8, 10, 7], 18],
  [[7, 7, 7], [6, 9, 6], 14],
  [[8, 8, 8], [7, 10, 7], 18],
  [[8, 9, 8], [8, 10, 7], 18],
  [[8, 9, 8], [7, 11, 7], 19],
  [[7, 7, 6], [6, 8, 6], 14],
  [[8, 8, 7], [7, 9, 7], 20],
  [[7, 7, 6], [6, 8, 6], 14],
  [[5, 5, 5], [4, 7, 4], 10],
  [[4, 3, 2], [3, 4, 2], 26.2],
];

const schedules: readonly (readonly [FourDayOpening, readonly AuthoredWeek[]])[] = [
  ["30/10", thirtyWithTen],
  ["30/12", thirtyWithTwelve],
  ["35/14", thirtyFiveWithFourteen],
  ["40/16", fortyWithSixteen],
];
const splits: readonly FourDaySplit[] = ["similar", "longerThursday"];
const dayInMilliseconds = 86_400_000;

function weekMiles([similar, longerThursday, sunday]: AuthoredWeek, split: FourDaySplit): FourRuns {
  return [...(split === "similar" ? similar : longerThursday), sunday];
}

// Base runners can compare the opening workouts before they have a race date.
export const fourDayOpenings = schedules.flatMap(([opening, weeks]) =>
  splits.map((split) => ({ opening, split, miles: weekMiles(weeks[0], split) })),
);

function dateBeforeSunday(sunday: number, daysBefore: number): string {
  return new Date(sunday - daysBefore * dayInMilliseconds).toISOString().slice(0, 10);
}

export function fourDayCalendars(raceDate: string): readonly FourDayCalendar[] {
  if (!isDateOnly(raceDate)) return [];
  const race = new Date(raceDate + "T00:00:00Z");
  if (race.getUTCDay() !== 0) return [];

  return schedules.flatMap(([opening, schedule]) =>
    splits.map((split) => ({
      opening,
      split,
      weeks: schedule.map((week, index): FourDayWeek => {
        const weeksBeforeRace = schedule.length - 1 - index;
        const sunday = race.getTime() - weeksBeforeRace * 7 * dayInMilliseconds;
        return {
          number: index + 1,
          dates: [
            dateBeforeSunday(sunday, 5),
            dateBeforeSunday(sunday, 3),
            dateBeforeSunday(sunday, 1),
            dateBeforeSunday(sunday, 0),
          ],
          miles: weekMiles(week, split),
          race: weeksBeforeRace === 0,
        };
      }),
    })),
  );
}

export function trainingMiles(week: FourDayWeek): number {
  const [tuesday, thursday, saturday, sunday] = week.miles;
  return tuesday + thursday + saturday + (week.race ? 0 : sunday);
}
