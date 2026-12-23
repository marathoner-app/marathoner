import type { TrainingPlan, PlannedWorkout, CompletedRun, Shoe, UserProfile } from "./types.js";
import { isHeartRateBpm } from "./units.js";

export const COMPLETED_RUN_NOTES_MAX_LENGTH = 500;
export const PLANNED_WORKOUT_NOTES_MAX_LENGTH = 500;
export const SHOE_NAME_MAX_LENGTH = 120;
export const TRAINING_PLAN_NAME_MAX_LENGTH = 120;
export const USER_PROFILE_DISPLAY_NAME_MAX_LENGTH = 120;
export const USER_PROFILE_SCHEDULE_CONSTRAINTS_MAX_LENGTH = 500;

export interface ValidationIssue {
  readonly field: string;
  readonly message: string;
}

function validateText(value: string | undefined, field: string, required: boolean): ValidationIssue[] {
  if (value === undefined) {
    return required ? [{ field, message: `${field} is required.` }] : [];
  }

  if (value.trim().length === 0) {
    return [{ field, message: `${field} cannot be blank.` }];
  }

  return [];
}

function validateTimestamps(entity: { createdAt: string; updatedAt: string }): ValidationIssue[] {
  if (entity.updatedAt < entity.createdAt) {
    return [{ field: "updatedAt", message: "updatedAt cannot be earlier than createdAt." }];
  }

  return [];
}

export function validateUserProfile(profile: UserProfile): ValidationIssue[] {
  const issues = [
    ...validateText(profile.displayName, "displayName", false),
    ...validateText(profile.scheduleConstraints, "scheduleConstraints", false),
    ...validateTimestamps(profile),
  ];

  if (
    profile.displayName !== undefined &&
    profile.displayName.length > USER_PROFILE_DISPLAY_NAME_MAX_LENGTH
  ) {
    issues.push({
      field: "displayName",
      message: `Display name cannot exceed ${USER_PROFILE_DISPLAY_NAME_MAX_LENGTH} characters.`,
    });
  }

  if (
    profile.scheduleConstraints !== undefined &&
    profile.scheduleConstraints.length >
      USER_PROFILE_SCHEDULE_CONSTRAINTS_MAX_LENGTH
  ) {
    issues.push({
      field: "scheduleConstraints",
      message: `Schedule constraints cannot exceed ${USER_PROFILE_SCHEDULE_CONSTRAINTS_MAX_LENGTH} characters.`,
    });
  }

  if (
    profile.targetRace?.kind === "window" &&
    profile.targetRace.endDate < profile.targetRace.startDate
  ) {
    issues.push({
      field: "targetRace.endDate",
      message: "Target race window cannot end before it starts.",
    });
  }

  if (
    profile.currentRunningFrequencyDaysPerWeek !== undefined &&
    (!Number.isSafeInteger(profile.currentRunningFrequencyDaysPerWeek) ||
      profile.currentRunningFrequencyDaysPerWeek < 0 ||
      profile.currentRunningFrequencyDaysPerWeek > 7)
  ) {
    issues.push({
      field: "currentRunningFrequencyDaysPerWeek",
      message: "Current running frequency must be a whole number from 0 through 7.",
    });
  }

  if (
    profile.consistentRunningWeeks !== undefined &&
    (!Number.isSafeInteger(profile.consistentRunningWeeks) ||
      profile.consistentRunningWeeks < 0)
  ) {
    issues.push({
      field: "consistentRunningWeeks",
      message: "Consistent running duration must be a non-negative whole number of weeks.",
    });
  }

  if (profile.recentPerformance !== undefined) {
    if (profile.recentPerformance.distance <= 0) {
      issues.push({
        field: "recentPerformance.distance",
        message: "Recent performance distance must be positive.",
      });
    }

    if (profile.recentPerformance.duration <= 0) {
      issues.push({
        field: "recentPerformance.duration",
        message: "Recent performance duration must be positive.",
      });
    }
  }

  if (profile.availableTrainingDays !== undefined) {
    const uniqueDays = new Set(profile.availableTrainingDays);

    if (uniqueDays.size !== profile.availableTrainingDays.length) {
      issues.push({
        field: "availableTrainingDays",
        message: "Available training days cannot contain duplicates.",
      });
    }

    if (
      profile.preferredLongRunDay !== undefined &&
      !uniqueDays.has(profile.preferredLongRunDay)
    ) {
      issues.push({
        field: "preferredLongRunDay",
        message: "Preferred long-run day must be one of the available training days.",
      });
    }
  }

  return issues;
}

export function validateTrainingPlan(plan: TrainingPlan): ValidationIssue[] {
  const issues = [
    ...validateText(plan.name, "name", true),
    ...validateTimestamps(plan),
  ];

  if (plan.name.length > TRAINING_PLAN_NAME_MAX_LENGTH) {
    issues.push({
      field: "name",
      message: `Plan name cannot exceed ${TRAINING_PLAN_NAME_MAX_LENGTH} characters.`,
    });
  }

  if (plan.targetRaceDate !== undefined && plan.targetRaceDate < plan.startDate) {
    issues.push({ field: "targetRaceDate", message: "Target race date cannot precede plan start date." });
  }

  if (plan.targetRaceDate === undefined && (plan.endDate === undefined || plan.endDate < plan.startDate)) {
    issues.push({ field: "endDate", message: "A plan without a race date needs an end date on or after its start." });
  } else if (plan.targetRaceDate !== undefined && plan.endDate !== undefined && plan.endDate < plan.targetRaceDate) {
    issues.push({ field: "endDate", message: "Plan end date cannot precede target race date." });
  }

  return issues;
}

