import type { DateOnly } from "./dates.js";
import { createPlannedWorkoutId, createTrainingPlanId } from "./identifiers.js";

export const developmentWeekPlanIds = {
  learnToRun: createTrainingPlanId("development-learn-to-run"),
  fiveDay: createTrainingPlanId("development-five-day"),
};

export const developmentWeekWorkoutId = (date: DateOnly) => createPlannedWorkoutId("outing-" + date);
