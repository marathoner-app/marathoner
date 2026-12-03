import { createDateOnly, type DateOnly } from "./dates.js";
import type { Weekday } from "./types.js";

export const weekdays: readonly Weekday[] = [
  "sunday",
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
];

export function isWeekday(value: unknown): value is Weekday {
  return weekdays.some((day) => day === value);
}

export function addDays(date: DateOnly, days: number): DateOnly {
  const result = new Date(date + "T00:00:00Z");
  result.setUTCDate(result.getUTCDate() + days);
  return createDateOnly(result.toISOString().split("T")[0]);
}

export function scheduleWeekdays(start: DateOnly, days: readonly Weekday[]) {
  const workouts: { day: Weekday; date: DateOnly }[] = [];
  const firstDay = new Date(start + "T00:00:00Z").getUTCDay();
  for (let offset = 0; offset < 7; offset++) {
    const day = weekdays[(firstDay + offset) % 7];
    if (days.includes(day)) workouts.push({ day, date: addDays(start, offset) });
  }
  return workouts;
}
