import { describe, expect, it } from "vitest";
import { createDateOnly } from "./dates";
import { nextFourDayPlan } from "./fourDayAccountPlan";
import type { FourDayFitInput } from "./fourDayFit";
import {
  baseIssue, baseOutings, baseStart, calendarDays, decodePersonalFourDay, personalVersion, patternIssue, personalComparison, rhythmEstablished,
  type BaseChoice, type FourDayFacts,
} from "./fourDayPersonal";

const today = createDateOnly("2027-01-04");
const facts: FourDayFacts = {
  today, available: calendarDays, longDay: "sunday", weekly: 32, longest: 14,
  race: null, history: [], hold: null, digest: "",
};
const fit: FourDayFitInput = {
  usualMiles: [6, 6, 6, 14], repeatableWeeklyMiles: 35, repeatableEasyRunMiles: 7, repeatableLongRunMiles: 14,
  weeklyRhythmConfirmed: true, spacingConfirmed: true, earliestStartDate: today,
  elapsedSecondsPerMile: 600, dayLimitsMinutes: [null, null, null, null],
};
const race = "2027-05-23";
const answers = ["usual", "recovery", "usual", "usual"];

describe("personal four-day schedule", () => {
  it("credits planned recovery and a comfortable return without overlooking unanswered weeks", () => {
    expect(rhythmEstablished(answers)).toBe(true);
    expect(rhythmEstablished(["usual", "travel", "usual", "usual"])).toBe(true);
    expect(rhythmEstablished(["usual", "usual", "usual", "travel"])).toBe(false);
    expect(rhythmEstablished(["usual", "travel", "travel", "usual"])).toBe(false);
    expect(rhythmEstablished(["building", "building", "usual", "usual"])).toBe(false);
    const partial = new Array<string>(4);
    partial[3] = "usual";
    expect(rhythmEstablished(partial)).toBe(false);
  });
  it("distinguishes a day mismatch from a missing rhythm and respects a different preferred day", () => {
    const saturday = { ...facts, longDay: "saturday" as const };
    expect(patternIssue(saturday)).toContain("another pattern");
    expect(personalComparison(saturday, fit, race, [], []).inputIssues).toEqual([patternIssue(saturday)]);
    expect(personalComparison(facts, fit, race, [], []).inputIssues[0]).toContain("weekly long run");
    const base: BaseChoice = { kind: "base", start: today, days: calendarDays, miles: [7, 6, 11, 6], donor: "tuesday" };
    expect(baseIssue(saturday, base)).toBeNull();
    expect(baseOutings(base, "saturday").map(run => [run.day, run.miles, run.purpose])).toEqual([
      ["tuesday", 6, "easy"], ["thursday", 6, "easy"], ["saturday", 12, "long"], ["sunday", 6, "easy"],
    ]);
    expect(baseIssue(saturday, { ...base, donor: "saturday" })).toBeTruthy();
    expect(baseIssue(saturday, { ...base, miles: [1, 6, 11, 6] })).toBeTruthy();
    expect(baseIssue(saturday, { ...base, miles: [6, 6, 14, 6] })).toContain("longest");
    expect(baseStart(createDateOnly("2027-01-05"), calendarDays)).toBe(today);
    expect(baseStart(createDateOnly("2027-01-06"), calendarDays)).toBe("2027-01-11");
  });
  it("uses the saved longest outing, checks spacing, and keeps the two compatible priorities", () => {
    const compare = (profile: FourDayFacts, input = fit) => personalComparison(profile, input, race, answers, []);
    expect(compare(facts).recommended.map(o => o.priority)).toEqual(["weeklyMiles", "longRun"]);
    expect(compare({ ...facts, longest: 9 }).recommended).toHaveLength(0);
    expect(compare(facts, { ...fit, spacingConfirmed: false }).inputIssues[0]).toContain("Saturday");
    expect(compare({ ...facts, hold: "Review symptoms" }).recommended).toHaveLength(0);
    expect(personalComparison(facts, fit, "2027-05-22", answers, []).inputIssues[0]).toContain("Sunday");
  });
  it("checks all eight calendars for conflicts right up to the race, without blocking rest dates", () => {
    const blocked = personalComparison(facts, fit, race, answers, ["2027-01-05", "2027-05-22", race]);
    expect(blocked.unavailable).toHaveLength(8);
    for (const { conflicts } of blocked.unavailable) {
      expect(conflicts).toEqual(expect.arrayContaining([
        expect.objectContaining({ week: 1, date: "2027-01-05" }),
        expect.objectContaining({ week: 20, date: "2027-05-22" }),
        expect.objectContaining({ week: 20, date: race, reason: "Race day is unavailable." }),
      ]));
    }
    expect(personalComparison(facts, fit, race, answers, [today]).recommended).toHaveLength(2);
  });
});

