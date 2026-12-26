import type { DateOnly } from "./dates.js";
import { createPlannedWorkoutId, createTrainingPlanId } from "./identifiers.js";

export const developmentWeekPlanIds = {
  learnToRun: createTrainingPlanId("development-learn-to-run"),
  threeDay: createTrainingPlanId("development-three-day-marathon"),
  returning: createTrainingPlanId("development-return-week"),
  twoDay: createTrainingPlanId("development-two-day"),
  fourBase: createTrainingPlanId("development-four-day-base"),
  fourMarathon: createTrainingPlanId("development-four-day-marathon"),
  fiveDayMarathon: createTrainingPlanId("development-five-day-marathon"),
  usual: createTrainingPlanId("development-usual-week"),
  sevenDay: createTrainingPlanId("development-seven-day"),
  fiveDay: createTrainingPlanId("development-five-day"),
};

export const developmentWeekWorkoutId = (date: DateOnly) => createPlannedWorkoutId("outing-" + date);

// This specific base calendar always prescribes Tue/Wed/Thu/Sat/Sun.
// Only explicitly scheduled extras have a workout on Monday or Friday.
export function isOptionalFiveDayRun(workout: { planId: string; scheduledDate: DateOnly; kind: string }) {
  if (workout.planId !== developmentWeekPlanIds.fiveDay || workout.kind !== "run") return false;
  const day = new Date(workout.scheduledDate + "T00:00:00Z").getUTCDay();
  return day === 1 || day === 5;
}

export const plannedSkipNotes = "Planned skip. No make-up miles.";
export const threeDaySkipNotes = "Planned skip. No make-up minutes.";
export function isPlannedSkip(workout: { planId: string; status: string; notes?: string }) {
  if (workout.planId === developmentWeekPlanIds.threeDay) return workout.status === "skipped" && workout.notes === threeDaySkipNotes;
  return (workout.planId === developmentWeekPlanIds.fourMarathon || workout.planId === developmentWeekPlanIds.fiveDayMarathon) &&
    workout.status === "skipped" && workout.notes === plannedSkipNotes;
}
