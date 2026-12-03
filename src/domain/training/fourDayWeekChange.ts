import { isDateOnly } from "./dates.js";
import type { FourDayWeek, FourRuns } from "./fourDayCalendar.js";

export type FourDayLimits = readonly [number | null, number | null, number | null, number | null];
export type FourDayPriority = "weeklyMiles" | "longRun";

export interface FourDayChangeInput {
  readonly week: FourDayWeek;
  readonly priority: FourDayPriority;
  readonly asOfDate: string;
  readonly secondsPerMile: number | null;
  readonly minuteLimits: FourDayLimits;
  readonly comfortableEasyMiles: readonly [number | null, number | null, number | null];
  readonly feelsRecovered: boolean;
}

export type FourDayWeekReview =
  | { readonly status: "hold" | "unchanged"; readonly reason: string }
  | { readonly status: "preview"; readonly miles: FourRuns; readonly reason: string };

const easyDayIndexes = [0, 1, 2] as const;

export function previewFourDayWeekChange(input: FourDayChangeInput): FourDayWeekReview {
  const { week, secondsPerMile, minuteLimits, comfortableEasyMiles } = input;
  if (week.race) {
    return { status: "hold", reason: "Race week needs its own review." };
  }
  if (!isDateOnly(input.asOfDate) || week.dates[0] <= input.asOfDate) {
    return { status: "hold", reason: "Choose a week whose first run is still ahead." };
  }
  if (!input.feelsRecovered) {
    return { status: "hold", reason: "Review how your recent runs felt before moving mileage." };
  }
  if (secondsPerMile === null || !Number.isFinite(secondsPerMile) || secondsPerMile <= 0) {
    return { status: "hold", reason: "Enter a comparable elapsed pace to check the available minutes." };
  }
  if ([...minuteLimits, ...comfortableEasyMiles].some((n) => n !== null && (!Number.isFinite(n) || n < 0))) {
    return { status: "hold", reason: "Enter a valid, nonnegative limit for each day." };
  }

  const minutesForSunday = (week.miles[3] * secondsPerMile) / 60;
  if (minuteLimits[3] !== null && minutesForSunday > minuteLimits[3]) {
    return {
      status: "hold",
      reason:
        "Sunday’s scheduled long run exceeds the time available. Review the long run separately before changing this week.",
    };
  }

  // This rehearsal redistributes already prescribed, whole-mile easy efforts.
  // A larger calendar opening alone provides no evidence for lengthening a run.
  const longestEasyRun = Math.max(...easyDayIndexes.map((i) => week.miles[i]));
  const capacities = easyDayIndexes.map((i) =>
    Math.floor(
      Math.min(
        longestEasyRun,
        comfortableEasyMiles[i] ?? week.miles[i],
        minuteLimits[i] === null ? Infinity : (minuteLimits[i] * 60) / secondsPerMile,
      ),
    ),
  );
  if (capacities.some((capacity) => capacity < 1)) {
    return {
      status: "hold",
      reason:
        "At least one day has no room for a full mile. Review a day swap or skip before changing the four-day schedule.",
    };
  }

  const miles: [number, number, number, number] = [...week.miles];
  for (const i of easyDayIndexes) miles[i] = Math.min(week.miles[i], capacities[i]);
  const reducedDays = easyDayIndexes.filter((i) => miles[i] < week.miles[i]);
  if (reducedDays.length === 0) {
    return { status: "unchanged", reason: "All four scheduled runs already fit this week." };
  }

  if (input.priority === "longRun") {
    // Preserve the prescribed long run. Prefer exchanging two familiar easy
    // workouts when that resolves the conflict without changing either load.
    if (reducedDays.length === 1) {
      const shortDay = reducedDays[0];
      const other = easyDayIndexes.find(
        (i) =>
          i !== shortDay && week.miles[i] <= capacities[shortDay] && week.miles[shortDay] <= capacities[i],
      );
      if (other !== undefined) {
        miles[shortDay] = week.miles[other];
        miles[other] = week.miles[shortDay];
      }
    }
    return {
      status: "preview",
      miles,
      reason: "Your chosen Sunday keeps its scheduled distance. Only the easy runs shown below change.",
    };
  }

  let remaining = reducedDays.reduce<number>((sum, i) => sum + week.miles[i] - miles[i], 0);
  for (const i of easyDayIndexes) {
    const extra = Math.min(remaining, capacities[i] - miles[i]);
    miles[i] += extra;
    remaining -= extra;
  }
  return {
    status: "preview",
    miles,
    reason:
      remaining === 0
        ? "The four scheduled days can still accommodate this week’s planned mileage."
        : "This is the closest whole-mile total that fits your confirmed easy distances and available time while keeping Sunday’s scheduled run.",
  };
}
