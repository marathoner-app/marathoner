import { isDateOnly, type DateOnly } from "./dates.js";
import { buildFiveDayOpening, evaluateFiveDayWeek } from "./fiveDayOpening.js";
import { addDays, isWeekday, weekdays } from "./rehearsalWeekCalendar.js";
import type { Weekday } from "./types.js";

// Use the same familiar runs that the five-day comparison starts from.
const familiar = buildFiveDayOpening("seven-day").options[0].days.map(({ day, usualMiles }) => ({ day, miles: usualMiles }));
export const sevenDayVersion = "seven-day-maintenance@1";

export interface SevenDayChoice {
  pace: number | null;
  limits: Partial<Record<Weekday, number>>;
  start: DateOnly;
  digest: string;
  confirmed: boolean;
  recovery: "comfortable" | "hard" | null;
  missedForTravel: boolean;
}
export interface SevenDayPlan {
  version: typeof sevenDayVersion;
  revision: number;
  accepted: SevenDayChoice;
}
export interface SevenDayReview {
  plan: SevenDayPlan | null;
  digest: string;
  start: DateOnly;
  available: Weekday[];
  longest: number;
  hold: string | null;
  completed: Weekday[];
  actualMiles: number;
}

export function maintenanceStart(today: DateOnly, previous?: DateOnly) {
  const next = previous && addDays(previous, 7);
  const earliest = next && next > today ? next : today;
  const day = new Date(earliest + "T00:00:00Z").getUTCDay();
  return addDays(earliest, (8 - day) % 7);
}

export function maintenanceOutings(start: DateOnly) {
  return familiar.map((run, index) => ({ ...run, date: addDays(start, index) }));
}

export function isSevenDayChoice(value: unknown): value is SevenDayChoice {
  if (!value || typeof value !== "object" || Array.isArray(value) || Object.keys(value).length !== 7) return false;
  const v = value as Partial<SevenDayChoice>;
  return isDateOnly(v.start) && typeof v.digest === "string" && /^[a-f0-9]{64}$/.test(v.digest) &&
    typeof v.confirmed === "boolean" && typeof v.missedForTravel === "boolean" &&
    (v.recovery === null || v.recovery === "comfortable" || v.recovery === "hard") &&
    (v.pace === null || (typeof v.pace === "number" && Number.isFinite(v.pace) && v.pace > 0 && v.pace <= 1440)) &&
    !!v.limits && typeof v.limits === "object" && !Array.isArray(v.limits) &&
    Object.entries(v.limits).every(([day, limit]) => isWeekday(day) && Number.isInteger(limit) && limit >= 0 && limit <= 1440);
}

export function decodeSevenDayPlan(value: unknown): SevenDayPlan {
  const plan = value as Partial<SevenDayPlan> | null;
  if (plan?.version !== sevenDayVersion || typeof plan.revision !== "number" || !Number.isSafeInteger(plan.revision) ||
      plan.revision < 1 || !isSevenDayChoice(plan.accepted) || !plan.accepted.confirmed ||
      plan.accepted.recovery !== "comfortable" || (plan.revision === 1 && plan.accepted.missedForTravel) ||
      maintenanceStart(plan.accepted.start) !== plan.accepted.start) throw new Error("Invalid seven-day plan.");
  return { version: sevenDayVersion, revision: plan.revision, accepted: plan.accepted };
}

export function maintenanceFit(review: SevenDayReview, choice: SevenDayChoice) {
  const { conflicts, days } = evaluateFiveDayWeek("seven-day", familiar, {
    unavailableDays: weekdays.filter(d => !review.available.includes(d)), dayLimitsMinutes: choice.limits,
    repeatableEasyMiles: 4, repeatableLongRunMiles: 9, elapsedMinutesPerMile: choice.pace,
  });
  const missed = review.plan ? familiar.filter(run => !review.completed.includes(run.day)).map(run => run.day) : [];
  if (choice.pace !== null && !(choice.pace > 0 && choice.pace <= 1440)) conflicts.push("Enter a positive elapsed pace in minutes per mile.");
  if (Object.values(choice.limits).some(limit => !Number.isInteger(limit) || limit > 1440)) {
    conflicts.push("Enter day limits in whole minutes from 0 to 1,440.");
  }
  if (review.hold) conflicts.unshift(review.hold);
  if (choice.recovery === "hard") conflicts.push("Give yourself time to recover. Check back before repeating seven days.");
  if (missed.length > 1) conflicts.push("Review the missed runs in Track before repeating this week. Leave the missed miles behind.");
  const ready = !conflicts.length && choice.confirmed && choice.recovery === "comfortable" &&
    choice.missedForTravel === (missed.length === 1) && isSevenDayChoice(choice) &&
    choice.start === review.start && choice.digest === review.digest;
  return { days, missed, conflicts, ready };
}
