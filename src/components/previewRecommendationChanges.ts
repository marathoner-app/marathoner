import type { RecommendationEvidenceV2 } from "../domain/recommendations";
import {
  ADAPTATION_PLAN_PROJECTION_INPUT_SCHEMA_VERSION,
  projectAdaptationPlan,
  type AdaptationWorkoutTargetV1,
} from "../domain/training/adaptationPlanProjection";
import { projectionWorkouts } from "../domain/training/adaptationTrainingProjection";
import type { TrainingDataContextValue } from "../training/TrainingDataContext";
import { formatDate, formatDistance, formatDuration } from "./workoutFormatting";

type CalendarSnapshot = Pick<TrainingDataContextValue,
  "status" | "activePlanState" | "plans" | "workouts" | "profile"
>;

// Use the saved adjustment and the same projection as Apply. Never infer
// a change from the explanation or offer a choice against a stale calendar.
export function previewRecommendationChanges(
  evidence: RecommendationEvidenceV2,
  { status, activePlanState, plans, workouts, profile }: CalendarSnapshot,
): readonly string[] | null {
  const plan = plans.find(item => item.id === evidence.evaluatedPlanId);
  if (
    status !== "current" ||
    !plan?.targetRaceDate ||
    plan.status !== "active" ||
    activePlanState?.activePlanId !== plan.id ||
    activePlanState.userId !== plan.userId ||
    activePlanState.activePlanRevision !== evidence.evaluationInput.activePlanRevision ||
    evidence.planAdjustment.action !== evidence.evaluationResult.action
  ) return null;

  const projection = projectAdaptationPlan({
    schemaVersion: ADAPTATION_PLAN_PROJECTION_INPUT_SCHEMA_VERSION,
    planId: plan.id,
    activePlanRevision: activePlanState.activePlanRevision,
    evaluatedPlanRevision: evidence.evaluationInput.evaluatedPlanRevision,
    targetRaceDate: plan.targetRaceDate,
    workouts: projectionWorkouts(plan, workouts),
    adjustment: evidence.planAdjustment,
  });

  const expectedStatus = projection.action === "reschedule" ? "skipped" : "planned";
  if (projection.changes.some(({ workoutId }) =>
    workouts.find(w => w.id === workoutId && w.planId === plan.id)?.status !== expectedStatus
  )) return null;

  const target = (value: AdaptationWorkoutTargetV1) => value.kind === "duration"
    ? formatDuration(value.duration)
    : formatDistance(value.distance, profile?.preferredDistanceUnit ?? "mile");

  return [...projection.changes]
    .sort((a, b) => a.before.scheduledDate.localeCompare(b.before.scheduledDate))
    .map(({ before, after }) => {
      const date = formatDate(before.scheduledDate);
      if (before.scheduledDate !== after.scheduledDate) {
        return `${date} to ${formatDate(after.scheduledDate)} · ${target(before.target)} unchanged`;
      }
      const from = target(before.target);
      const to = target(after.target);
      if (from === to && before.target.kind === "distance" && after.target.kind === "distance") {
        return `${date} · ${before.target.distance} m to ${after.target.distance} m`;
      }
      return `${date} · ${from} to ${to}`;
    });
}
