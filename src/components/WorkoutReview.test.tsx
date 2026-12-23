import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { it, expect, vi } from "vitest";
import {
  createCompletedRunId, createDateOnly, createDurationSeconds, createIanaTimeZone, createPlannedWorkoutId,
  createTrainingPlanId, createUserId, createUtcDateTime, milesToMeters, type CompletedRun, type PlannedWorkout,
} from "../domain/training";
import { WeekReview, WorkoutReview } from "./WorkoutReview";
import { assessmentForMatch, weekOutcomes, workoutResult } from "../domain/training/workoutOutcome";
import { developmentWeekPlanIds } from "../domain/training/developmentWeekIds";

const owner = createUserId("runner");
const time = createUtcDateTime("2026-12-12T01:00:00Z");
const date = createDateOnly("2026-12-11");
const planId = createTrainingPlanId("active");
const workout = { id: createPlannedWorkoutId("friday"), userId: owner, planId, scheduledDate: date,
  phase: "base_building", kind: "run", purpose: "easy", status: "completed", targetDistance: milesToMeters(8),
  createdAt: time, updatedAt: time } satisfies PlannedWorkout;
const run: CompletedRun = { id: createCompletedRunId("one"), userId: owner, plannedWorkoutPlanId: planId,
  plannedWorkoutId: workout.id, startedAt: time, timeZone: createIanaTimeZone("America/Los_Angeles"),
  distance: milesToMeters(6), duration: createDurationSeconds(1800), createdAt: time, updatedAt: time };

it.each([
  [workout, "6 of 8 mi"],
  [{ ...workout, targetDistance: undefined, targetDuration: createDurationSeconds(2400) }, "30 of 40 min"],
] as const)("asks about the matched outing without overwriting its measurements", async (target, comparison) => {
  const user = userEvent.setup();
  const update = vi.fn().mockRejectedValueOnce(new Error("Offline")).mockResolvedValueOnce({ ...run, workoutAssessment: "shortened" }).mockResolvedValueOnce({ ...run, workoutAssessment: "as_planned" });
  const view = (record: CompletedRun) => <WorkoutReview workout={target} run={record} unit="mile" update={update} />;
  const { rerender } = render(view(run));
  expect(screen.getByText(new RegExp(comparison))).toBeVisible();
  expect(screen.getByText("Matched")).toBeVisible();
  const button = screen.getByRole("button", { name: "Shortened" });
  await user.click(button);
  expect(await screen.findByRole("alert")).toBeVisible();
  await user.click(button);
  expect(update).toHaveBeenLastCalledWith(run.id, { workoutAssessment: "shortened" });
  rerender(view({ ...run, workoutAssessment: "shortened" }));
  await user.click(screen.getByText(new RegExp(comparison)));
  await user.click(screen.getByRole("button", { name: "As planned" }));
  expect(update).toHaveBeenLastCalledWith(run.id, { workoutAssessment: "as_planned" });
});

it("keeps optional, absent, skipped, and completed activities distinct", () => {
  const workouts = [workout, ...["a", "b"].map(id => ({ ...workout, id: createPlannedWorkoutId(id) }))];
  const runs = workouts.map((w, i) => ({ ...run, plannedWorkoutId: w.id, id: createCompletedRunId("run-" + i),
    workoutAssessment: i === 0 ? "shortened" as const : undefined, distance: i ? milesToMeters(8) : run.distance }));
  render(<WeekReview workouts={workouts} runs={runs} end={date} unit="mile" update={vi.fn()} />);
  const review = screen.getByRole("region", { name: "Matched workouts" });
  expect(within(review).getByRole("heading")).toHaveTextContent("2 as planned, 1 shortened");
  expect(review).toHaveTextContent("No extra miles or minutes");
  expect(weekOutcomes([...workouts, { ...workout, status: "planned" }, { ...workout, status: "skipped" },
    { ...workout, planId: developmentWeekPlanIds.fiveDay }], runs, "mile"))
    .toBe("2 as planned, 1 shortened, 1 skipped, 1 no report");
});

it("respects a shorter prescription, time limit, and watch rounding without guessing a miss", () => {
  expect(workoutResult({ ...workout, targetDistance: run.distance }, run, "mile")?.outcome).toBe("as_planned");
  expect(workoutResult({ ...workout, targetDuration: run.duration }, run, "mile")?.outcome).toBe("as_planned");
  expect(workoutResult(workout, { ...run, distance: milesToMeters(7.999) }, "mile")?.outcome).toBe("as_planned");
  const corrected = { ...run, workoutAssessment: "as_planned" as const };
  expect(workoutResult(workout, corrected, "mile")?.label).toBe("As planned");
  expect(assessmentForMatch(corrected, planId, workout.id)).toBe("as_planned");
  expect(assessmentForMatch(corrected, planId, "other")).toBeUndefined();
  expect(assessmentForMatch(corrected, null, null)).toBeUndefined();
});
