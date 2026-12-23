import { createRoot } from "react-dom/client";
import "../../src/index.css";
import Analyze from "../../src/components/Analyze";
import SignedInAppHeader from "../../src/components/SignedInAppHeader";
import { AnalyzeDashboardHeaderControls } from "../../src/components/AnalyzeDashboardEditorChrome";
import TrainingSectionNavigation from "../../src/components/TrainingSectionNavigation";
import { useAnalyzeDashboardEditor } from "../../src/components/useAnalyzeDashboardEditor";
import {
  createCompletedRunId,
  createDateOnly,
  createPlannedWorkoutId,
  createTrainingPlanId,
  type PlannedWorkout,
  type TrainingPlan,
  createDistanceMeters,
  createDurationSeconds,
  createHeartRateBpm,
  createIanaTimeZone,
  createShoeId,
  createUserId,
  createUtcDateTime,
  type CompletedRun,
  type PerceivedEffort,
  type Shoe,
} from "../../src/domain/training";

const timeZone = createIanaTimeZone("America/Los_Angeles");
const timestamp = createUtcDateTime("2026-10-21T14:00:00Z");
const run: CompletedRun = {
  id: createCompletedRunId("viewport-run-1"),
  userId: createUserId("viewport-runner"),
  startedAt: timestamp,
  timeZone,
  distance: createDistanceMeters(5_000),
  duration: createDurationSeconds(1_800),
  perceivedEffort: "about_right",
  createdAt: timestamp,
  updatedAt: timestamp,
};
const laterTimestamp = createUtcDateTime("2026-10-22T14:00:00Z");
const laterRun: CompletedRun = {
  ...run,
  id: createCompletedRunId("viewport-run-2"),
  startedAt: laterTimestamp,
  duration: createDurationSeconds(1_650),
  perceivedEffort: "harder_than_expected",
  createdAt: laterTimestamp,
  updatedAt: laterTimestamp,
};

function dashboardRun(
  id: string,
  startedAt: string,
  distanceMeters: number,
  durationSeconds: number,
  perceivedEffort: PerceivedEffort | undefined,
  averageHeartRate: number,
): CompletedRun {
  const timestamp = createUtcDateTime(startedAt);
  return {
    id: createCompletedRunId(id),
    userId: createUserId("viewport-runner"),
    startedAt: timestamp,
    timeZone,
    distance: createDistanceMeters(distanceMeters),
    duration: createDurationSeconds(durationSeconds),
    shoeId: createShoeId("viewport-daily-trainer"),
    perceivedEffort,
    averageHeartRateBpm: createHeartRateBpm(averageHeartRate),
    maximumHeartRateBpm: createHeartRateBpm(averageHeartRate + 21),
    createdAt: timestamp,
    updatedAt: timestamp,
  };
}

const dashboardRuns: readonly CompletedRun[] = [
  dashboardRun(
    "viewport-dashboard-1",
    "2026-10-22T14:00:00Z",
    10_000,
    3_270,
    "about_right",
    151,
  ),
  dashboardRun(
    "viewport-dashboard-2",
    "2026-10-15T14:00:00Z",
    8_000,
    2_700,
    "easier_than_expected",
    146,
  ),
  dashboardRun(
    "viewport-dashboard-3",
    "2026-10-08T14:00:00Z",
    12_000,
    4_170,
    "harder_than_expected",
    158,
  ),
  dashboardRun(
    "viewport-dashboard-4",
    "2026-10-01T14:00:00Z",
    6_000,
    2_160,
    "about_right",
    149,
  ),
  dashboardRun(
    "viewport-dashboard-5",
    "2026-09-24T14:00:00Z",
    15_000,
    5_280,
    "much_harder_than_expected",
    161,
  ),
  dashboardRun(
    "viewport-dashboard-6",
    "2026-09-17T14:00:00Z",
    7_000,
    2_580,
    "about_right",
    147,
  ),
  dashboardRun(
    "viewport-dashboard-7",
    "2026-09-10T14:00:00Z",
    16_000,
    5_640,
    "easier_than_expected",
    153,
  ),
  dashboardRun(
    "viewport-dashboard-8",
    "2026-09-03T14:00:00Z",
    5_000,
    1_920,
    undefined,
    144,
  ),
];

