import { describe, expect, it } from "vitest";
import { createDateOnly, createIanaTimeZone, createUtcDateTime } from "./dates";
import { developmentWeekPlanIds, plannedSkipNotes } from "./developmentWeekIds";
import { createCompletedRunId, createPlannedWorkoutId, createTrainingPlanId, createUserId } from "./identifiers";
import { trainingProgress, uniqueLoggedRuns } from "./trainingProgress";
import type { CompletedRun, PlannedWorkout, TrainingPlan } from "./types";
import { createDistanceMeters, createDurationSeconds } from "./units";

const today = createDateOnly("2026-10-23");
const timestamp = createUtcDateTime("2026-10-22T13:00:00Z");
const plan: TrainingPlan = {
  id: createTrainingPlanId("marathon"), userId: createUserId("runner"), name: "Race",
  startDate: createDateOnly("2026-10-01"), endDate: createDateOnly("2026-11-01"),
  status: "active", createdAt: timestamp, updatedAt: timestamp,
};
const workout: PlannedWorkout = {
  id: createPlannedWorkoutId("easy"), userId: plan.userId, planId: plan.id, kind: "run",
  phase: "recovery", purpose: "easy", scheduledDate: createDateOnly("2026-10-22"),
  status: "completed", targetDistance: createDistanceMeters(8000), createdAt: timestamp, updatedAt: timestamp,
};
const run: CompletedRun = {
  id: createCompletedRunId("import"), userId: plan.userId, timeZone: createIanaTimeZone("America/Los_Angeles"),
  startedAt: timestamp, createdAt: timestamp, updatedAt: timestamp, importProvider: "garmin_connect",
  duration: createDurationSeconds(1800), distance: createDistanceMeters(6000),
  plannedWorkoutPlanId: plan.id, plannedWorkoutId: workout.id,
};

describe("weekly activity in Analyze", () => {
  it("does not turn a missing import, unresolved match or upcoming run into a miss", () => {
    const progress = trainingProgress([], today, plan, [
      workout,
      { ...workout, id: createPlannedWorkoutId("open"), status: "planned" },
      { ...workout, id: createPlannedWorkoutId("miss"), status: "skipped" },
      { ...workout, scheduledDate: createDateOnly("2026-10-24") },
      { ...workout, kind: "rest" },
      { ...workout, planId: createTrainingPlanId("old") },
      { ...workout, userId: createUserId("other") },
    ], "mile");
    expect(progress.current.records).toHaveLength(0);
    expect(progress.outcomes.map(item => item.label)).toEqual(["unconfirmed", "unconfirmed", "skipped"]);
    expect(trainingProgress([run], today, plan, [workout], "mile").outcomes[0].label).toBe("unconfirmed");
    expect(trainingProgress([run], today, { ...plan, status: "draft" }, [workout], "mile").outcomes).toEqual([]);
  });

  it("counts the latest canonical import once, retains separate outings and respects corrections", () => {
    const corrected: CompletedRun = { ...run, updatedAt: createUtcDateTime("2026-10-23T04:00:00Z"),
      workoutAssessment: "shortened", distance: createDistanceMeters(5500) };
    const extra: CompletedRun = { ...run, id: createCompletedRunId("unplanned"), plannedWorkoutPlanId: undefined, plannedWorkoutId: undefined };
    const runs = uniqueLoggedRuns([corrected, extra, run, run]);
    const progress = trainingProgress(runs, today, plan, [workout], "kilometer");
    expect(progress.current.distance).toBe(11500);
    expect(progress.current.records).toHaveLength(2);
    expect(progress.outcomes).toMatchObject([{ label: "shortened", result: { comparison: "5.5 of 8 km" } }]);
    expect(trainingProgress([{ ...corrected, workoutAssessment: "as_planned" }], today, plan, [workout], "mile")
      .outcomes[0].label).toBe("as planned");
    expect(trainingProgress([extra], today, plan, [workout], "mile").outcomes[0].label).toBe("unconfirmed");
  });

  it("credits the actual lighter time target and keeps optional runs out of adherence", () => {
    const timed = { ...workout, targetDistance: undefined, targetDuration: createDurationSeconds(1800) };
    const progress = trainingProgress([run], today, plan, [timed], "mile");
    expect(progress.outcomes[0]).toMatchObject({ label: "as planned", result: { comparison: "30 of 30 min" } });
    const id = developmentWeekPlanIds.fiveDay;
    const optional = trainingProgress([{ ...run, plannedWorkoutPlanId: id }], today, { ...plan, id },
      [{ ...timed, planId: id, scheduledDate: today }], "mile");
    expect(optional.current.distance).toBe(6000);
    expect(optional.outcomes).toHaveLength(0);
  });

  it("pairs the same local weekdays across New Year and excludes the rest of last week", () => {
    const dates = ["2026-01-05T07:59:00Z", "2026-01-05T08:00:00Z", "2025-12-29T08:00:00Z",
      "2025-12-31T07:59:00Z", "2025-12-31T08:00:00Z", "2026-01-07T08:00:00Z"];
    const runs = dates.map((date, index) => ({ ...run, id: createCompletedRunId("run-" + index), startedAt: createUtcDateTime(date) }));
    const { current, previous } = trainingProgress(runs, createDateOnly("2026-01-06"), null, [], "mile");
    expect(current.records.map(record => record.date)).toEqual(["2026-01-05"]);
    expect(previous.records.map(record => record.date)).toEqual(["2025-12-30", "2025-12-29"]);
  });
});

it("uses the new scheduled date for credit and separates advance skips from missed runs", () => {
  const planId = developmentWeekPlanIds.fourMarathon;
  const race = { ...plan, id: planId };
  const moved = { ...workout, planId, scheduledDate: today };
  const skipped = { ...workout, planId, status: "skipped" as const, notes: plannedSkipNotes };
  const activity = { ...run, plannedWorkoutPlanId: planId, distance: createDistanceMeters(8000) };
  expect(trainingProgress([], workout.scheduledDate, race, [moved], "mile").outcomes).toEqual([]);
  expect(trainingProgress([activity], today, race, [moved, skipped], "mile").outcomes.map(o => o.label))
    .toEqual(["planned skip", "as planned"]);
});
