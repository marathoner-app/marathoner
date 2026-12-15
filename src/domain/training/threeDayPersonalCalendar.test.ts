import { describe, expect, it } from "vitest";
import { readyThreeDayBase } from "../../test/threeDayCalendarBase";
import { savedBaseBlock } from "./baseWeekProgress";
import { createDateOnly } from "./dates";
import { addDays } from "./rehearsalWeekCalendar";
import { acceptThreeDayCalendar, earliestThreeDayCalendarStart } from "./threeDayCalendarAccount";
import { personalCalendarHold, personalThreeDayOutings } from "./threeDayPersonalCalendar";

describe("moving from a personal base week to marathon training", () => {
  const base = readyThreeDayBase(createDateOnly("2025-03-05"), 1552 / 60);
  const block = savedBaseBlock(base.week, base)!;
  const today = block.week.workouts[2].date;
  const start = earliestThreeDayCalendarStart(block, today);
  const input = {
    earliestStartDate: start, raceDate: addDays(start, 139), fixedDay: "tuesday", growingDay: "thursday", longDay: "sunday",
    familiarLongMinutes: block.completionBridge!.longCycle!.familiarMinutes, dayLimitsMinutes: {}, cutoffMinutes: 360,
  } as const;

  it("keeps the base plan until the final outing and protects the recovery day", () => {
    expect(personalCalendarHold(block, input, addDays(today, -1))).toMatch(/Finish/);
    expect(personalCalendarHold(block, { ...input, fixedDay: "monday" }, today)).toMatch(/recovery day/);
    expect(personalCalendarHold(block, { ...input, raceDate: addDays(input.raceDate, 7) }, today)).toMatch(/another base week/);
    expect(personalCalendarHold(block, input, today)).toBeNull();
  });

  it("preserves seconds, the chosen rhythm, measured outings and the full race distance", () => {
    const saved = acceptThreeDayCalendar(input, "trainingFirstBaseWeek", base.revision, block, today);
    const runs = personalThreeDayOutings(saved);
    expect(runs).toHaveLength(60);
    expect(runs[5]).toMatchObject({ kind: "walk_run", targetDuration: 2152, notes: expect.stringContaining("180 seconds") });
    expect(runs.some(run => run.notes.includes("elapsed time"))).toBe(true);
    expect(runs.at(-1)).toMatchObject({ date: input.raceDate, kind: "run", purpose: "race", targetDistance: 42195 });
    const continuous = personalThreeDayOutings({ ...saved, mode: { kind: "continuous" } });
    expect(continuous[2]).toMatchObject({ kind: "run", purpose: "long", targetDuration: 3600 });
    expect(continuous[0]).toMatchObject({ kind: "run", purpose: "easy", targetDuration: 1800 });
  });
});
