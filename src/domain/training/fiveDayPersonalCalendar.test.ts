import { describe, expect, it } from "vitest";
import { createDateOnly } from "./dates";
import { compareFiveDayRace, decideRace, decodeRace, fiveDayRaceOutings, isRaceAction, pendingPickups, reviewNumber,
  type RaceComparison, type ReviewFacts, type WeekReport } from "./fiveDayPersonalCalendar";
import { addDays } from "./rehearsalWeekCalendar";
import { milesToMeters } from "./units";

const date = (offset: number) => addDays(createDateOnly("2026-01-05"), offset);
const digest = "a".repeat(64);
const comparison: RaceComparison = { weekly: 30, easy: 6, long: 12, spacing: true, weeklyLongRun: true, raceAvailable: true,
  pace: 10, raceDate: date(146), limits: {}, unavailable: [] };
const facts: ReviewFacts = {
  start: date(0), available: ["tuesday", "wednesday", "thursday", "saturday", "sunday"], longDay: "sunday",
  pace: 10, weeklyMeters: milesToMeters(30), longestMeters: milesToMeters(16), targets: [], completed: 5,
  actualMiles: 32, optionalMiles: 2, blocked: null, digest,
};
const accept = { kind: "accept", comparison, comfortable: true, digest } as const;
const plan = decideRace({ facts, plan: null }, accept, date(6));
const week = { ...facts, start: date(7) };
const report: WeekReport = { kind: "report", week: 1, feel: "comfortable", repeatable: true, digest };
const pending = decideRace({ facts: week, plan }, report, date(13));
const choice = { kind: "choice", pickups: true, digest } as const;

describe("the signed-in five-day marathon calendar", () => {
  it("checks a familiar Sunday separately from a one-off long run and optional miles", () => {
    const compare = (change: Partial<RaceComparison>) => compareFiveDayRace(facts, { ...comparison, ...change }, date(6)).reasons;
    expect(compare({ long: 9 })).toEqual([expect.stringContaining("gap of 3 miles")]);
    expect(compare({ raceDate: date(145) })).toEqual([expect.stringContaining("Sunday races")]);
    expect(compare({ raceDate: date(153) })).toEqual([expect.stringContaining("more base")]);
    expect(compare({ raceDate: date(139) })).toEqual([expect.stringContaining("before your earliest")]);
    expect(compare({ limits: { thursday: 70 } })).toEqual([expect.stringContaining("Week 15")]);
    expect(compare({ pace: null, limits: { sunday: 210 } })).toEqual([expect.stringContaining("elapsed pace")]);
    expect(compare({ unavailable: [date(146)] })).toEqual([expect.stringContaining("marathon")]);
    expect(compare({ spacing: false, raceAvailable: false, weeklyLongRun: false })).toHaveLength(3);
    expect(compareFiveDayRace({ ...facts, longDay: "saturday", available: [] }, comparison, date(6)).reasons).toHaveLength(100);
    expect(() => decideRace({ facts, plan: null }, accept, date(5))).toThrow(/Finish/);
    expect(() => decideRace({ facts, plan: null }, accept, date(9))).toThrow(/earliest/);
  });

  it("keeps all 100 workouts unchanged when the runner stays easy or the invitation expires", () => {
    const allEasy = decideRace({ facts: week, plan: pending }, { ...choice, pickups: false }, date(14));
    expect(fiveDayRaceOutings(decodeRace(allEasy))).toEqual(fiveDayRaceOutings(plan));
    expect(fiveDayRaceOutings(allEasy)).toHaveLength(100);
    expect(fiveDayRaceOutings(allEasy).at(-1)).toMatchObject({ date: date(146), purpose: "race", targetDistance: 42195 });
    expect(reviewNumber(allEasy, date(14))).toBe(2);
    expect(reviewNumber(pending, date(15))).toBe(2);
    expect(() => decideRace({ facts: week, plan: pending }, choice, date(15))).toThrow(/no longer fits/);
  });

  it("withholds faster work after hard running, concerns, incomplete recovery or changed evidence", () => {
    for (const patch of [{ feel: "hard" }, { feel: "concern" }, { repeatable: false }] as const) {
      const reported = decideRace({ facts: week, plan }, { ...report, ...patch }, date(13));
      expect(pendingPickups(reported, date(13))).toBe(false);
      expect(() => decideRace({ facts: week, plan: reported }, choice, date(13))).toThrow();
    }
    for (const updated of [{ ...week, blocked: "Check your matches" }, { ...week, digest: "b".repeat(64) }]) {
      expect(() => decideRace({ facts: updated, plan: pending }, { ...choice, digest: updated.digest }, date(13))).toThrow();
    }
    expect(() => decideRace({ facts: week, plan }, report, date(12))).toThrow();
    expect(() => decideRace({ facts: week, plan: pending }, report, date(13))).toThrow();
    expect(isRaceAction({ ...choice, week: 2 })).toBe(false);
    expect(isRaceAction({ ...accept, comparison: { ...comparison, limits: { thursday: -1 } } })).toBe(false);
    expect(() => decodeRace({ ...pending, revision: 99 })).toThrow();
  });
});
