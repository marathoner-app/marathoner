import { expect, it } from "vitest";
import { createDateOnly, createIanaTimeZone, createUtcDateTime } from "./dates";
import { developmentWeekPlanIds as ids, developmentWeekWorkoutId } from "./developmentWeekIds";
import { nextFourDayPlan, restoreFourDayCalendar } from "./fourDayAccountPlan";
import { decodePersonalFourDay, personalVersion } from "./fourDayPersonal";
import { isFourDayHold, recoveryCalendar, reviewFourDayRecovery, type FourDayHold } from "./fourDayRecovery";
import { createCompletedRunId, createUserId } from "./identifiers";
import { addDays } from "./rehearsalWeekCalendar";
import type { CompletedRun, PlannedWorkout } from "./types";
import { createDurationSeconds, milesToMeters } from "./units";

const date = (n: number) => addDays(createDateOnly("2026-01-05"), n);
const plan = nextFourDayPlan(null, {
  kind: "accept", opening: "30/12", split: "similar", raceDate: date(139), priority: "weeklyMiles",
  fit: { usualMiles: [6, 6, 6, 12], repeatableWeeklyMiles: 30, repeatableEasyRunMiles: 7, repeatableLongRunMiles: 12,
    weeklyRhythmConfirmed: true, spacingConfirmed: true, earliestStartDate: date(0),
    elapsedSecondsPerMile: 600, dayLimitsMinutes: [null, null, null, null] },
}, date(0));
const userId = createUserId("runner");
const hold: FourDayHold = { kind: "hold", version: 1, weekNumber: 2, miles: [6, 6, 6, 12] };

function finished(number = 1) {
  const week = restoreFourDayCalendar(plan).weeks[number - 1];
  const workouts = week.dates.map((day, i): PlannedWorkout => {
    const scheduledDate = createDateOnly(day);
    const at = createUtcDateTime(day + "T12:00:00Z");
    return { userId, planId: ids.fourMarathon, id: developmentWeekWorkoutId(scheduledDate), scheduledDate,
      status: "completed", kind: "run", phase: "marathon_training", purpose: i === 3 ? "long" : "easy",
      targetDistance: milesToMeters(week.miles[i]), createdAt: at, updatedAt: at };
  });
  const runs = workouts.map((w, i): CompletedRun => ({
    userId, id: createCompletedRunId("run-" + i), startedAt: w.createdAt, createdAt: w.createdAt, updatedAt: w.updatedAt,
    timeZone: createIanaTimeZone("UTC"), plannedWorkoutId: w.id, plannedWorkoutPlanId: w.planId, distance: milesToMeters(week.miles[i]),
    duration: createDurationSeconds(3600), perceivedEffort: i === 3 ? "much_harder_than_expected" : "harder_than_expected",
  }));
  const review = (activities = runs, offset = 0) => reviewFourDayRecovery(plan, [], [],
    addDays(workouts[3].scheduledDate, offset), userId, workouts, activities);
  return { review, runs, workouts };
}

it("uses only the four completed slots and never borrows an older effort", () => {
  const { review, runs } = finished();
  expect(review()).toMatchObject({ kind: "offer", decision: hold });
  const older = { ...runs[0], id: createCompletedRunId("older"), plannedWorkoutId: developmentWeekWorkoutId(date(-1)),
    startedAt: createUtcDateTime(date(-1) + "T12:00:00Z") };
  const rest = runs.slice(1);
  expect(review([older, { ...runs[0], perceivedEffort: undefined }, ...rest])).toEqual({ kind: "missing", dates: [date(1)] });
  expect(review([older, ...rest])).toBeNull();
  expect(review([...runs, { ...runs[0], id: createCompletedRunId("duplicate") }])).toBeNull();
  expect(review([{ ...runs[0], plannedWorkoutPlanId: ids.fourBase }, ...rest])).toBeNull();
  expect(review([{ ...runs[0], unusualPain: true }, ...rest])).toBeNull();
  expect(review([{ ...runs[0], workoutAssessment: "shortened" }, ...rest])).toBeNull();
  expect(review([{ ...runs[0], distance: milesToMeters(3) }, ...rest])).toBeNull();
});

it("protects cutbacks, taper and the race buffer and only offers a change before the next week starts", () => {
  for (const number of [3, 7, 11, 15, 16, 17, 18, 19, 20]) expect(finished(number).review()).toBeNull();
  const { review } = finished(14);
  expect(review()).toMatchObject({ kind: "offer", decision: { weekNumber: 15, miles: [7, 7, 6, 18] } });
  expect(review(undefined, 1)?.kind).toBe("offer");
  expect(finished().review(undefined, 1)?.kind).toBe("offer");
  expect(finished().review(undefined, 2)).toBeNull();
  expect(finished().review(undefined, -1)).toBeNull();
});

it("restores the approved caps in order without changing authored mileage or accepting forged targets", () => {
  const second: FourDayHold = { ...hold, weekNumber: 3 };
  const approved = { version: personalVersion, revision: 3, race: plan, base: null, holds: [hold, second] };
  expect(decodePersonalFourDay(approved)).toEqual(approved);
  expect(recoveryCalendar(plan, approved.holds).weeks[2].miles).toEqual(hold.miles);
  expect(restoreFourDayCalendar(plan).weeks[2].miles).toEqual([6, 7, 6, 13]);
  expect(isFourDayHold({ ...hold, version: 2 })).toBe(false);
  expect(isFourDayHold({ ...hold, miles: [6, 6, 6] })).toBe(false);
  expect(() => decodePersonalFourDay({ ...approved, holds: [hold, hold] })).toThrow();
  expect(() => decodePersonalFourDay({ ...approved, holds: [{ ...hold, miles: [6, 6, 6, 11] }] })).toThrow();
  expect(() => decodePersonalFourDay({ ...approved, holds: [{ ...hold, weekNumber: 4 }] })).toThrow();
});
