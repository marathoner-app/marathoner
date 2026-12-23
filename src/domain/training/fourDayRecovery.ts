import { createDateOnly, dateOnlyInTimeZone, type DateOnly } from "./dates.js";
import { developmentWeekPlanIds as ids, developmentWeekWorkoutId } from "./developmentWeekIds.js";
import { restoreFourDayCalendar, type SavedFourDayPlan } from "./fourDayAccountPlan.js";
import type { FourDayWeek, FourRuns } from "./fourDayCalendar.js";
import { datedWeek, type FourDayDateChange } from "./fourDayDateChange.js";
import { addDays } from "./rehearsalWeekCalendar.js";
import type { CompletedRun, PlannedWorkout } from "./types.js";
import { milesToMeters } from "./units.js";
import { workoutResult } from "./workoutOutcome.js";

export interface FourDayHold {
  kind: "hold";
  version: 1;
  weekNumber: number;
  miles: FourRuns;
}

export type RecoveryReview =
  | { kind: "missing"; dates: DateOnly[] }
  | { kind: "steady" }
  | { kind: "offer"; dates: DateOnly[]; decision: FourDayHold };

export function isFourDayHold(value: unknown): value is FourDayHold {
  return !!value && typeof value === "object" && Object.keys(value).length === 4 &&
    "kind" in value && value.kind === "hold" && "version" in value && value.version === 1 &&
    "weekNumber" in value && Number.isSafeInteger(value.weekNumber) &&
    "miles" in value && Array.isArray(value.miles) && value.miles.length === 4 &&
    Array.from(value.miles).every(m => typeof m === "number" && Number.isSafeInteger(m) && m > 0);
}

// All eight authored calendars have a cutback every fourth week through
// week 16, peak in week 17 and then taper. Never replace an easier week.
function eligible(source: FourDayWeek, target: FourDayWeek, race: DateOnly) {
  return target.number <= 17 && target.number % 4 !== 0 && !target.race &&
    source.dates[3] <= addDays(race, -35);
}

function cap(source: FourDayWeek, target: FourDayWeek, changes: readonly FourDayDateChange[]): FourRuns {
  const slots = datedWeek(target, changes);
  const miles = (i: number) => slots[i].skipped ? target.miles[i] : Math.min(source.miles[i], target.miles[i]);
  return [miles(0), miles(1), miles(2), miles(3)];
}

// Keep accepted holds separate from availability edits, which cannot change
// Sunday. Replay saved numbers, never infer a new decision from edited logs.
export function recoveryCalendar(plan: SavedFourDayPlan, holds: readonly FourDayHold[] = [],
  changes: readonly FourDayDateChange[] = []) {
  const calendar = restoreFourDayCalendar(plan);
  const weeks = [...calendar.weeks];
  let last = 1;
  for (const hold of holds) {
    const target = weeks[hold.weekNumber - 1];
    const source = weeks[hold.weekNumber - 2];
    if (!source || !target || hold.weekNumber <= last || !eligible(source, target, createDateOnly(plan.raceDate)) ||
        datedWeek(source, changes).some(run => run.skipped)) throw new Error("Invalid recovery week.");
    const limits = cap(source, target, changes);
    // A planned skip can have been approved before or after the hold.
    if (!hold.miles.some((m, i) => m < target.miles[i]) ||
        hold.miles.some((m, i) => m !== limits[i] && m !== Math.min(source.miles[i], target.miles[i]))) {
      throw new Error("Invalid recovery targets.");
    }
    weeks[hold.weekNumber - 1] = { ...target, miles: hold.miles };
    last = hold.weekNumber;
  }
  return { ...calendar, weeks };
}

// The personal four-day rehearsal applies the provisional hold only between
// finishing Sunday and starting Tuesday. The completed week must itself
// supply the latest four linked runs. Never fill a rating gap from older runs.
export function reviewFourDayRecovery(plan: SavedFourDayPlan, holds: readonly FourDayHold[],
  changes: readonly FourDayDateChange[], today: DateOnly, owner: string,
  workouts: readonly (PlannedWorkout | null)[], runs: readonly CompletedRun[]): RecoveryReview | null {
  const { weeks } = recoveryCalendar(plan, holds, changes);
  const index = weeks.findIndex(w => w.dates[3] === today || w.dates[3] === addDays(today, -1));
  const source = weeks[index];
  const target = weeks[index + 1];
  if (!source || !target || holds.some(h => h.weekNumber === target.number) ||
      !eligible(source, target, createDateOnly(plan.raceDate)) || addDays(today, 35) > plan.raceDate) return null;
  const monday = addDays(createDateOnly(source.dates[0]), -1);
  const scheduled = workouts.filter(w => w && w.scheduledDate >= monday && w.scheduledDate <= source.dates[3]);
  if (scheduled.length !== 4) return null;
  const miles = cap(source, target, changes);
  if (miles.every((m, i) => m === target.miles[i])) return null;
  const recent = runs.filter(r => r.userId === owner && r.plannedWorkoutPlanId === ids.fourMarathon &&
    r.plannedWorkoutId && dateOnlyInTimeZone(new Date(r.startedAt), r.timeZone) >= addDays(today, -13))
    .sort((a, b) => b.startedAt.localeCompare(a.startedAt)).slice(0, 4);
  const missing: DateOnly[] = [];
  const hard: DateOnly[] = [];
  for (const [i, slot] of datedWeek(source, changes).entries()) {
    const id = developmentWeekWorkoutId(slot.originalDate);
    const workout = scheduled.find(w => w?.id === id);
    const run = recent.find(r => r.plannedWorkoutId === id);
    if (slot.skipped || !workout || workout.userId !== owner || workout.planId !== ids.fourMarathon ||
        workout.status !== "completed" || workout.kind !== "run" || workout.phase !== "marathon_training" ||
        workout.purpose !== (i === 3 ? "long" : "easy") || workout.scheduledDate !== slot.date ||
        workout.targetDistance !== milesToMeters(slot.miles) || workout.targetDuration !== undefined ||
        !run || run.unusualPain || dateOnlyInTimeZone(new Date(run.startedAt), run.timeZone) !== slot.date ||
        runs.filter(r => r.plannedWorkoutPlanId === ids.fourMarathon && r.plannedWorkoutId === id).length !== 1 ||
        workoutResult(workout, run, "mile")?.outcome !== "as_planned") return null;
    if (!run.perceivedEffort) missing.push(slot.date);
    if (run.perceivedEffort === "harder_than_expected" || run.perceivedEffort === "much_harder_than_expected") hard.push(slot.date);
  }
  if (missing.length) return { kind: "missing", dates: missing };
  if (hard.length < 2) return { kind: "steady" };
  return { kind: "offer", dates: hard, decision: { kind: "hold", version: 1, weekNumber: target.number, miles } };
}
