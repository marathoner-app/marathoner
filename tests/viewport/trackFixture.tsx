/* eslint-disable react-refresh/only-export-components -- Standalone browser-test entrypoint. */
import { useState } from "react";
import { createRoot } from "react-dom/client";
import "../../src/index.css";
import ShoeTracker from "../../src/components/ShoeTracker";
import TrainingFixtureShell from "./TrainingFixtureShell";
import {
  createCompletedRunId,
  createDistanceMeters,
  createDurationSeconds,
  createHeartRateBpm,
  createIanaTimeZone,
  createDateOnly,
  createPlannedWorkoutId,
  createShoeId,
  createTrainingPlanId,
  createUserId,
  createUtcDateTime,
  type CompletedRun,
  type DateOnly,
  type PlannedWorkout,
  type Shoe,
  type ShoeId,
} from "../../src/domain/training";
import type {
  CreateCompletedRunInput,
  CreateShoeInput,
  UpdateCompletedRunInput,
} from "../../src/persistence/trainingRepositories";

const userId = createUserId("viewport-runner");
const timestamp = createUtcDateTime("2026-10-21T16:00:00Z");
const importedFixture = new URLSearchParams(window.location.search).has("imported");
const matchedFixture = new URLSearchParams(window.location.search).has("matched");
const historyFixture = new URLSearchParams(window.location.search).has("history");
const pendingRunSaveFixture = new URLSearchParams(window.location.search).has(
  "pending-run-save",
);
const matchedPlanId = createTrainingPlanId("viewport-plan");
const matchedWorkoutId = createPlannedWorkoutId("viewport-long-run");

const matchedWorkout: PlannedWorkout = {
  id: matchedWorkoutId,
  userId,
  planId: matchedPlanId,
  scheduledDate: createDateOnly("2026-10-21"),
  phase: "marathon_training",
  status: "completed",
  kind: "run",
  purpose: "long",
  targetDistance: createDistanceMeters(8_047),
  createdAt: timestamp,
  updatedAt: timestamp,
};

const importedRun: CompletedRun = {
  id: createCompletedRunId("viewport-imported-run"),
  userId,
  ...(matchedFixture
    ? {
        plannedWorkoutPlanId: matchedPlanId,
        plannedWorkoutId: matchedWorkoutId,
      }
    : {}),
  startedAt: timestamp,
  timeZone: createIanaTimeZone("America/Los_Angeles"),
  distance: createDistanceMeters(8_047),
  duration: createDurationSeconds(2_705),
  averageHeartRateBpm: createHeartRateBpm(151),
  maximumHeartRateBpm: createHeartRateBpm(176),
  importProvider: "apple_health",
  reportedOrigin: "garmin",
  createdAt: timestamp,
  updatedAt: timestamp,
};

const historyRuns: CompletedRun[] = [
  importedRun,
  {
    ...importedRun,
    id: createCompletedRunId("viewport-history-run-2"),
    startedAt: createUtcDateTime("2026-10-20T16:00:00Z"),
    distance: createDistanceMeters(6_437),
  },
  {
    ...importedRun,
    id: createCompletedRunId("viewport-history-run-3"),
    startedAt: createUtcDateTime("2026-10-19T16:00:00Z"),
    distance: createDistanceMeters(4_828),
  },
];

function TrackViewportFixture() {
  const [runs, setRuns] = useState<CompletedRun[]>(
    historyFixture ? historyRuns : importedFixture ? [importedRun] : [],
  );
  const [shoes, setShoes] = useState<Shoe[]>([]);
  const [defaultShoeId, setDefaultShoeId] = useState<ShoeId>();

  const createShoe = async (input: CreateShoeInput) => {
    const shoe: Shoe = {
      id: createShoeId(`viewport-shoe-${shoes.length + 1}`),
      userId,
      name: input.name,
      startingDistance: input.startingDistance ?? createDistanceMeters(0),
      status: "active",
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    setShoes((current) => [...current, shoe]);
    if (defaultShoeId === undefined && shoes.length === 0) {
      setDefaultShoeId(shoe.id);
    }
    return shoe;
  };

  const createRun = async (input: CreateCompletedRunInput) => {
    const run: CompletedRun = {
      ...input,
      id: createCompletedRunId(`viewport-run-${runs.length + 1}`),
      userId,
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    setRuns((current) => [run, ...current]);
    return run;
  };

  const updateRun = async (
    id: CompletedRun["id"],
    changes: UpdateCompletedRunInput,
  ) => {
    const existing = runs.find((run) => run.id === id);
    if (existing === undefined) throw new Error("Run not found");

    const updated: CompletedRun = {
      ...existing,
      startedAt: changes.startedAt ?? existing.startedAt,
      timeZone: changes.timeZone ?? existing.timeZone,
      distance: changes.distance ?? existing.distance,
      duration: changes.duration ?? existing.duration,
      shoeId:
        changes.shoeId === null ? undefined : changes.shoeId ?? existing.shoeId,
      perceivedEffort:
        changes.perceivedEffort === null
          ? undefined
          : changes.perceivedEffort ?? existing.perceivedEffort,
      notes:
        changes.notes === null ? undefined : changes.notes ?? existing.notes,
      updatedAt: timestamp,
    };
    setRuns((current) =>
      current.map((run) => (run.id === updated.id ? updated : run)),
    );
    return updated;
  };

  const retireShoe = async (id: ShoeId, retiredOn: DateOnly) => {
    const existing = shoes.find((shoe) => shoe.id === id);
    if (existing === undefined) throw new Error("Shoe not found");

    const retired: Shoe = {
      ...existing,
      status: "retired",
      retiredOn,
      updatedAt: timestamp,
    };
    setShoes((current) =>
      current.map((shoe) => (shoe.id === retired.id ? retired : shoe)),
    );
    if (defaultShoeId === id) setDefaultShoeId(undefined);
    return retired;
  };

  return (
    <ShoeTracker
      distanceUnit="mile"
      defaultShoeId={defaultShoeId}
      runs={runs}
      shoes={shoes}
      plannedWorkouts={matchedFixture ? [matchedWorkout] : []}
      onCreateShoe={createShoe}
      onRetireShoe={retireShoe}
      onSetDefaultShoe={async (id) => {
        setDefaultShoeId(id);
        return {
          id: userId,
          defaultShoeId: id,
          preferredDistanceUnit: "mile" as const,
          timeZone: createIanaTimeZone("America/Los_Angeles"),
          createdAt: timestamp,
          updatedAt: timestamp,
        };
      }}
      onCreateRun={createRun}
      hasPendingRunSave={pendingRunSaveFixture}
      onCheckPendingRunSave={async () => ({
        status: "still_unconfirmed",
      })}
      onUpdateRun={updateRun}
      onDeleteRun={async (id) => {
        if (new URLSearchParams(window.location.search).has("delete-error")) {
          throw new Error("The run could not be deleted. Try again.");
        }
        setRuns((current) => current.filter((run) => run.id !== id));
      }}
    />
  );
}

const root = document.querySelector("#root");
if (root === null) throw new Error("Track viewport fixture root was not found.");
createRoot(root).render(
  new URLSearchParams(window.location.search).get("shell") === "1" ? (
    <TrainingFixtureShell activeSection="track">
      <fieldset className="training-read-only">
        <TrackViewportFixture />
      </fieldset>
    </TrainingFixtureShell>
  ) : <TrackViewportFixture />,
);