it("reads legacy plans and rejects impossible saved date changes", () => {
  const legacy = { version: personalVersion, revision: 1, base: null,
    race: nextFourDayPlan(null, { kind: "accept", opening: "30/12", split: "similar", raceDate: race,
      priority: "longRun", fit }, today) };
  expect(decodePersonalFourDay(legacy)).toEqual(legacy);
  const move = { kind: "move", date: "2027-01-05", to: "2027-01-06", confirmed: true };
  const saved = { ...legacy, revision: 2, dateChanges: [move], unavailable: [] };
  expect(decodePersonalFourDay(saved)).toEqual(saved);
  expect(() => decodePersonalFourDay({ ...saved, unavailable: [move.to] })).toThrow();
  expect(() => decodePersonalFourDay({ ...saved, revision: 3, dateChanges: [move, move] })).toThrow();
  expect(() => decodePersonalFourDay({ ...saved, dateChanges: [{ kind: "skip", date: race }] })).toThrow();
});

describe("the four Sundays behind the opening week", () => {
  const dates = ["2026-12-13", "2026-12-20", "2026-12-27", "2027-01-03"].map(createDateOnly);
  function logged(long: (number | null)[], miles = [34, 35, 26, 35]) {
    return { ...facts, history: dates.map((date, i) => ({
      date, miles: miles[i], longMiles: long[i], completedLong: false,
    })) };
  }
  const regular = ["usual", "usual", "recovery", "usual"];
  it("keeps the actual cutback, asks about unexplained dips and separates alternating Sundays", () => {
    const routine = logged([10, 10, 7, 10]);
    expect(personalComparison(routine, fit, race, regular, []).recommended.map(o => o.calendar.opening)).toEqual(["30/10"]);
    expect(personalComparison(routine, fit, race, ["usual", "usual", "", "usual"], []).recommended).toEqual([]);
    expect(routine.history[2]).toMatchObject({ miles: 26, longMiles: 7 });
    const alternating = logged([12, 5, 12, 5]);
    for (const answers of [["usual", "recovery", "usual", "recovery"], Array(4).fill("usual")]) {
      expect(personalComparison(alternating, fit, race, answers, []).recommended).toEqual([]);
    }
    expect(personalComparison(logged([14, 14, 8, 14]), fit, race, regular, []).recommended).toHaveLength(2);
  });

  it("needs two usual return runs and preserves travel without inventing a long outing", () => {
    const back = logged([10, null, 10, 10], [30, 18, 30, 30]);
    const history = ["usual", "travel", "usual", "usual"];
    expect(personalComparison(back, fit, race, history, []).recommended[0].calendar.opening).toBe("30/10");
    expect(back.history[1]).toMatchObject({ miles: 18, longMiles: null });
    expect(personalComparison(logged([10, 10, null, 10]), fit, race,
      ["usual", "usual", "travel", "usual"], []).inputIssues[0]).toContain("two comfortable");
    expect(rhythmEstablished(["usual", "travel", "recovery", "usual"])).toBe(false);
  });

  it("asks about the exact repeatable split without overriding time or date conflicts", () => {
    const routine = logged([14, 14, 8, 14], [30, 32, 26, 32]);
    const review = personalComparison(routine, fit, race, regular, []);
    expect(review.recommended.map(o => o.calendar.opening)).toEqual(["30/12"]);
    expect(review.pending.map(o => o.calendar.opening)).toEqual(["35/14"]);
    const approved = [[7, 7, 7, 14] as const];
    expect(personalComparison(routine, fit, race, regular, [], undefined, approved).recommended).toHaveLength(2);
    expect(personalComparison(routine, fit, race, regular, [], undefined, [[6, 9, 6, 14]]).pending).toHaveLength(1);
    expect(personalComparison(routine, { ...fit, dayLimitsMinutes: [null, null, null, 180] }, race,
      regular, [], undefined, approved).recommended).toHaveLength(0);
    expect(personalComparison(routine, fit, race, regular, [race], undefined, approved).recommended).toHaveLength(0);
  });
});
