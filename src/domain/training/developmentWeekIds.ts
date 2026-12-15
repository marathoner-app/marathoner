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
  sevenDay: createTrainingPlanId("development-seven-day"),
  fiveDay: createTrainingPlanId("development-five-day"),
};

export const developmentWeekWorkoutId = (date: DateOnly) => createPlannedWorkoutId("outing-" + date);
