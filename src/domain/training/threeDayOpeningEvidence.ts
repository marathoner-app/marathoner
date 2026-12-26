import type { BaseBlockState } from "./baseBlock.js";
import { COMPLETION_LONG_MINUTES, SECOND_DAY_TARGET_MINUTES } from "./completionBridge.js";
import type { BaseWeekCheckAction, BaseWeekOpening } from "./baseWeekCheck.js";

// A late restart preserves the earlier reports for history, but the next
// longer/lighter pair must be demonstrated after the interruption.
export function currentOpeningWeeks(block: BaseBlockState, familiarMinutes: number | null) {
  let start = 0;
  block.reportedChecks.forEach(({ check }, index) => {
    if (check.action.choice === "resume") start = index + 1;
  });
  return block.reportedChecks.slice(start).map(({ reviewedWeek, check }) =>
    summarizeOpeningWeek(reviewedWeek, check.action.results, familiarMinutes));
}

export function summarizeOpeningWeek(
  week: BaseWeekOpening,
  results: BaseWeekCheckAction["results"],
  familiarLongMinutes: number | null,
) {
  const comfortableDates = new Set(
    results.filter((report) => report.outcome === "comfortable").map((report) => report.date),
  );
  const comfortableCount = week.workouts.filter((run) => comfortableDates.has(run.date)).length;
  const longer = week.workouts.find((run) => run.longer)!;
  const ordinaryDaysFit = week.workouts.every((run) => run.longer || run.minutes >= SECOND_DAY_TARGET_MINUTES);
  let matches: "longer" | "lighter" | null = null;
  if (comfortableCount === 3 && ordinaryDaysFit) {
    if (longer.minutes >= COMPLETION_LONG_MINUTES) matches = "longer";
    else if (familiarLongMinutes !== null && Math.round(longer.minutes * 60) === Math.round(familiarLongMinutes * 60)) matches = "lighter";
  }
  return {
    date: longer.date,
    minutes: longer.minutes,
    outcome: results.find((report) => report.date === longer.date)?.outcome,
    comfortableCount,
    matches,
  };
}

export function isFollowingWeek(first: string, second: string) {
  return Date.parse(second) - Date.parse(first) === 7 * 86_400_000;
}

export function latestOpeningPair(weeks: readonly ReturnType<typeof summarizeOpeningWeek>[]) {
  for (let i = weeks.length - 1; i > 0; i--) {
    const previous = weeks[i - 1];
    const current = weeks[i];
    const sameDayNextWeek = isFollowingWeek(previous.date, current.date);
    if (previous.matches === "longer" && current.matches === "lighter" && sameDayNextWeek) {
      return { longer: previous, lighter: current };
    }
  }
  return null;
}
