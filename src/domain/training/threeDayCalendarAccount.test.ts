import { describe, expect, it } from "vitest";
import { readyThreeDayBase } from "../../test/threeDayCalendarBase";
import { savedBaseBlock } from "./baseWeekProgress";
import { createDateOnly } from "./dates";
import { acceptedFirstBaseWeekCheck } from "./firstBaseWeekAccount";
import { addDays } from "./rehearsalWeekCalendar";
import { threeDayAcceptanceHold } from "./threeDayCalendarAccount";

describe("saved recent evidence to accept a three-day race calendar", () => {
  const ready = readyThreeDayBase(createDateOnly("2025-09-03"));
  const state = savedBaseBlock(ready.week, ready)!;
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
