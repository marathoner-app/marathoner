import type { DateOnly } from "./dates.js";
import { addDays } from "./rehearsalWeekCalendar.js";
import type { Weekday } from "./types.js";

export const optionalWeekdays = ["monday", "friday"] as const;
export const optionalRunMiles = 2;
// A selected day has either a firm minute limit or null. Absence means no outing.
export type OptionalDays = Partial<Record<typeof optionalWeekdays[number], number | null>>;

export function isOptionalDays(value: unknown): value is OptionalDays {
  return !!value && typeof value === "object" && !Array.isArray(value) && Object.keys(value).length > 0 &&
    Object.entries(value).every(([key, minutes]) => optionalWeekdays.some(day => key === day) &&
      (minutes === null || (Number.isInteger(minutes) && minutes >= 0 && minutes <= 1440)));
}

export function optionalOutings(start: DateOnly, selection?: OptionalDays) {
  return optionalWeekdays.flatMap(day => {
    const limit = selection?.[day];
    return limit === undefined ? [] : [{ day, date: addDays(start, day === "monday" ? 0 : 4), miles: optionalRunMiles, limit }];
  });
}

export function optionalConflicts(start: DateOnly, selection: OptionalDays | undefined, pace: number | null,
  today?: DateOnly, available?: readonly Weekday[]) {
  const conflicts: string[] = [];
  for (const { day, date, miles, limit } of optionalOutings(start, selection)) {
    const name = day === "monday" ? "Monday" : "Friday";
    if (today && date < today) conflicts.push(name + " has passed. Leave it off this week.");
    else if (available && !available.includes(day)) conflicts.push(name + " is unavailable in your runner profile.");
    else if (limit !== null) {
      if (!Number.isInteger(limit) || limit < 0 || limit > 1440) conflicts.push("Enter a whole number of minutes from 0 to 1,440 for " + name + ".");
      else if (!pace || pace < 0) conflicts.push("Enter your usual four-mile time to check " + name + "’s limit.");
      else if (pace * miles > limit) conflicts.push(name + " needs about " + Math.ceil(pace * miles) + " minutes. Your limit is " + limit + ".");
    }
  }
  return conflicts;
}

// Only the published calendar includes the extras. The training week keeps five targets.
export function fiveDayCalendarTargets(week: {
  startDate: DateOnly;
  days: readonly { date: DateOnly; day: Weekday; miles: number }[];
  optionalDays?: OptionalDays;
}) {
  const extra = optionalOutings(week.startDate, week.optionalDays);
  return week.days.flatMap(run => {
    const miles = run.miles || extra.find(item => item.date === run.date)?.miles;
    return miles ? [{ date: run.date, day: run.day, miles }] : [];
  });
}
