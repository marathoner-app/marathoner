import { developmentWeekPlanIds, isOptionalFiveDayRun } from "./developmentWeekIds.js";
import { createDateOnly, type DateOnly, type IanaTimeZone } from "./dates.js";
import type { PlannedWorkout, TrainingPlan } from "./types.js";

function dateOnlyInTimeZone(
  timeZone: IanaTimeZone,
  instant: Date,
): DateOnly {
  if (Number.isNaN(instant.getTime())) {
    throw new Error("The current instant must be a valid date.");
  }

  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(instant);
  const value = Object.fromEntries(
    parts
      .filter(({ type }) => type === "year" || type === "month" || type === "day")
      .map(({ type, value: partValue }) => [type, partValue]),
  );

  return createDateOnly(`${value.year}-${value.month}-${value.day}`);
}

function upcomingWorkouts(
  plan: TrainingPlan | null,
  workouts: readonly PlannedWorkout[],
  timeZone: IanaTimeZone,
  instant = new Date(),
): PlannedWorkout[] {
  if (plan === null || plan.status !== "active" || plan.raceOutcome !== undefined) {
    return [];
  }

  const currentDate = dateOnlyInTimeZone(timeZone, instant);

  return workouts
    .filter(
      (workout) =>
        workout.planId === plan.id &&
        workout.userId === plan.userId &&
        workout.status === "planned" &&
        workout.scheduledDate >= currentDate,
    )
    .sort(
      (left, right) =>
        left.scheduledDate.localeCompare(right.scheduledDate) ||
        left.id.localeCompare(right.id),
    );
}

export function selectNextPlannedWorkout(
  plan: TrainingPlan | null,
  workouts: readonly PlannedWorkout[],
  timeZone: IanaTimeZone,
  instant = new Date(),
): PlannedWorkout | null {
  const upcoming = upcomingWorkouts(plan, workouts, timeZone, instant);
  if (plan?.endDate && (plan.id === developmentWeekPlanIds.learnToRun || plan.id === developmentWeekPlanIds.usual)) {
    // Each approval publishes exactly seven calendar days, even for a midweek
    // start. An earlier self-report does not create a Track run or change Plan.
    const end = Date.parse(plan.endDate);
    const startedBase = workouts.some(run => run.userId === plan.userId && run.planId === plan.id &&
      run.phase === "base_building");
    return upcoming.find(run => {
      const offset = end - Date.parse(run.scheduledDate);
      return offset >= 0 && offset < 7 * 86_400_000 && (!startedBase || run.phase === "base_building");
    }) ?? null;
  }
  return upcoming.find(run => !isOptionalFiveDayRun(run)) ?? null;
}

export function selectUpcomingOptionalRuns(
  plan: TrainingPlan | null,
  workouts: readonly PlannedWorkout[],
  timeZone: IanaTimeZone,
  instant = new Date(),
): PlannedWorkout[] {
  return upcomingWorkouts(plan, workouts, timeZone, instant).filter(isOptionalFiveDayRun);
}
