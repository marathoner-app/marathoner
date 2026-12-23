import { createDateOnly, isDateOnly, type DateOnly } from "./dates.js";
import type { FourDayCalendar, FourDayWeek } from "./fourDayCalendar.js";
import { addDays } from "./rehearsalWeekCalendar.js";

export type FourDayDateChange =
  | { kind: "move"; date: DateOnly; to: DateOnly; confirmed: true }
  | { kind: "skip"; date: DateOnly };

export function isFourDayDateChange(value: unknown): value is FourDayDateChange {
  if (!value || typeof value !== "object" || !("date" in value) || !isDateOnly(value.date) || !("kind" in value)) return false;
  if (value.kind === "skip") return Object.keys(value).length === 2;
  return value.kind === "move" && Object.keys(value).length === 4 &&
    "to" in value && isDateOnly(value.to) && "confirmed" in value && value.confirmed === true;
}

// Workout identity always comes from the accepted slot, even after a move.
export function datedOuting(date: DateOnly, changes: readonly FourDayDateChange[]) {
  const change = changes.find(edit => edit.date === date);
  return { originalDate: date, date: change?.kind === "move" ? change.to : date,
    skipped: change?.kind === "skip", changed: !!change };
}

export function datedWeek(week: FourDayWeek, changes: readonly FourDayDateChange[]) {
  return week.dates.map((day, index) => ({ ...datedOuting(createDateOnly(day), changes), miles: week.miles[index] }));
}

// Advance notice uses the same spacing and race boundaries as easy-run
// rescheduling. No miss or completed run is required to open a preview.
export function datePreview(calendar: FourDayCalendar, date: DateOnly,
  changes: readonly FourDayDateChange[], unavailable: readonly DateOnly[]) {
  const week = calendar.weeks.find(w => w.dates.includes(date));
  if (!week || week.race || week.dates[3] === date) return null;
  const outings = datedWeek(week, changes);
  const source = outings.find(run => run.originalDate === date && !run.changed);
  if (!source || unavailable.includes(date)) return null;
  const total = outings.reduce((sum, run) => sum + (run.skipped ? 0 : run.miles), 0);
  const race = createDateOnly(calendar.weeks[calendar.weeks.length - 1].dates[3]);
  const otherDays = outings.filter(run => run !== source && !run.skipped).map(run => run.date);
  const candidates = [addDays(date, 1), addDays(date, 2)].filter(day =>
    day < week.dates[3] && !week.dates.includes(day) && !otherDays.includes(day));
  const beforeTaper = candidates.filter(day => day <= addDays(race, -21));
  const available = beforeTaper.filter(day => !unavailable.includes(day));
  const replacement = available.find(day => {
    // Monday is always off, so consecutive days cannot span two weeks.
    const days = [...otherDays, day].sort();
    return !days.some((end, i) => i >= 2 && days[i - 2] === addDays(end, -2));
  });
  const reason = replacement ? null
    : !candidates.length ? "There’s no open day before Sunday within the next two days."
    : !beforeTaper.length ? "Moving this run would put it inside the last three weeks before the race."
    : !available.length ? "You already marked the only open day unavailable."
    : "Moving to Friday would mean running Friday, Saturday and Sunday in a row.";
  return { week, source, total, replacement, reason };
}

export function checkDateChange(calendar: FourDayCalendar, decision: FourDayDateChange,
  changes: readonly FourDayDateChange[], unavailable: readonly DateOnly[]) {
  const preview = datePreview(calendar, decision.date, changes, unavailable);
  if (!preview || (decision.kind === "move" && preview.replacement !== decision.to)) {
    throw new Error("This date change no longer fits the week.");
  }
  return preview;
}
