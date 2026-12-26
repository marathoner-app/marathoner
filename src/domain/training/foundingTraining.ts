// Both clients must speak the same protocol as the beta's trusted calendar service.
export const foundingTrainingVersion = "founding-training@1";
export type TrainingOperation =
  | "firstRuns" | "base" | "twoDay" | "return" | "threeDay" | "fourDay"
  | "fourToFive" | "fiveDay" | "weeklyCheck" | "nextWeek" | "fiveMarathon"
  | "sevenDay" | "futureGoal";
