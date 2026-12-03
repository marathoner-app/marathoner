import { weekdays } from "./rehearsalWeekCalendar.js";
import type { Weekday } from "./types.js";

type OutingReport =
  | { readonly outcome: "completed" | "partial"; readonly actualMiles: number }
  | { readonly outcome: "skipped" };

/** The rehearsal has one outing per day. Editing a report replaces that day's entry. */
export type FiveDayOpeningReports = Readonly<Partial<Record<Weekday, OutingReport>>>;

export function summarizeFiveDayOpeningCredit(
  requiredDays: readonly Weekday[],
  reports: FiveDayOpeningReports,
) {
  const required = new Set(requiredDays);
  if (required.size !== 5 || requiredDays.length !== 5) {
    throw new Error("A five-day opening must have five distinct required days.");
  }
  let requiredCompleted = 0;
  let actualMiles = 0;
  let optionalMiles = 0;
  for (const day of weekdays) {
    const report = reports[day];
    if (!report || report.outcome === "skipped") continue;
    if (!Number.isFinite(report.actualMiles) || report.actualMiles <= 0) continue;
    actualMiles += report.actualMiles;
    if (!required.has(day)) optionalMiles += report.actualMiles;
    else if (report.outcome === "completed") requiredCompleted += 1;
  }
  return { requiredCompleted, requiredTotal: required.size, actualMiles, optionalMiles };
}
