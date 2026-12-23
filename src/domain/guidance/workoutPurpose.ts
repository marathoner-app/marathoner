import type { ClosedBetaProvisionalMethodologyManifest } from "../methodology/closedBetaProvisionalMethodology";
import { developmentWeekPlanIds, isOptionalFiveDayRun } from "../training/developmentWeekIds";
import { fiveDayWeekPhase } from "../training/fiveDayMarathonCalendar";
import { threeDayWeekPhase } from "../training/threeDayCalendar";
import type { PlannedWorkout, RunPurpose, TrainingPlan } from "../training/types";
import type { ClosedBetaGuidanceResult } from "./closedBetaGuidance";

// Calendar descriptions do not replay the separately dismissible guidance card.
export function workoutPurposeAvailable(
  manifest: ClosedBetaProvisionalMethodologyManifest | null,
  result: ClosedBetaGuidanceResult | null,
): boolean {
  const guidance = manifest?.artifacts.find(item => item.kind === "guidance");
  if (manifest?.publicationState !== "closed_beta_only" || manifest.firebaseEnvironment !== "beta" ||
      manifest.reviewState !== "provisional_unreviewed" || guidance?.status !== "active" ||
      guidance.version !== "beta-guidance@0.1.0-draft") return false;
  if (result?.status === "none") return result.reason === "suppressed";
  return result?.status === "available" && result.presentation.kind === "guidance" &&
    result.presentation.artifactVersion === guidance.version;
}

const purposeText: Record<RunPurpose, string> = {
  easy: "This run adds to your weekly distance at an easy effort.",
  recovery: "This lighter run gives you time to recover between more demanding outings.",
  long: "This is your endurance run, a chance to practice spending more time on your feet.",
  tempo: "This run helps you practice holding a faster pace for longer.",
  intervals: "Short faster stretches with easy running in between give you practice changing pace.",
  race: "This is the event your training has been building toward.",
};

export type ExplainWorkout = (workout: PlannedWorkout) => string | null;

const weekInMilliseconds = 7 * 86_400_000;
function weekOf(plan: TrainingPlan, workout: PlannedWorkout) {
  return 1 + Math.floor((Date.parse(workout.scheduledDate) - Date.parse(plan.startDate)) / weekInMilliseconds);
}

export function workoutPurpose(
  plan: TrainingPlan | null,
  workouts: readonly PlannedWorkout[],
  workout: PlannedWorkout,
): string | null {
  if (!plan || plan.status !== "active" || workout.userId !== plan.userId || workout.planId !== plan.id) return null;
  const end = plan.endDate ?? plan.targetRaceDate;
  if (workout.scheduledDate < plan.startDate || (end && workout.scheduledDate > end)) return null;
  if (workout.kind === "rest") return "A day without a scheduled run gives you a break between outings.";
  if (workout.kind !== "run" && workout.kind !== "walk_run") return null;
  if (isOptionalFiveDayRun(workout)) return "Extra easy miles if you want them. Skipping this run still leaves all five planned runs in place.";
  if (workout.kind === "run" && workout.purpose !== "easy" && workout.purpose !== "long") {
    return Object.prototype.hasOwnProperty.call(purposeText, workout.purpose) ? purposeText[workout.purpose] : null;
  }

  const week = weekOf(plan, workout);
  const phase = plan.id === developmentWeekPlanIds.threeDay ? threeDayWeekPhase(week)
    : plan.id === developmentWeekPlanIds.fiveDayMarathon ? fiveDayWeekPhase(week) : undefined;
  if ((plan.id === developmentWeekPlanIds.threeDay || plan.id === developmentWeekPlanIds.fiveDayMarathon) &&
      phase === undefined) return null;
  const lighter = workout.phase === "recovery" || phase === "lighter" || phase === "recovery";
  const taper = phase === "taper" || phase === "race";
  if (workout.kind === "walk_run") {
    if (lighter) return "The walk breaks stay in place while this lighter week eases the workload.";
    if (taper) return "This outing keeps your run/walk rhythm familiar as race day approaches.";
    return workout.phase === "learn_to_run"
      ? "The walking breaks give you a breather between short stretches of running."
      : "This outing builds time on your feet with planned walking breaks.";
  }

  if (workout.purpose === "long") {
    if (lighter) return "This lighter week keeps your long-run day in place while giving you time to recover.";
    if (taper) return "Your long run gets shorter as the plan eases back for race day.";
    const previous = workouts.find(item => item.planId === plan.id && item.userId === plan.userId &&
      item.kind === "run" && item.purpose === "long" && weekOf(plan, item) === week - 1);
    if (previous?.kind === "run" && previous.targetDistance && workout.targetDistance &&
        previous.targetDistance > workout.targetDistance) {
      return "This week keeps your long-run routine with less distance than last week’s scheduled long run.";
    }
    return purposeText.long;
  }
  if (lighter) return "This easy outing keeps your running routine going during a lighter week.";
  if (taper) return "This easy outing keeps your routine familiar as the plan eases back for race day.";
  if (plan.id === developmentWeekPlanIds.returning) return "This easy run helps you settle back into your routine after time away.";
  if (workout.phase === "base_building") return "This easy run builds a routine you can repeat from week to week.";
  return workout.targetDistance ? purposeText.easy : "This outing adds time on your feet at an easy effort.";
}
