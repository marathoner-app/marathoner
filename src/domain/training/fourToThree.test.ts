import { describe, expect, it } from "vitest";
import { createDateOnly } from "./dates";
import { calendarDays, personalComparison, type FourDayFacts } from "./fourDayPersonal";
import { candidatePairs, compareFourToThree, isFourToThreeStart, type FourToThreeStart } from "./fourToThree";
import { addDays } from "./rehearsalWeekCalendar";
import { decodeSavedThreeDayCalendar } from "./threeDayCalendarAccount";
import { personalThreeDayOutings } from "./threeDayPersonalCalendar";

const date = (n: number) => addDays(createDateOnly("2026-01-05"), n);
const facts: FourDayFacts = {
  today: date(0), available: calendarDays, longDay: "sunday", weekly: 30, longest: 12, race: null,
  hold: null, digest: "a".repeat(64),
  history: [-22, -15, -8, -1].map(n => ({ date: date(n), miles: 0, longMiles: null, completedLong: false })),
};
const start: FourToThreeStart = {
  kind: "finish", sourceRevision: 0, digest: facts.digest, raceDate: date(139), history: ["usual", "recovery", "usual", "usual"],
  growingDay: "thursday", longerDate: date(-22), familiarLongMinutes: 45, cutoffMinutes: 360,
  mode: { kind: "run_walk", runSeconds: 90, walkSeconds: 60 }, unavailable: [], confirmed: true,
  fit: { usualMiles: [6, 6, 6, 12], repeatableWeeklyMiles: 30, repeatableLongRunMiles: 12, repeatableEasyRunMiles: 6,
    weeklyRhythmConfirmed: true, spacingConfirmed: true, earliestStartDate: date(0),
    elapsedSecondsPerMile: 600, dayLimitsMinutes: [null, null, null, null] },
};

describe("choice from the same four-day routine", () => {
  it("checks both complete calendars and keeps the runner’s chosen rhythm", () => {
    const four = personalComparison(facts, start.fit, start.raceDate, start.history, []);
    expect(four.recommended[0].calendar.weeks[0].miles).toEqual([6, 6, 6, 12]);
    const { calendar, plan } = compareFourToThree(facts, start);
    expect(calendar.weeks).toHaveLength(20);
    expect(calendar.weeks[0].workouts.map(run => run.minutes)).toEqual([30, 30, 60]);
    expect(calendar.weeks[1].workouts.at(-1)?.minutes).toBe(45);
    expect(calendar.longestWeekday?.minutes).toBe(55);
    expect(calendar.peakLongRun?.minutes).toBe(210);
    expect(decodeSavedThreeDayCalendar(plan)).toEqual(plan);
    expect(plan).toMatchObject({ longerDate: date(-22), lighterDate: date(-15), mode: start.mode });
    expect(personalThreeDayOutings(plan!).every(o => o.notes.includes("Run 90 seconds, then walk 60 seconds"))).toBe(true);
    const base = compareFourToThree(facts, { ...start, sourceRevision: 1, mode: { kind: "continuous" } });
    expect(base.calendar).toEqual(calendar);
    expect(personalThreeDayOutings(base.plan!).every(o => o.kind === "run")).toBe(true);
  });

  it("checks later limits independently and allows either weekday to grow", () => {
    const fit = { ...start.fit, dayLimitsMinutes: [null, 60, 0, 210] as const };
    expect(personalComparison(facts, fit, start.raceDate, start.history, []).recommended).toEqual([]);
    expect(compareFourToThree(facts, { ...start, fit, unavailable: [date(5)] }).plan).toBeTruthy();
    const tight = { ...fit, dayLimitsMinutes: [null, 45, null, 210] as const };
    expect(compareFourToThree(facts, { ...start, fit: tight }).reasons.join(" ")).toContain("Week 11");
    expect(compareFourToThree(facts, { ...start, fit: tight, growingDay: "tuesday" }).plan).toBeTruthy();
    const limited = { ...start.fit, dayLimitsMinutes: [null, null, null, 200] as const };
    expect(personalComparison(facts, limited, start.raceDate, start.history, []).recommended.length).toBeGreaterThan(0);
    expect(compareFourToThree(facts, { ...start, fit: limited }).reasons.join(" ")).toContain("Week 17");
  });

  it("never invents a completed pair, ignores a hold, or shortens the calendar", () => {
    expect(candidatePairs(facts, ["usual", "travel", "usual", "recovery"])).toHaveLength(1);
    for (const patch of [{ confirmed: false }, { familiarLongMinutes: 60 }, { longerDate: date(-15) },
      { history: ["usual", "travel", "usual", "usual"] as FourToThreeStart["history"] },
      { unavailable: [date(139)] }, { unavailable: [date(115)] }, { raceDate: date(132) }, { raceDate: date(146) },
      { digest: "b".repeat(64) }, { cutoffMinutes: -1 }]) {
      expect(compareFourToThree(facts, { ...start, ...patch }).plan).toBeNull();
    }
    expect(compareFourToThree({ ...facts, hold: "Review pain" }, start).plan).toBeNull();
    expect(compareFourToThree({ ...facts, available: ["sunday"] }, start).plan).toBeNull();
    expect(isFourToThreeStart({ ...start, extra: true })).toBe(false);
    expect(isFourToThreeStart({ ...start, mode: { kind: "run_walk" } })).toBe(false);
  });
});
