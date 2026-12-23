import { workoutPurpose } from "../../src/domain/guidance/workoutPurpose";
import { createRoot } from "react-dom/client";
import "../../src/index.css";
import Calendar from "../../src/components/Calendar";
import TrainingFixtureShell from "./TrainingFixtureShell";
import {
  createDateOnly,
  createDistanceMeters,
  createDurationSeconds,
  createPlannedWorkoutId,
  createTrainingPlanId,
  createUserId,
  createUtcDateTime,
  type PlannedWorkout,
  type TrainingPlan,
} from "../../src/domain/training";

const userId = createUserId("viewport-runner");
const planId = createTrainingPlanId("viewport-plan");
const timestamp = createUtcDateTime("2026-10-26T12:00:00Z");
const plan: TrainingPlan = {
  id: planId,
  userId,
  name: "First Marathon Journey",
  startDate: createDateOnly("2026-10-26"),
  targetRaceDate: createDateOnly("2026-11-15"),
  status: "active",
  createdAt: timestamp,
  updatedAt: timestamp,
};

const workouts: PlannedWorkout[] = [
  {
    id: createPlannedWorkoutId("viewport-easy"),
    userId,
    planId,
    scheduledDate: createDateOnly("2026-10-27"),
    phase: "base_building",
    status: "completed",
    kind: "run",
    purpose: "easy",
    targetDistance: createDistanceMeters(5_000),
    createdAt: timestamp,
    updatedAt: timestamp,
  },
  {
    id: createPlannedWorkoutId("viewport-tempo"),
    userId,
    planId,
    scheduledDate: createDateOnly("2026-10-29"),
    phase: "base_building",
    status: "planned",
    kind: "run",
    purpose: "tempo",
    targetDistance: createDistanceMeters(8_000),
    targetDuration: createDurationSeconds(2_700),
    notes:
      "Keep the opening miles controlled, then settle into a comfortably hard effort.",
    createdAt: timestamp,
    updatedAt: timestamp,
  },
  {
    id: createPlannedWorkoutId("viewport-rest"),
    userId,
    planId,
    scheduledDate: createDateOnly("2026-10-30"),
    phase: "base_building",
    status: "planned",
    kind: "rest",
    createdAt: timestamp,
    updatedAt: timestamp,
  },
  {
    id: createPlannedWorkoutId("viewport-long"),
    userId,
    planId,
    scheduledDate: createDateOnly("2026-11-08"),
    phase: "marathon_training",
    status: "planned",
    kind: "run",
    purpose: "long",
    targetDistance: createDistanceMeters(16_093),
    createdAt: timestamp,
    updatedAt: timestamp,
  },
];

const root = document.querySelector("#root");
if (root === null) throw new Error("Plan viewport fixture root was not found.");
const parameters = new URLSearchParams(window.location.search);
const timedOnly = parameters.get("workout") === "timed";
const longPlan = parameters.get("weeks") === "long";
const fixtureWorkouts: PlannedWorkout[] = timedOnly
  ? workouts.map((workout) => workout.id === "viewport-tempo" && workout.kind !== "rest"
    ? {
      ...workout,
      targetDistance: undefined,
      targetDuration: createDurationSeconds(5_400),
      notes: "Keep the opening miles controlled, then settle into a comfortably hard effort. Leave enough time for the complete session and refer to these notes whenever you review this workout.",
    }
    : workout)
  : workouts;
const calendar = (
  <Calendar
    explainWorkout={item => workoutPurpose(plan, fixtureWorkouts, item)}
    plan={longPlan ? { ...plan, targetRaceDate: createDateOnly("2027-04-11") } : plan}
    workouts={longPlan ? [{ ...fixtureWorkouts[0], scheduledDate: createDateOnly("2027-01-11"), phase: "marathon_training" }] : fixtureWorkouts}
    initialDate={longPlan ? createDateOnly("2027-01-11") : undefined}
    distanceUnit="mile"
  />
);
createRoot(root).render(
  parameters.get("shell") === "1" ? (
    <TrainingFixtureShell activeSection="plan">{calendar}</TrainingFixtureShell>
  ) : calendar,
);
