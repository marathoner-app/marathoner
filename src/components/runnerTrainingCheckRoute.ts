import { developmentWeekPlanIds } from "../domain/training/developmentWeekIds";
import { fitsFiveDayTrainingStart } from "../domain/training/fiveDayAccountWeek";
import type { UserProfile, PlannedWorkout, CompletedRun } from "../domain/training/types";
import { dateOnlyInTimeZone, type DateOnly } from "../domain/training/dates";

export type RunnerReviewPath = "first-runs" | "two-days" | "return" | "base" | "marathon" | "five-days" | "five-marathon" | "four-days" | "seven-days";

export function runnerReviewPath(profile: UserProfile, planId: string | null, base: boolean, paired: boolean, twoDayAccount: boolean, demo = false): RunnerReviewPath | null {
  if (paired && twoDayAccount) return !planId || planId === developmentWeekPlanIds.twoDay ? "two-days" : null;
  if (demo && !paired && (planId === developmentWeekPlanIds.sevenDay ||
      (!planId && profile.experienceLevel === "consistent" && profile.currentRunningFrequencyDaysPerWeek === 7))) return "seven-days";
  if (!paired && (planId === developmentWeekPlanIds.fourBase || planId === developmentWeekPlanIds.fourMarathon ||
      (!planId && profile.experienceLevel === "consistent" && profile.currentRunningFrequencyDaysPerWeek === 4))) return "four-days";
  if (!paired && planId === developmentWeekPlanIds.threeDay) return "marathon";
  if (!paired && planId === developmentWeekPlanIds.fiveDayMarathon) return "five-marathon";
  if (planId === developmentWeekPlanIds.fiveDay) return "five-days";
  if (planId === developmentWeekPlanIds.learnToRun) return base ? "base" : "first-runs";
  if (planId === developmentWeekPlanIds.twoDay && !paired) return "two-days";
  if (!paired && planId === developmentWeekPlanIds.returning) return "return";
  if (planId) return null;
  if (fitsFiveDayTrainingStart(profile, 24)) return "five-days";
  if (!paired && profile.experienceLevel === "returning") return "return";
  if (!paired && profile.availableTrainingDays?.length === 2) return "two-days";
  if (profile.experienceLevel === "consistent") return null;
  return "first-runs";
}

export function weeklyReviewEvidence(owner: string, planId: string | null, workouts: readonly PlannedWorkout[], runs: readonly CompletedRun[]) {
  const outings = workouts.filter(w => w.userId === owner && w.planId === planId && w.kind !== "rest");
  const linkedMinutes = new Map<DateOnly, number>();
  for (const outing of outings) {
    if (outing.status !== "completed") continue;
    const matches = runs.filter(r => r.userId === owner && r.plannedWorkoutPlanId === planId && r.plannedWorkoutId === outing.id);
    if (matches.length !== 1) continue;
    const run = matches[0];
    if (dateOnlyInTimeZone(new Date(run.startedAt), run.timeZone) === outing.scheduledDate) {
      linkedMinutes.set(outing.scheduledDate, run.duration / 60);
    }
  }
  const lastDate = outings.map(w => w.scheduledDate).sort().at(-1);
  return { linkedMinutes, lastDate };
}
