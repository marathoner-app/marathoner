import type { Weekday } from "./types.js";

export type FiveDayScenario = "four-day" | "seven-day";

export interface FiveDayOpeningLimits {
  readonly dayLimitsMinutes?: Readonly<Partial<Record<Weekday, number>>>;
  readonly unavailableDays?: readonly Weekday[];
  readonly repeatableEasyMiles?: number;
  readonly repeatableWeeklyMiles?: number;
  readonly repeatableLongRunMiles?: number;
  readonly spacingConfirmed?: boolean;
  /** Elapsed time includes walk breaks and stops. Null means no comparable pace. */
  readonly elapsedMinutesPerMile?: number | null;
}

export interface FiveDayOpeningDay {
  readonly day: Weekday;
  readonly kind: "easy" | "long" | "off";
  readonly effort: "easy" | null;
  readonly usualMiles: number;
  readonly miles: number;
  readonly deltaMiles: number;
  readonly estimatedMinutes: number | null;
}

export interface FiveDayOpeningOption {
  readonly id: "split" | "retain" | "redistribute";
  readonly days: readonly FiveDayOpeningDay[];
  readonly totalMiles: number;
  readonly conflicts: readonly string[];
}

type WeekMiles = readonly [
  monday: number, tuesday: number, wednesday: number, thursday: number,
  friday: number, saturday: number, sunday: number,
];

const daysOfWeek: readonly Weekday[] = [
  "monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday",
];

// These are two worked openings with a chosen Sunday long run. They do not
// select a weekly volume from a recent peak or establish full marathon fit.
const examples: Record<FiveDayScenario, {
  usual: WeekMiles;
  options: readonly { id: FiveDayOpeningOption["id"]; miles: WeekMiles }[];
}> = {
  "four-day": {
    usual: [0, 6, 0, 6, 0, 6, 12],
    options: [{ id: "split", miles: [0, 4, 2, 6, 0, 6, 12] }],
  },
  "seven-day": {
    usual: [3, 4, 3, 4, 3, 4, 9],
    options: [
      { id: "retain", miles: [0, 4, 3, 4, 0, 4, 9] },
      { id: "redistribute", miles: [0, 6, 4, 6, 0, 5, 9] },
    ],
  },
};

function validDistance(value: number) {
  return Number.isFinite(value) && value >= 0;
}

// Check the actual seven-day targets for both an opening and a proposed next week.
export function evaluateFiveDayWeek(
  scenario: FiveDayScenario,
  targets: readonly Pick<FiveDayOpeningDay, "day" | "miles">[],
  limits: FiveDayOpeningLimits = {},
) {
  const example = examples[scenario];
  const longRunDay = "sunday";
  const usualTotalMiles = example.usual.reduce((sum, miles) => sum + miles, 0);
  // Both fictional runners confirmed this spacing and can repeat six easy
  // miles, their usual weekly total and their usual long run. The worked
  // examples use an elapsed pace of 10 minutes per mile.
  const repeatableWeekly = limits.repeatableWeeklyMiles ?? usualTotalMiles;
  const repeatableEasy = limits.repeatableEasyMiles ?? 6;
  const repeatableLong = limits.repeatableLongRunMiles ?? example.usual[6];
  const pace = limits.elapsedMinutesPerMile === undefined ? 10 : limits.elapsedMinutesPerMile;

  if (targets.length !== 7 || !daysOfWeek.every(day => targets.some(target => target.day === day)) ||
      targets.some(target => !validDistance(target.miles))) {
    throw new Error("Expected a nonnegative mileage target for each day of the week.");
  }
  const conflicts: string[] = [];
  const totalMiles = targets.reduce((sum, target) => sum + target.miles, 0);
  if (!validDistance(repeatableWeekly)) {
    conflicts.push("Confirm how many miles you can comfortably repeat in a week.");
  } else if (totalMiles > repeatableWeekly) {
    conflicts.push(`This ${totalMiles}-mile week exceeds the ${repeatableWeekly} miles you can comfortably repeat.`);
  }
  if (limits.spacingConfirmed === false) {
    conflicts.push("Confirm that these consecutive running days leave enough recovery for you.");
  }

  const days = targets.map(({ day, miles }): FiveDayOpeningDay => {
    const usualMiles = example.usual[daysOfWeek.indexOf(day)];
    const kind = miles === 0 ? "off" : day === longRunDay ? "long" : "easy";
    const estimatedMinutes = miles === 0 ? 0 :
      pace !== null && Number.isFinite(pace) && pace > 0 ? miles * pace : null;
    if (miles > 0) {
      const name = day[0].toUpperCase() + day.slice(1);
      const limit = limits.dayLimitsMinutes?.[day];
      if (limits.unavailableDays?.includes(day)) {
        conflicts.push(`${name} is unavailable for the planned ${miles} miles.`);
      }
      const repeatable = kind === "long" ? repeatableLong : repeatableEasy;
      const runType = kind === "long" ? "long run" : "ordinary easy run";
      if (!validDistance(repeatable)) {
        conflicts.push(`Confirm your repeatable ${runType} distance to check ${name}.`);
      } else if (miles > repeatable) {
        conflicts.push(`${name} calls for ${miles} miles. Your repeatable ${runType} is ${repeatable} miles.`);
      }
      if (limit !== undefined) {
        if (!Number.isFinite(limit) || limit < 0) {
          conflicts.push(`Enter a valid time limit for ${name}.`);
        } else if (estimatedMinutes === null) {
          conflicts.push(`A recent elapsed pace is needed to check ${name}'s ${limit}-minute limit.`);
        } else if (estimatedMinutes > limit) {
          conflicts.push(`${name} needs about ${Math.ceil(estimatedMinutes)} minutes at your recent elapsed pace. Your limit is ${limit} minutes.`);
        }
      }
    }
    return {
      day, usualMiles, miles, deltaMiles: miles - usualMiles, kind,
      effort: miles > 0 ? "easy" : null, estimatedMinutes,
    };
  });
  return { days, totalMiles, conflicts };
}

export function buildFiveDayOpening(
  scenario: FiveDayScenario,
  limits: FiveDayOpeningLimits = {},
) {
  const example = examples[scenario];
  const longRunDay = "sunday";
  const usualTotalMiles = example.usual.reduce((sum, miles) => sum + miles, 0);
  const options = example.options.map(({ id, miles }): FiveDayOpeningOption => ({
    id,
    ...evaluateFiveDayWeek(scenario, daysOfWeek.map((day, i) => ({ day, miles: miles[i] })), limits),
  }));
  return { usualTotalMiles, longRunDay, options } as const;
}
