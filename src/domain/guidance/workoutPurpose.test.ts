import { describe, expect, it } from "vitest";
import { closedBetaMethodologyManifestFixture as manifest } from "../../test/closedBetaMethodologyManifest";
import {
  createDateOnly, createDistanceMeters, createPlannedWorkoutId, createUserId, createUtcDateTime,
  type PlannedWorkout, type TrainingPlan,
} from "../training";
import { developmentWeekPlanIds as ids } from "../training/developmentWeekIds";
import { workoutPurpose, workoutPurposeAvailable } from "./workoutPurpose";

const timestamp = createUtcDateTime("2030-01-01T12:00:00Z");
const plan: TrainingPlan = {
  id: ids.threeDay, userId: createUserId("runner"), name: "Three-day marathon", status: "active",
  startDate: createDateOnly("2030-01-07"), targetRaceDate: createDateOnly("2030-05-26"),
  createdAt: timestamp, updatedAt: timestamp,
};
const outing: PlannedWorkout = {
  id: createPlannedWorkoutId("workout"), userId: plan.userId, planId: plan.id,
  scheduledDate: createDateOnly("2030-01-13"), phase: "marathon_training", status: "planned",
  kind: "run", purpose: "long", createdAt: timestamp, updatedAt: timestamp,
};

describe("workout purpose", () => {
  it("uses the scheduled role, including a familiar outing on the usual long day", () => {
    const familiar = { ...outing, scheduledDate: createDateOnly("2030-01-20") };
    expect(workoutPurpose(plan, [outing], outing)).toMatch(/endurance/);
    expect(workoutPurpose(plan, [familiar], familiar)).toMatch(/lighter week/);
    expect(workoutPurpose(plan, [], { ...familiar, purpose: "easy" })).toMatch(/easy outing.*lighter week/);
    expect(workoutPurpose(plan, [], { ...familiar, kind: "walk_run" })).toMatch(/walk breaks.*lighter week/);
    expect(workoutPurpose(plan, [], { ...outing, kind: "walk_run", phase: "learn_to_run" })).toMatch(/breather/);
    expect(workoutPurpose(plan, [], { ...outing, kind: "rest" })).toMatch(/break/);
    for (const [purpose, meaning] of [
      ["recovery", /recover/], ["intervals", /changing pace/], ["tempo", /faster pace/], ["race", /event/],
    ] as const) {
      expect(workoutPurpose(plan, [], { ...outing, purpose })).toMatch(meaning);
    }
  });

  it("uses the five-day recovery and taper calendar, and compares actual four-day distances", () => {
    const five = { ...plan, id: ids.fiveDayMarathon };
    const long = { ...outing, planId: five.id, scheduledDate: createDateOnly("2030-02-03") };
    expect(workoutPurpose(five, [long], long)).toMatch(/lighter week/);
    expect(workoutPurpose(five, [], { ...long, scheduledDate: createDateOnly("2030-05-12") })).toMatch(/race day/);
    const four = { ...plan, id: ids.fourMarathon };
    const prior = { ...outing, planId: four.id, targetDistance: createDistanceMeters(16000) };
    const current = { ...prior, id: createPlannedWorkoutId("next"), scheduledDate: createDateOnly("2030-01-20"),
      targetDistance: createDistanceMeters(12000) };
    expect(workoutPurpose(four, [prior, current], current)).toMatch(/less distance/);
    expect(workoutPurpose(four, [current], current)).toMatch(/endurance/);
  });

  it("omits unrelated, stale or unsupported workouts", () => {
    expect(workoutPurpose(null, [], outing)).toBeNull();
    expect(workoutPurpose(plan, [], { ...outing, userId: createUserId("other") })).toBeNull();
    expect(workoutPurpose(plan, [], { ...outing, planId: ids.fiveDay })).toBeNull();
    expect(workoutPurpose(plan, [], { ...outing, scheduledDate: createDateOnly("2030-01-01") })).toBeNull();
    expect(workoutPurpose(plan, [], { ...outing, purpose: "unknown" } as unknown as PlannedWorkout)).toBeNull();
  });

  it("requires active supported guidance and suppresses explanations on safety or unavailable results", () => {
    const schemaVersion = "closed-beta-guidance-result@1";
    const presentation = {
      presentationId: "tip", artifactVersion: "beta-guidance@0.1.0-draft", kind: "guidance",
      title: "Tip", message: "Tip", limitations: [], contextLabel: "Before a run", dismissible: true,
    } as const;
    const result = { schemaVersion, status: "available", presentation } as const;
    expect(workoutPurposeAvailable(manifest, result)).toBe(true);
    expect(workoutPurposeAvailable(null, result)).toBe(false);
    expect(workoutPurposeAvailable({ ...manifest, artifacts: [] }, result)).toBe(false);
    expect(workoutPurposeAvailable(manifest, null)).toBe(false);
    expect(workoutPurposeAvailable(manifest, { ...result, presentation: { ...presentation, kind: "safety" } })).toBe(false);
    expect(workoutPurposeAvailable(manifest, { ...result, presentation: { ...presentation, artifactVersion: "retired" } })).toBe(false);
    for (const reason of ["guidance_disabled", "no_matching_guidance"] as const) {
      expect(workoutPurposeAvailable(manifest, { schemaVersion, status: "none", reason })).toBe(false);
    }
    // A cooldown for a separate tip does not remove the calendar description.
    expect(workoutPurposeAvailable(manifest, { schemaVersion, status: "none", reason: "suppressed" })).toBe(true);
  });
});
