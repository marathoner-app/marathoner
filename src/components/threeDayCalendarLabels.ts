import { formatTrainingMinutes } from "../domain/training/trainingMinutes";
import type { Weekday } from "../domain/training/types";

const dayFormat = new Intl.DateTimeFormat("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
export const displayCalendarDate = (date: string) => dayFormat.format(new Date(date + "T00:00:00Z"));
export const displayDay = (day: Weekday) => day[0].toUpperCase() + day.slice(1);

export function displayOutingDuration(minutes: number | null) {
  return minutes === null ? "26.2 mi · Race day" : `${formatTrainingMinutes(minutes)} min`;
}
