import { describe, expect, it } from "vitest";
import {
  createCompletedRunId, createDateOnly, createDistanceMeters, createDurationSeconds, createIanaTimeZone,
  createPlannedWorkoutId, createTrainingPlanId, createUserId, createUtcDateTime,
  type CompletedRun, type PlannedWorkout, type UserProfile,
} from "../domain/training";
import { developmentWeekPlanIds } from "../domain/training/developmentWeekIds";
import { runnerReviewPath, weeklyReviewEvidence } from "./runnerTrainingCheckRoute";

const owner = createUserId("runner");
const time = createUtcDateTime("2026-12-12T01:00:00Z");
const timeZone = createIanaTimeZone("America/Los_Angeles");
const profile: UserProfile = { id: owner, timeZone, preferredDistanceUnit: "mile", createdAt: time, updatedAt: time,
  experienceLevel: "inconsistent", availableTrainingDays: ["tuesday", "friday"] };
const planId = developmentWeekPlanIds.twoDay;
const date = createDateOnly("2026-12-11");
const workout: PlannedWorkout = { id: createPlannedWorkoutId("friday"), userId: owner, planId, scheduledDate: date,
  phase: "base_building", kind: "run", purpose: "easy", status: "completed", createdAt: time, updatedAt: time };
const run: CompletedRun = { id: createCompletedRunId("one"), userId: owner, plannedWorkoutPlanId: planId,
  plannedWorkoutId: workout.id, startedAt: time, timeZone, distance: createDistanceMeters(2000),
  duration: createDurationSeconds(1500), createdAt: time, updatedAt: time };
describe("Home Training Check", () => {
  it("routes the approved plan ahead of the old setup answers", () => {
    expect(runnerReviewPath(profile, developmentWeekPlanIds.learnToRun, true, true, false)).toBe("base");
    expect(runnerReviewPath(profile, developmentWeekPlanIds.fiveDay, false, true, false)).toBe("five-days");
    expect(runnerReviewPath(profile, developmentWeekPlanIds.threeDay, false, false, false)).toBe("marathon");
    expect(runnerReviewPath(profile, developmentWeekPlanIds.threeDay, false, true, false)).toBeNull();
    expect(runnerReviewPath(profile, createTrainingPlanId("marathon"), false, true, false)).toBeNull();
  });
  it("keeps the two-day and return rehearsals inside their account and build gates", () => {
    expect(runnerReviewPath(profile, null, false, true, true)).toBe("two-days");
    expect(runnerReviewPath(profile, developmentWeekPlanIds.fiveDay, false, true, true)).toBeNull();
    expect(runnerReviewPath(profile, planId, false, true, false)).toBeNull();
    expect(runnerReviewPath(profile, developmentWeekPlanIds.returning, true, false, false)).toBe("return");
    expect(runnerReviewPath(profile, developmentWeekPlanIds.returning, true, true, false)).toBeNull();
    expect(runnerReviewPath({...profile, experienceLevel: "returning"}, null, false, false, false)).toBe("return");
  });
  it("uses the established routine even when the runner has more free days", () => {
    const usual = { ...profile, experienceLevel: "consistent" as const,
      availableTrainingDays: ["tuesday", "thursday", "saturday", "sunday"] as const };
    for (const [count, path] of [[2, "two-days"], [3, "base"]] as const) {
      const runner = { ...usual, currentRunningFrequencyDaysPerWeek: count };
      expect(runnerReviewPath(runner, null, false, false, false, true)).toBe(path);
      expect(runnerReviewPath(runner, null, false, true, false, true)).toBeNull();
      expect(runnerReviewPath(runner, developmentWeekPlanIds.learnToRun, false, false, false, true)).toBe("first-runs");
    }
  });
  it("offers personal four-day training in full calendar builds and respects an existing calendar", () => {
    const four = { ...profile, experienceLevel: "consistent" as const, currentRunningFrequencyDaysPerWeek: 4 };
    for (const id of [null, developmentWeekPlanIds.fourBase, developmentWeekPlanIds.fourMarathon]) {
      expect(runnerReviewPath(four, id, false, false, false)).toBe("four-days");
      expect(runnerReviewPath(four, id, false, true, false)).toBeNull();
    }
    expect(runnerReviewPath(four, developmentWeekPlanIds.fiveDay, false, false, false)).toBe("five-days");
  });
  it("gates maintenance on the full calendar and requires seven usual days even when all are available", () => {
    const seven = { ...profile, experienceLevel: "consistent" as const, currentRunningFrequencyDaysPerWeek: 7,
      availableTrainingDays: ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"] as const };
    expect(runnerReviewPath(seven, null, false, false, false, true)).toBe("seven-days");
    expect(runnerReviewPath(seven, null, false, false, false)).not.toBe("seven-days");
    expect(runnerReviewPath(seven, null, false, true, false, true)).not.toBe("seven-days");
    const five = { ...seven, currentRunningFrequencyDaysPerWeek: 5 };
    expect(runnerReviewPath(five, null, false, false, false, true)).not.toBe("seven-days");
    expect(runnerReviewPath(five, developmentWeekPlanIds.sevenDay, false, false, false, true)).toBe("seven-days");
    expect(runnerReviewPath(seven, developmentWeekPlanIds.fiveDay, false, false, false, true)).toBe("five-days");
  });
  it("keeps a duration gap open for review, then shares the same answer without altering minutes", () => {
    const target = { ...workout, targetDuration: createDurationSeconds(1800) };
    for (const workoutAssessment of [undefined, "shortened", "as_planned"] as const) {
      const review = weeklyReviewEvidence(owner, planId, [target], [{ ...run, workoutAssessment }]);
      expect(review.assessments.get(date)).toBe(workoutAssessment ?? "matched");
      expect(review.linkedMinutes.get(date)).toBe(25);
    }
    expect(weeklyReviewEvidence(owner, planId, [target], [run, run]).assessments.size).toBe(0);
  });
  it("uses a uniquely linked same-day outing and leaves the unlogged one unanswered", () => {
    const later = createDateOnly("2026-12-15");
    const evidence = weeklyReviewEvidence(owner, planId, [workout, {...workout, id: createPlannedWorkoutId("tuesday"), scheduledDate: later, status: "planned"}], [run]);
    expect(evidence.lastDate).toBe(later);
    expect([...evidence.linkedMinutes]).toEqual([[date, 25]]);
    for (const runs of [[run, run], [{...run, userId: createUserId("other")}], [{...run, plannedWorkoutPlanId: undefined}],
      [{...run, startedAt: createUtcDateTime("2026-12-13T01:00:00Z")}]]) {
      expect(weeklyReviewEvidence(owner, planId, [workout], runs).linkedMinutes.size).toBe(0);
    }
  });
});

it.each([1, 5, 6] as const)("offers an unchanged %i-day routine in founding beta", count => {
  const runner: UserProfile = { ...profile, experienceLevel: "consistent", currentRunningFrequencyDaysPerWeek: count,
    currentWeeklyDistance: createDistanceMeters(count * 4828), longestRecentRunDistance: createDistanceMeters(4828),
    availableTrainingDays: ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday"] };
  expect(runnerReviewPath(runner, null, false, false, false, true, true)).toBe("usual");
  expect(runnerReviewPath(runner, null, false, false, false, true)).not.toBe("usual");
  expect(runnerReviewPath(runner, developmentWeekPlanIds.usual, false, false, false, true, true)).toBe("usual");
});
