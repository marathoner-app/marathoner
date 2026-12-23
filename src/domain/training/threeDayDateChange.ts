import type { DateOnly } from "./dates.js";
import type { FourDayDateChange as DateChange } from "./fourDayDateChange.js";
import { addDays, weekdays } from "./rehearsalWeekCalendar.js";
import { threeDayCommitments, type ThreeDayCalendarInput } from "./threeDayCalendar.js";
import type { ThreeDayTrainingState } from "./threeDayTrainingCheck.js";

export type ThreeDayDateAction = { readonly kind: "date"; readonly version: 1; readonly change: DateChange };

export function threeDayEasyDates(state: ThreeDayTrainingState, today: DateOnly) {
  return state.calendar.weeks.flatMap(week => {
    if (week.phase === "race" || state.reports.some(r => r.week === week.week)) return [];
    return week.workouts.filter(run => (run.role === "fixed" || run.role === "growing") &&
      run.date > today && !run.originalDate && !run.skipped);
  });
}

export function threeDayDatePreview(input: ThreeDayCalendarInput, state: ThreeDayTrainingState, today: DateOnly, date: DateOnly) {
  const source = threeDayEasyDates(state, today).find(run => run.date === date);
  if (!source || !source.minutes) return null;
  const week = state.calendar.weeks[source.week - 1];
  // Retain the accepted rest day on either side, including across week
  // boundaries. Neither a moved nor a skipped date becomes an open slot.
  const occupied = state.calendar.weeks.flatMap(w => w.workouts).filter(run => run !== source);
  const race = state.calendar.weeks.at(-1)!.workouts[2].date;
  const candidates = [1, 2, -1, -2].map(offset => addDays(date, offset)).filter(day =>
    day > today && day >= week.startDate && day <= addDays(week.startDate, 6) &&
    day >= state.calendar.weeks[0].workouts[0].date && date <= addDays(race, -21) && day <= addDays(race, -21) &&
    occupied.every(run => run.originalDate !== day && run.date !== day &&
      (run.skipped || Math.abs(Date.parse(day) - Date.parse(run.date)) >= 2 * 86400000)));
  const minutes = source.minutes;
  const replacement = candidates.find(day => minutes <= (input.dayLimitsMinutes[weekdays[new Date(day).getUTCDay()]] ?? Infinity));
  const reason = replacement ? null : candidates.length ? "The available dates exceed your time limits."
    : date > addDays(race, -21) ? "We keep the last three weeks before the race free of moves."
    : "There’s no opening this week with a recovery day between outings.";
  return { source, week, minutes, replacement, reason };
}

export function applyThreeDayDate(input: ThreeDayCalendarInput, state: ThreeDayTrainingState, today: DateOnly, change: DateChange) {
  const preview = threeDayDatePreview(input, state, today, change.date);
  if (!preview || (change.kind === "move" && change.to !== preview.replacement)) {
    throw new Error("This date no longer fits your schedule. Review the upcoming easy outings.");
  }
  const { week, source, minutes } = preview;
  const workouts = week.workouts.map(run => run !== source ? run : change.kind === "skip" ? { ...run, skipped: true } :
    { ...run, originalDate: run.date, date: change.to, day: weekdays[new Date(change.to).getUTCDay()] })
    .sort((a, b) => a.date.localeCompare(b.date));
  const weeks = state.calendar.weeks.map(w => w !== week ? w : {
    ...week, workouts, totalMinutes: week.totalMinutes - (change.kind === "skip" ? minutes : 0),
  });
  return { ...state.calendar, ...threeDayCommitments(input, weeks) };
}
