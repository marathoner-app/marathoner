import type { RunWorkout, WalkRunWorkout } from "./types.js";
import { threeDaySkipNotes } from "./developmentWeekIds.js";
import type { BaseBlockState } from "./baseBlock.js";
import type { DateOnly } from "./dates.js";
import { addDays } from "./rehearsalWeekCalendar.js";
import { evaluateThreeDayCalendar, type ThreeDayCalendarInput } from "./threeDayCalendar.js";
import type { SavedThreeDayCalendar } from "./threeDayCalendarAccount.js";
import { replayThreeDayTraining } from "./threeDayTrainingCheck.js";
import { createDistanceMeters, createDurationSeconds } from "./units.js";

// Keep the runner on base training while another entire base week still fits.
export function personalCalendarHold(block: BaseBlockState, input: ThreeDayCalendarInput, today: DateOnly) {
  return threeDayStartHold(block.week.workouts[2].date, input, today);
}

export function threeDayStartHold(last: DateOnly, input: ThreeDayCalendarInput, today: DateOnly) {
  if (today < last) return "Finish your current base week before switching plans.";
  const first = evaluateThreeDayCalendar(input).weeks[0]?.workouts[0]?.date;
  if (!first) return "Check the dates of the opening week.";
  if (first <= addDays(last, 1)) return "Leave a recovery day between your last base outing and the first marathon workout.";
  if (Date.parse(first) - Date.parse(input.earliestStartDate) >= 7 * 86_400_000) {
    return "There’s still time for another base week. Keep your current plan and check the race date again at your next Training Check.";
  }
  return null;
}

type CalendarOuting = { date: DateOnly; originalDate?: DateOnly; skipped?: boolean; notes: string } & (
  Pick<RunWorkout, "kind" | "purpose" | "targetDistance" | "targetDuration"> |
  Pick<WalkRunWorkout, "kind" | "targetDuration"> & { targetDistance?: never }
);

/** The save and the client waiting for calendar delivery must agree down to the second. */
export function personalThreeDayOutings(saved: SavedThreeDayCalendar): CalendarOuting[] {
  const { calendar } = replayThreeDayTraining(saved.input, saved.trainingChecks ?? []);
  const rhythm = saved.mode.kind === "run_walk"
    ? `Run ${saved.mode.runSeconds} seconds, then walk ${saved.mode.walkSeconds} seconds. Repeat at an easy effort.`
    : "Run at an easy effort.";
  return calendar.weeks.flatMap(week => week.workouts.map(run => {
    const date = run.date;
    const slot = { date, ...(run.originalDate && { originalDate: run.originalDate }), ...(run.skipped && { skipped: true }) };
    if (run.role === "race") return {
      ...slot, kind: "run" as const, purpose: "race" as const, targetDistance: createDistanceMeters(42_195),
      notes: "Marathon. " + rhythm,
    };
    const targetDuration = createDurationSeconds(Math.round(run.minutes! * 60));
    const notes = run.skipped ? threeDaySkipNotes : (run.role === "long" ? "Longer day. " : "") + rhythm +
      (run.measured ? " Record distance and elapsed time including walks and stops for your cutoff comparison." : "");
    return saved.mode.kind === "run_walk"
      ? { ...slot, kind: "walk_run" as const, targetDuration, notes }
      : { ...slot, kind: "run" as const, purpose: run.role === "long" ? "long" as const : "easy" as const, targetDuration, notes };
  }));
}