export function validatePlannedWorkout(workout: PlannedWorkout): ValidationIssue[] {
  const issues = [
    ...validateText(workout.notes, "notes", false),
    ...validateTimestamps(workout),
  ];

  if (
    workout.notes !== undefined &&
    workout.notes.length > PLANNED_WORKOUT_NOTES_MAX_LENGTH
  ) {
    issues.push({
      field: "notes",
      message: `Workout notes cannot exceed ${PLANNED_WORKOUT_NOTES_MAX_LENGTH} characters.`,
    });
  }

  if (workout.kind !== "rest") {
    const hasPositiveDistance = workout.targetDistance !== undefined && workout.targetDistance > 0;
    const hasPositiveDuration = workout.targetDuration !== undefined && workout.targetDuration > 0;

    if (!hasPositiveDistance && !hasPositiveDuration) {
      issues.push({
        field: "targetDistance",
        message: "A run or walk-run workout needs a positive target distance or duration.",
      });
    }
  }

  return issues;
}

export function validateWorkoutForPlan(
  workout: PlannedWorkout,
  plan: TrainingPlan,
): ValidationIssue[] {
  const issues: ValidationIssue[] = [];

  if (workout.planId !== plan.id) {
    issues.push({ field: "planId", message: "Workout must reference the supplied training plan." });
  }

  if (workout.userId !== plan.userId) {
    issues.push({ field: "userId", message: "Workout and plan must belong to the same user." });
  }

  const endDate = plan.endDate ?? plan.targetRaceDate;
  if (endDate === undefined || workout.scheduledDate < plan.startDate || workout.scheduledDate > endDate) {
    issues.push({
      field: "scheduledDate",
      message: "Workout date must fall within the training plan date range.",
    });
  }

  return issues;
}

export function validateCompletedRun(run: CompletedRun): ValidationIssue[] {
  const issues = [
    ...validateText(run.notes, "notes", false),
    ...validateTimestamps(run),
  ];

  if (run.workoutAssessment !== undefined && (!run.plannedWorkoutId || !run.plannedWorkoutPlanId ||
    !["as_planned", "shortened"].includes(run.workoutAssessment))) {
    issues.push({ field: "workoutAssessment", message: "Assess only a matched workout." });
  }

  if (run.distance <= 0) {
    issues.push({ field: "distance", message: "Completed run distance must be positive." });
  }

  if (run.duration <= 0) {
    issues.push({ field: "duration", message: "Completed run duration must be positive." });
  }

  if (
    run.averageHeartRateBpm !== undefined &&
    !isHeartRateBpm(run.averageHeartRateBpm)
  ) {
    issues.push({
      field: "averageHeartRateBpm",
      message: "Average heart rate must be from 20 through 300 bpm.",
    });
  }

  if (
    run.maximumHeartRateBpm !== undefined &&
    !isHeartRateBpm(run.maximumHeartRateBpm)
  ) {
    issues.push({
      field: "maximumHeartRateBpm",
      message: "Maximum heart rate must be from 20 through 300 bpm.",
    });
  }

  if (
    run.averageHeartRateBpm !== undefined &&
    run.maximumHeartRateBpm !== undefined &&
    run.maximumHeartRateBpm < run.averageHeartRateBpm
  ) {
    issues.push({
      field: "maximumHeartRateBpm",
      message: "Maximum heart rate cannot be lower than average heart rate.",
    });
  }

  if (
    run.notes !== undefined &&
    run.notes.length > COMPLETED_RUN_NOTES_MAX_LENGTH
  ) {
    issues.push({
      field: "notes",
      message: `Run notes cannot exceed ${COMPLETED_RUN_NOTES_MAX_LENGTH} characters.`,
    });
  }

  const hasPlannedWorkoutPlan = run.plannedWorkoutPlanId !== undefined;
  const hasPlannedWorkout = run.plannedWorkoutId !== undefined;

  if (hasPlannedWorkoutPlan !== hasPlannedWorkout) {
    issues.push({
      field: "plannedWorkoutId",
      message: "A planned workout association needs both its plan ID and workout ID.",
    });
  }

  const hasImportProvider = run.importProvider !== undefined;
  const hasReportedOrigin = run.reportedOrigin !== undefined;
  if (hasImportProvider !== hasReportedOrigin) {
    issues.push({
      field: "importProvider",
      message: "Imported-run provenance needs both provider and reported origin.",
    });
  }

  return issues;
}

export function validateShoe(shoe: Shoe): ValidationIssue[] {
  const issues = [
    ...validateText(shoe.name, "name", true),
    ...validateTimestamps(shoe),
  ];

  if (shoe.name.length > SHOE_NAME_MAX_LENGTH) {
    issues.push({
      field: "name",
      message: `Shoe name cannot exceed ${SHOE_NAME_MAX_LENGTH} characters.`,
    });
  }

  if (shoe.status === "retired" && shoe.retiredOn === undefined) {
    issues.push({ field: "retiredOn", message: "A retired shoe needs a retirement date." });
  }

  if (shoe.status === "active" && shoe.retiredOn !== undefined) {
    issues.push({ field: "retiredOn", message: "An active shoe cannot have a retirement date." });
  }

  return issues;
}
