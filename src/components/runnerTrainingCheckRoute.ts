import { developmentWeekPlanIds } from "../domain/training/developmentWeekIds";
import { fitsFiveDayTrainingStart } from "../domain/training/fiveDayAccountWeek";
import { linkedRun, workoutResult } from "../domain/training/workoutOutcome";
import type { WorkoutAssessment, UserProfile, PlannedWorkout, CompletedRun } from "../domain/training/types";
import { dateOnlyInTimeZone, type DateOnly } from "../domain/training/dates";

export type RunnerReviewPath = "usual" | "first-runs" | "two-days" | "return" | "base" | "marathon" | "five-days" | "five-marathon" | "four-days" | "seven-days";

export function runnerReviewPath(profile: UserProfile, planId: string | null, base: boolean, paired: boolean, twoDayAccount: boolean, fullCalendar = false, usualWeeks = false): RunnerReviewPath | null {
  if (paired && twoDayAccount) return !planId || planId === developmentWeekPlanIds.twoDay ? "two-days" : null;
  if (usualWeeks && !paired && planId === developmentWeekPlanIds.usual) return "usual";
  if (fullCalendar && !paired && (planId === developmentWeekPlanIds.sevenDay ||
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
  if (fullCalendar && !paired && profile.experienceLevel === "consistent") {
    const available = profile.availableTrainingDays?.length ?? 0;
    const count = profile.currentRunningFrequencyDaysPerWeek;
    if (usualWeeks && count && available >= count && profile.currentWeeklyDistance && profile.longestRecentRunDistance &&
        (count === 1 || (count >= 5 && !fitsFiveDayTrainingStart({ ...profile, preferredLongRunDay: "sunday" }, 24)))) {
      return "usual";
    }
    if (profile.currentRunningFrequencyDaysPerWeek === 2 && available >= 2) return "two-days";
    if (profile.currentRunningFrequencyDaysPerWeek === 3 && available >= 3) return "base";
  }
  if (!paired && profile.availableTrainingDays?.length === 2) return "two-days";
  if (profile.experienceLevel === "consistent") return null;
  return "first-runs";
}

export function weeklyReviewEvidence(owner: string, planId: string | null, workouts: readonly PlannedWorkout[], runs: readonly CompletedRun[]) {
  const outings = workouts.filter(w => w.userId === owner && w.planId === planId && w.kind !== "rest");
  const assessments = new Map<DateOnly, WorkoutAssessment | "matched">();
  const linkedMinutes = new Map<DateOnly, number>();
  for (const outing of outings) {
    const run = linkedRun(outing, runs);
    if (!run) continue;
    const result = workoutResult(outing, run, "mile");
    if (result && (run.workoutAssessment || !result.outcome)) {
      assessments.set(outing.scheduledDate, run.workoutAssessment ?? "matched");
    }
    if (dateOnlyInTimeZone(new Date(run.startedAt), run.timeZone) === outing.scheduledDate) {
      linkedMinutes.set(outing.scheduledDate, run.duration / 60);
    }
  }
  const lastDate = outings.map(w => w.scheduledDate).sort().at(-1);
  return { linkedMinutes, lastDate, assessments };
}
