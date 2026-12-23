import { calculateTotalDistance, getRunLocalDate } from "./calculations";
import type { DateOnly } from "./dates";
import { isOptionalFiveDayRun, isPlannedSkip } from "./developmentWeekIds";
import { addDays } from "./rehearsalWeekCalendar";
import type { CompletedRun, PlannedWorkout, TrainingPlan } from "./types";
import type { DistanceUnit } from "./units";
import { linkedRun, workoutResult } from "./workoutOutcome";

// Imports are reconciled to a canonical run upstream. Two runs at the same
// time or distance can be distinct, so never merge them by similarity here.
export function uniqueLoggedRuns(records: readonly CompletedRun[]) {
  const latest = new Map<string, CompletedRun>();
  for (const run of records) {
    const key = JSON.stringify([run.userId, run.id]);
    const prior = latest.get(key);
    if (!prior || Date.parse(run.updatedAt) >= Date.parse(prior.updatedAt)) latest.set(key, run);
  }
  return [...latest.values()];
}

export function trainingProgress(
  runs: readonly CompletedRun[],
  today: DateOnly,
  plan: TrainingPlan | null,
  workouts: readonly PlannedWorkout[],
  unit: DistanceUnit,
) {
  const weekday = new Date(today + "T00:00:00Z").getUTCDay();
  const monday = addDays(today, -((weekday + 6) % 7));
  const lastMonday = addDays(monday, -7);
  const recent = runs.flatMap(run => {
    const date = getRunLocalDate(run);
    return date >= lastMonday && date <= today ? [{ date, run }] : [];
  }).sort((a, b) => b.date.localeCompare(a.date) || b.run.startedAt.localeCompare(a.run.startedAt));

  function period(start: DateOnly, end: DateOnly) {
    const records = recent.filter(({ date }) => date >= start && date <= end);
    return { start, end, records, distance: calculateTotalDistance(records.map(item => item.run)) };
  }

  // Activity belongs to its recorded local date. A plan result belongs to
  // its scheduled date, even if the matching run was logged on another day.
  const scheduled = workouts.filter(workout =>
    plan?.status === "active" && workout.planId === plan.id && workout.userId === plan.userId &&
    workout.kind !== "rest" && !isOptionalFiveDayRun(workout) &&
    workout.scheduledDate >= monday && workout.scheduledDate <= today
  ).sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate));

  const outcomes = scheduled.map(workout => {
    const run = linkedRun(workout, runs);
    const result = run && workoutResult(workout, run, unit);
    const label = isPlannedSkip(workout) ? "planned skip"
      : workout.status === "skipped" ? "skipped"
      : result?.outcome === "shortened" ? "shortened"
      : result?.outcome === "as_planned" ? "as planned"
      : "unconfirmed";
    return { workout, run, result, label };
  });
  return {
    current: period(monday, today),
    previous: period(lastMonday, addDays(today, -7)),
    outcomes,
  };
}

export type TrainingProgress = ReturnType<typeof trainingProgress>;
