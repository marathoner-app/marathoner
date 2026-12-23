import { formatTrainingMinutes } from "./trainingMinutes.js";
import { isOptionalFiveDayRun, isPlannedSkip } from "./developmentWeekIds.js";
import type { CompletedRun, PlannedWorkout, WorkoutAssessment } from "./types.js";
import { METERS_PER_MILE, type DistanceUnit } from "./units.js";

// A correction to the log retains the runner's answer. A new match starts fresh.
export function assessmentForMatch(prior: CompletedRun, planId?: string | null, workoutId?: string | null,
  answer?: WorkoutAssessment): WorkoutAssessment | undefined {
  if (!planId || !workoutId || prior.plannedWorkoutPlanId !== planId || prior.plannedWorkoutId !== workoutId) return undefined;
  return answer ?? prior.workoutAssessment;
}

export function linkedRun(workout: PlannedWorkout, runs: readonly CompletedRun[]) {
  if (workout.status !== "completed" || workout.kind === "rest") return;
  const matches = runs.filter(run => run.userId === workout.userId &&
    run.plannedWorkoutPlanId === workout.planId && run.plannedWorkoutId === workout.id);
  return matches.length === 1 ? matches[0] : undefined;
}

export const assessmentLabels = { as_planned: "As planned", shortened: "Shortened" } as const;

// A gap prompts a question, never an automatic downgrade. Either supported target counts.
export function workoutResult(workout: PlannedWorkout, run: CompletedRun, unit: DistanceUnit) {
  if (workout.kind === "rest" || isOptionalFiveDayRun(workout)) return;
  const parts: string[] = [];
  const miles = unit === "mile";
  const distance = (meters: number) => Number((meters / (miles ? METERS_PER_MILE : 1000)).toFixed(2));
  const minutes = (seconds: number) => formatTrainingMinutes(seconds / 60);
  let met = false;
  if (workout.targetDistance) {
    parts.push(`${distance(run.distance)} of ${distance(workout.targetDistance)} ${miles ? "mi" : "km"}`);
    met = Math.round(run.distance / METERS_PER_MILE * 100) >= Math.round(workout.targetDistance / METERS_PER_MILE * 100);
  }
  if (workout.targetDuration) {
    parts.push(`${minutes(run.duration)} of ${minutes(workout.targetDuration)} min`);
    met ||= run.duration >= workout.targetDuration;
  }
  if (!parts.length) return;
  const outcome = run.workoutAssessment ?? (met ? "as_planned" : undefined);
  return { outcome, label: run.workoutAssessment ? assessmentLabels[run.workoutAssessment] : met ? "Completed" : "Matched", comparison: parts.join(" · ") };
}

export function weekOutcomes(workouts: readonly PlannedWorkout[], runs: readonly CompletedRun[], unit: DistanceUnit) {
  const counts = { "as planned": 0, shortened: 0, matched: 0, "planned skip": 0, skipped: 0, "no report": 0 };
  for (const workout of workouts) {
    if (workout.kind === "rest" || isOptionalFiveDayRun(workout)) continue;
    const run = linkedRun(workout, runs);
    const outcome = run && workoutResult(workout, run, unit)?.outcome;
    if (isPlannedSkip(workout)) counts["planned skip"]++;
    else if (workout.status === "skipped") counts.skipped++;
    else if (outcome === "shortened") counts.shortened++;
    else if (outcome === "as_planned") counts["as planned"]++;
    else if (workout.status === "completed") counts.matched++;
    else counts["no report"]++;
  }
  return Object.entries(counts).filter(([, count]) => count).map(([name, count]) => count + " " + name).join(", ");
}