const dashboardShoe: Shoe = {
  id: createShoeId("viewport-daily-trainer"),
  userId: createUserId("viewport-runner"),
  name: "Daily trainer",
  startingDistance: createDistanceMeters(0),
  status: "active",
  createdAt: timestamp,
  updatedAt: timestamp,
};

const search = new URLSearchParams(window.location.search);
const mixedRuns = dashboardRuns.map((run, index): CompletedRun => ({
  ...run,
  importProvider: index % 2 === 0 ? "garmin_connect" : "apple_health",
  averageHeartRateBpm: index === 1 ? undefined : run.averageHeartRateBpm,
}));
const withOutcomes = search.has("outcomes");
const plan: TrainingPlan = {
  id: createTrainingPlanId("viewport-plan"), userId: run.userId, status: "active",
  name: "Marathon", startDate: createDateOnly("2026-10-12"), endDate: createDateOnly("2026-11-01"),
  createdAt: timestamp, updatedAt: timestamp,
};
const workouts: PlannedWorkout[] = (["completed", "skipped", "planned", "completed"] as const)
  .map((status, i) => ({
    id: createPlannedWorkoutId("viewport-" + i), userId: run.userId, planId: plan.id,
    scheduledDate: createDateOnly("2026-10-" + (19 + i)), kind: "run", purpose: "easy",
    phase: "recovery", status, targetDistance: createDistanceMeters(i === 3 ? 12000 : 5000),
    createdAt: timestamp, updatedAt: timestamp,
  }));
const progressRuns: CompletedRun[] = [
  { ...run, startedAt: createUtcDateTime("2026-10-19T14:00:00Z"),
    plannedWorkoutPlanId: plan.id, plannedWorkoutId: workouts[0].id },
  { ...dashboardRuns[0], plannedWorkoutPlanId: plan.id, plannedWorkoutId: workouts[3].id,
    workoutAssessment: "shortened" },
  ...dashboardRuns.slice(1),
];
const useDashboardData = search.get("mode") === "dashboard";
const useSignedInShell = search.get("shell") === "1";

export function AnalyzeFixture() {
  const editor = useAnalyzeDashboardEditor("viewport-runner");
  const analyze = (
    <Analyze
      plan={withOutcomes ? plan : null}
      workouts={withOutcomes ? workouts : []}
      runs={withOutcomes ? progressRuns : search.get("mode") === "mixed" ? mixedRuns : useDashboardData ? dashboardRuns : [laterRun, run]}
      shoes={useDashboardData ? [{
        ...dashboardShoe,
        name: search.get("text") === "long"
          ? "Daily trainer for long-distance morning runs and weekend recovery sessions"
          : dashboardShoe.name,
      }] : []}
      distanceUnit="kilometer"
      timeZone={timeZone}
      now={new Date("2026-10-23T18:00:00Z")}
      dashboardEditor={editor}
    />
  );

  return useSignedInShell ? (
    <main className="main">
      <SignedInAppHeader
        email="runner@example.com"
        contextualActions={<AnalyzeDashboardHeaderControls editor={editor} />}
        onOpenAccountSettings={() => undefined}
        onLogout={() => undefined}
      />
      <TrainingSectionNavigation
        activeSection="analyze"
        onSelectHome={() => undefined}
        onSelect={() => undefined}
      />
      <section
        className="section-panel section-panel--analyze"
        aria-label="Analyze"
      >
        <div className="section-panel-content section-panel-content--analyze">
          {analyze}
        </div>
      </section>
    </main>
  ) : (
    analyze
  );
}

const root = document.querySelector("#root");
if (root === null) throw new Error("Analyze viewport fixture root was not found.");
createRoot(root).render(
  <AnalyzeFixture />,
);
