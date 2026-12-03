import { describe, expect, it } from "vitest";
import { readyThreeDayBase } from "../../test/threeDayCalendarBase";
import { savedBaseBlock } from "./baseWeekProgress";
import { createDateOnly } from "./dates";
import { acceptedFirstBaseWeekCheck } from "./firstBaseWeekAccount";
import { addDays } from "./rehearsalWeekCalendar";
import { evaluateThreeDayCalendar, type ThreeDayCalendarInput } from "./threeDayCalendar";
import { acceptThreeDayCalendar, applyThreeDayCalendarCheck, decodeSavedThreeDayCalendar, earliestThreeDayCalendarStart, threeDayAcceptanceHold } from "./threeDayCalendarAccount";

describe("saved recent evidence to accept a three-day race calendar", () => {
  const ready = readyThreeDayBase(createDateOnly("2025-09-03"));
  const state = savedBaseBlock(ready.week, ready)!;
  it("keeps the original calendar readable and refuses incomplete or altered check-in records", () => {
    const sunday = state.week.workouts[2].date;
    const first = earliestThreeDayCalendarStart(state, sunday);
    const input: ThreeDayCalendarInput = { earliestStartDate: first, raceDate: addDays(first, 139), fixedDay: "tuesday",
      growingDay: "thursday", longDay: "sunday", familiarLongMinutes: 30, dayLimitsMinutes: {}, cutoffMinutes: null };
    const accepted = acceptThreeDayCalendar(input, "firstBaseWeek", ready.revision, state, sunday);
    expect(decodeSavedThreeDayCalendar(accepted)).toEqual(accepted);
    const week = evaluateThreeDayCalendar(input).weeks[0];
    const action = { kind: "report" as const, report: { week: 1, safety: "clear" as const,
      results: week.workouts.map(run => ({ date: run.date, outcome: "comfortable" as const })) } };
    const checked = applyThreeDayCalendarCheck(accepted, action, week.workouts[2].date);
    expect(decodeSavedThreeDayCalendar(checked)).toEqual(checked);
    const [review] = checked.trainingChecks!;
    for (const unreadable of [
      { ...accepted, revision: 2 }, { ...accepted, trainingChecks: [] }, { ...checked, revision: 1 },
      { ...checked, trainingChecks: [{ ...review, version: "an-unsupported-review" }] },
      { ...checked, trainingChecks: [{ ...review, reviewDate: sunday }] },
      { ...checked, trainingChecks: [{ ...review, action: { kind: "repeat", week: 1, targetDate: week.workouts[2].date, minutes: 60 } }] },
    ]) expect(() => decodeSavedThreeDayCalendar(unreadable)).toThrow();
  });
  it.each([["travel_miss", true], ["difficult", false]] as const)(
    "keeps the documented pair and considers a later %s on its own terms", (outcome, allowed) => {
      const saved = acceptedFirstBaseWeekCheck(ready, {
        choice: "return_bridge_familiar", repeatable: true, safety: "clear",
        results: state.week.workouts.map(run => ({ date: run.date, outcome: run.longer ? outcome : "comfortable" })),
      }, state.week.workouts[2].date);
      const current = savedBaseBlock(saved.week, saved)!;
      expect(threeDayAcceptanceHold(current, 30, current.week.workouts[2].date) === null).toBe(allowed);
    });
  it("does not grant an old pair indefinitely or erase it when the current week expires", () => {
    const sunday = state.week.workouts[2].date;
    expect(threeDayAcceptanceHold(state, 30, sunday)).toBeNull();
    expect(threeDayAcceptanceHold(state, 30, addDays(sunday, 40))).toMatch(/week has passed/);
  });
});
