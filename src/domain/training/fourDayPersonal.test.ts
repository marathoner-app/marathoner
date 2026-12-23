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
