import { fiveDayHold, fiveDaySchedule } from "./fiveDayAdjustments";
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

describe("accepted five-day adjustments", () => {
  const move = { kind: "date", digest, change: { kind: "move", date: date(10), to: date(11), confirmed: true } } as const;
  const skip = (n: number) => ({ kind: "date", digest, change: { kind: "skip", date: date(n) } } as const);

  it("keeps the original slot on Friday and protects blocked days, spacing, pickups and the race", () => {
    const moved = decideRace({ facts: week, plan }, move, date(8));
    const runs = fiveDayRaceOutings(decodeRace(moved));
    expect(runs[2]).toMatchObject({ originalDate: date(10), date: date(11), targetDistance: milesToMeters(6) });
    expect(runs.slice(3)).toEqual(fiveDayRaceOutings(plan).slice(3));
    expect(() => decideRace({ facts: week, plan: moved }, skip(10), date(8))).toThrow();
    expect(() => decideRace({ facts: week, plan }, move, date(10))).toThrow();
    expect(isRaceAction({ ...move, change: { ...move.change, confirmed: false } })).toBe(false);
    for (const n of [8, 9, 12, 129, 143]) {
      expect(() => decideRace({ facts: week, plan }, { ...move, change: { ...move.change, date: date(n), to: date(n + 1) } }, date(7))).toThrow();
    }
    for (const patch of [{ unavailable: [date(11)] }, { limits: { friday: 59 } }, { limits: { friday: 60 }, pace: null }]) {
      const restricted = { ...plan, accepted: { ...accept, comparison: { ...comparison, ...patch } } };
      expect(() => decideRace({ facts: week, plan: restricted }, move, date(7))).toThrow();
    }
    const pickups = decideRace({ facts: week, plan: pending }, choice, date(14));
    expect(() => decideRace({ facts: week, plan: pickups }, skip(15), date(14))).toThrow();
    for (const n of [13, 141, 146]) expect(() => decideRace({ facts: week, plan }, skip(n), date(7))).toThrow();
  });

  it("preserves planned skips without using a shortened week to unlock pickups", () => {
    for (const n of [9, 15]) {
      const skipped = decideRace({ facts: week, plan }, skip(n), date(7));
      const reviewed = decideRace({ facts: week, plan: skipped }, report, date(13));
      expect(pendingPickups(decodeRace(reviewed), date(14))).toBe(false);
      expect(() => decideRace({ facts: week, plan: reviewed }, choice, date(14))).toThrow();
      expect(fiveDayRaceOutings(reviewed).find(run => run.date === date(n))?.skipped).toBe(true);
      expect(() => decodeRace({ ...skipped, dateChanges: [skip(13).change] })).toThrow();
    }
  });

  it("requires the weekly answer, recent efforts and approval of the exact distances before Tuesday", () => {
    const recent = { ...facts, start: date(14), difficultDates: [date(17), date(20)] };
    const hold: WeekReport = { ...report, week: 2, feel: "hard", repeatable: false, hold: { version: 1, miles: [4, 2, 6, 6, 12] } };
    expect(isRaceAction(hold)).toBe(true);
    expect(isRaceAction({ ...hold, hold: { version: 2, miles: hold.hold!.miles } })).toBe(false);
    for (const difficultDates of [[], [date(17)]]) {
      expect(() => decideRace({ facts: { ...recent, difficultDates }, plan: pending }, hold, date(20))).toThrow();
    }
    const review = { facts: recent, plan: pending };
    expect(() => decideRace(review, { ...hold, feel: "comfortable" }, date(20))).toThrow();
    expect(() => decideRace(review, hold, date(22))).toThrow();
    const altered = { ...hold, hold: { version: 1 as const, miles: [4, 2, 7, 6, 12] } };
    expect(() => decideRace(review, altered, date(20))).toThrow();
    const unchanged = decideRace(review, { ...report, week: 2, feel: "hard" }, date(20));
    expect(fiveDayRaceOutings(unchanged)).toEqual(fiveDayRaceOutings(plan));
    const held = decideRace(review, hold, date(21));
    expect(() => decodeRace({ ...held, reports: [report, altered] })).toThrow();
    const skipped = decideRace({ facts: recent, plan: held }, skip(23), date(21));
    const saved = fiveDayRaceOutings(decodeRace(skipped));
    expect(saved[11]).toMatchObject({ skipped: true, targetDistance: milesToMeters(2) });
    expect(saved[14].targetDistance).toBe(milesToMeters(12));
    expect(saved.slice(15)).toEqual(fiveDayRaceOutings(plan).slice(15));
  });
});

it("keeps recovery, peak, taper and race weeks intact and compares against the last approved targets", () => {
  for (const n of [1, 3, 7, 11, 15, 16, 17, 18, 19]) expect(fiveDayHold(plan, n)).toBeNull();
  const preview = fiveDayHold(plan, 2)!;
  expect(preview.changes).toEqual([
    { date: date(23), before: 3, after: 2 }, { date: date(27), before: 13, after: 12 },
  ]);
  const held = { ...plan, reports: [report, { ...report, week: 2, hold: preview.decision }] };
  expect(fiveDaySchedule(held)[2].total).toBe(30);
  expect(fiveDaySchedule(held)[3].total).toBe(26);
});
