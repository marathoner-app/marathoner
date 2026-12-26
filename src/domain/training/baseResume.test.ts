import { describe, expect, it } from "vitest";
import { createDateOnly as date } from "./dates";
import { FIRST_BASE_WEEK_VERSION } from "./firstBaseWeek";
import {
  acceptedFirstBaseWeek, acceptedFirstBaseWeekCheck, decodeSavedFirstBaseWeek, type SavedFirstBaseWeek,
} from "./firstBaseWeekAccount";
import { baseCalendarStart, type BaseWeekCheckAction } from "./baseWeekCheck";
import { savedBaseBlock } from "./baseWeekProgress";
import { threeDayAcceptanceHold } from "./threeDayCalendarAccount";

function start(easy = 20, longer = 20) {
  return acceptedFirstBaseWeek({
    version: FIRST_BASE_WEEK_VERSION, reviewDate: date("2026-11-09"), weekStart: date("2026-11-09"),
    source: { kind: "reported" },
    input: {
      outings: [{ day: "tuesday", minutes: easy }, { day: "thursday", minutes: easy }, { day: "sunday", minutes: longer }],
      longerDay: "sunday", mode: { kind: "run_walk", runSeconds: 90, walkSeconds: 60 },
      weeks: ["comfortable_full", "travel_miss", "comfortable_full"],
      ready: true, repeatable: true, safety: "clear",
    },
  }, 1);
}

const block = (saved: SavedFirstBaseWeek) => savedBaseBlock(saved.week, saved)!;
function accept(saved: SavedFirstBaseWeek, choice: BaseWeekCheckAction["choice"], today: string,
  answers: Partial<BaseWeekCheckAction> = {}) {
  const week = block(saved)?.week ?? saved.week;
  const next = acceptedFirstBaseWeekCheck(saved, {
    choice, safety: "clear", repeatable: true,
    results: week.workouts.map(({ date }) => ({ date, outcome: "comfortable" })), ...answers,
  }, date(today));
  return decodeSavedFirstBaseWeek(JSON.parse(JSON.stringify(next)));
}

describe("Dated base returns and familiar lighter weeks", () => {
  it("resumes from a Wednesday on the next full set of usual days and continues from those dates", () => {
    const opening = start();
    const resumed = accept(opening, "resume", "2026-11-18");
    const { week, reportedChecks } = block(resumed);
    expect(week.workouts.map(run => run.date)).toEqual(["2026-11-24", "2026-11-26", "2026-11-29"]);
    expect(week.workouts.map(run => run.minutes)).toEqual([20, 20, 22]);
    expect(baseCalendarStart(opening.weekStart, opening.week, week)).toBe("2026-11-23");
    expect(week.mode).toEqual(opening.week.mode);
    expect(reportedChecks).toHaveLength(1);
    expect(reportedChecks[0].reviewedWeek).toEqual(opening.week);
    const next = accept(resumed, "build", "2026-11-29");
    expect(block(next).week.workouts.map(run => run.date)).toEqual(["2026-12-01", "2026-12-03", "2026-12-06"]);
    expect(block(next).week.totalMinutes).toBe(64);
    expect(next.followUp).toEqual(resumed.followUp);
    const later = accept(next, "resume", "2026-12-22");
    expect(block(later).week.workouts[0].date).toBe("2026-12-22");
    expect(block(later).reportedChecks).toHaveLength(3);
  });

  it("never grows after a gap or uses fresh dates to bypass safety and repeatability", () => {
    const opening = start();
    expect(() => accept(opening, "resume", "2026-11-17")).toThrow();
    expect(() => accept(opening, "build", "2026-11-18")).toThrow();
    expect(() => accept(opening, "resume", "2026-11-18", { safety: "concern" })).toThrow();
    expect(() => accept(opening, "resume", "2026-11-18", { repeatable: false })).toThrow();
    expect(() => accept(opening, "resume", "2026-11-18", {
      results: opening.week.workouts.map(({ date }) => ({ date, outcome: "difficult" })),
    })).toThrow();
    const resumed = accept(opening, "resume", "2026-11-18");
    expect(() => decodeSavedFirstBaseWeek({ ...resumed, followUp: { ...resumed.followUp, reviewDate: "2026-12-01" } })).toThrow();
  });

  it("uses a familiar duration after travel instead of carrying a missed increase forward", () => {
    const opening = start();
    const resumed = accept(opening, "resume", "2026-11-18", {
      results: opening.week.workouts.map(({ date, longer }) => ({
        date, outcome: longer ? "travel_miss" : "comfortable",
      })),
    });
    expect(block(resumed).week.workouts.map(run => run.minutes)).toEqual([20, 20, 20]);
    expect(block(resumed).lastCheck.action.results[2].outcome).toBe("travel_miss");
  });

  it("requires a real comfortable hour and a following reported lighter week before marathon acceptance", () => {
    const full = accept(start(30, 60), "ease", "2026-11-15");
    const familiarMinutes = 35 + 52 / 60;
    for (const minutes of [0, 60, 90, 35.001]) {
      expect(() => accept(full, "start_bridge_familiar", "2026-11-22", { familiarMinutes: minutes })).toThrow();
    }
    expect(() => accept(full, "start_bridge_familiar", "2026-11-22", {
      familiarMinutes, results: block(full).week.workouts.map(({ date }) => ({ date, outcome: "changed_rhythm" })),
    })).toThrow();
    const lighter = accept(full, "start_bridge_familiar", "2026-11-22", { familiarMinutes });
    expect(block(lighter).week.workouts.map(run => run.minutes)).toEqual([30, 30, familiarMinutes]);
    expect(threeDayAcceptanceHold(block(lighter), familiarMinutes, date("2026-11-29"))).toBeTruthy();
    const paired = accept(lighter, "repeat_bridge_long", "2026-11-29");
    expect(block(paired).week.workouts.map(run => run.minutes)).toEqual([30, 30, 60]);
    expect(threeDayAcceptanceHold(block(paired), familiarMinutes, date("2026-12-06"))).toBeNull();
    const restarted = accept(paired, "resume", "2026-12-09");
    expect(block(restarted).week.workouts.map(run => run.minutes)).toEqual([30, 30, familiarMinutes]);
    expect(threeDayAcceptanceHold(block(restarted), familiarMinutes, date("2026-12-15"))).toBeTruthy();
    expect(block(restarted).reportedChecks).toHaveLength(4);
  });
});
