import { describe, expect, it } from "vitest";
import { createDateOnly } from "./dates";
import { buildFiveDayOpening, type FiveDayOpeningLimits, type FiveDayScenario } from "./fiveDayOpening";
import { acceptFiveDayCheck, evaluateFiveDayTrainingCheck, type FiveDayCheckInput } from "./fiveDayTrainingCheck";

function practice(scenario: FiveDayScenario): FiveDayCheckInput {
  const opening = buildFiveDayOpening(scenario).options[0];
  return {
    opening, openingStartDate: createDateOnly("2027-01-04"),
    raceDate: scenario === "four-day" ? createDateOnly("2027-05-23") : null,
    reports: Object.fromEntries(opening.days.filter(row => row.miles > 0).map(({ day, miles }) =>
      [day, { outcome: "completed", actualMiles: miles }])),
    feel: "manageable", wouldRepeat: true, wantsFaster: false, growDay: null,
  };
}
const split = practice("four-day");
const familiar = practice("seven-day");
const tryEffort = { ...split, wantsFaster: true };
const growThursday = { ...familiar, growDay: "thursday" as const };

describe("the first five-day Training Check", () => {
  it("previews a dated all-easy hold by default and keeps the chosen race", () => {
    const { hold, change, credit } = evaluateFiveDayTrainingCheck(split);
    expect(credit.requiredCompleted).toBe(5);
    expect(change).toBeNull();
    expect(hold).toMatchObject({ kind: "hold", startDate: "2027-01-11", raceDate: "2027-05-23",
      previousTotalMiles: 30, totalMiles: 30, workout: null, conflicts: [] });
    expect(hold.days.filter(row => row.miles > 0).every(row => row.effort === "easy")).toBe(true);
    expect(hold.days[6]).toMatchObject({ date: "2027-01-17", day: "sunday", miles: 12, deltaMiles: 0 });
  });

  it.each([
    { feel: null }, { wouldRepeat: null }, { wouldRepeat: false }, { feel: "hard" },
  ] as const)("holds each runner with feedback %j, even after all required runs were completed", answers => {
    for (const example of [tryEffort, growThursday]) {
      const input = { ...example, ...answers };
      const { hold, change, reasons } = evaluateFiveDayTrainingCheck(input);
      expect(change).toBeNull();
      expect(reasons.length).toBeGreaterThan(0);
      expect(acceptFiveDayCheck(input, hold, null)).toEqual(hold);
    }
  });

  it("requires all five separate completions even if extra miles bring a shorter week to 30", () => {
    const input: FiveDayCheckInput = { ...growThursday, reports: {
      ...familiar.reports, wednesday: { outcome: "partial", actualMiles: 2 },
      monday: { outcome: "completed", actualMiles: 4 }, friday: { outcome: "completed", actualMiles: 3 },
    } };
    const { credit, hold, change } = evaluateFiveDayTrainingCheck(input);
    expect(credit).toEqual({ requiredCompleted: 4, requiredTotal: 5, actualMiles: 30, optionalMiles: 7 });
    expect(hold.totalMiles).toBe(24);
    expect(change).toBeNull();
  });

  it("compares a single effort change within Tuesday's four miles only after opt-in", () => {
    const { hold, change } = evaluateFiveDayTrainingCheck(tryEffort);
    expect(change).toMatchObject({ kind: "effort", totalMiles: 30, previousTotalMiles: 30, workout: {
      version: "five-day-controlled-stretches@1", repetitions: 4, seconds: 20, recoverySeconds: 90,
    }, conflicts: [] });
    expect(change?.days.filter(row => row.effort === "stretches")).toEqual([
      { day: "tuesday", date: "2027-01-12", kind: "easy", previousMiles: 4, miles: 4, deltaMiles: 0, effort: "stretches" },
    ]);
    expect(change?.days.every(row => row.deltaMiles === 0)).toBe(true);
    expect(hold.days.some(row => row.effort === "stretches")).toBe(false);
    expect(acceptFiveDayCheck(tryEffort, change!, null)).toEqual(change);
    expect(tryEffort.opening.days.find(day => day.day === "tuesday")?.effort).toBe("easy");
  });

  it.each(["tuesday", "wednesday", "thursday", "saturday"] as const)("can compare one additional mile on %s with holding", growDay => {
    const { hold, change } = evaluateFiveDayTrainingCheck({ ...familiar, growDay });
    expect(hold).toMatchObject({ totalMiles: 24, raceDate: null, conflicts: [] });
    expect(change).toMatchObject({ kind: "mileage", previousTotalMiles: 24, totalMiles: 25, workout: null, raceDate: null, conflicts: [] });
    expect(change?.days.filter(day => day.deltaMiles !== 0)).toEqual([expect.objectContaining({ day: growDay, deltaMiles: 1, effort: "easy" })]);
    expect(change?.days.find(day => day.day === "sunday")).toMatchObject({ miles: 9, deltaMiles: 0 });
  });

  it.each([null, "monday", "friday", "sunday"] as const)("keeps the familiar week if the selected day is not an ordinary run (%s)", growDay => {
    expect(evaluateFiveDayTrainingCheck({ ...familiar, growDay }).change).toBeNull();
  });

  it("does not offer the 24-mile progression from the other seven-day opening", () => {
    const input = { ...growThursday, opening: buildFiveDayOpening("seven-day").options[1], wantsFaster: true };
    expect(evaluateFiveDayTrainingCheck(input)).toMatchObject({ change: null, hold: { totalMiles: 30, workout: null } });
  });

  it.each([
    [{ dayLimitsMinutes: { thursday: 45 } }, "50 minutes", true],
    [{ elapsedMinutesPerMile: null, dayLimitsMinutes: { thursday: 45 } }, "elapsed pace", false],
    [{ unavailableDays: ["thursday"] }, "Thursday is unavailable", false],
    [{ repeatableEasyMiles: 4 }, "ordinary easy run is 4 miles", true],
    [{ repeatableWeeklyMiles: 24 }, "25-mile week exceeds", true],
    [{ spacingConfirmed: false }, "enough recovery", false],
  ] satisfies [FiveDayOpeningLimits, string, boolean][])("checks constraints on both alternatives %#", (limits, conflict, canHold) => {
    const input = { ...growThursday, limits };
    const { hold, change } = evaluateFiveDayTrainingCheck(input);
    expect(change?.conflicts.some(reason => reason.includes(conflict))).toBe(true);
    expect(acceptFiveDayCheck(input, change!, null)).toBeNull();
    expect(Boolean(acceptFiveDayCheck(input, hold, null))).toBe(canHold);
  });

  it("accepts a day exactly at the time limit", () => {
    const input = { ...growThursday, limits: { dayLimitsMinutes: { thursday: 50 } } };
    const { change } = evaluateFiveDayTrainingCheck(input);
    expect(acceptFiveDayCheck(input, change!, null)?.totalMiles).toBe(25);
  });

  it("leaves both the opening log and the scheduled week unchanged when a preview is discarded", () => {
    const before = structuredClone(growThursday);
    const { change } = evaluateFiveDayTrainingCheck(growThursday);
    expect(change?.totalMiles).toBe(25);
    expect(growThursday).toEqual(before);
    expect(evaluateFiveDayTrainingCheck(growThursday).hold.totalMiles).toBe(24);
  });

  it("requires a new review after edits and accepts only one choice from the opening check", () => {
    const { change, hold } = evaluateFiveDayTrainingCheck(growThursday);
    const newerInputs: FiveDayCheckInput[] = [
      { ...growThursday, feel: "hard" }, { ...growThursday, growDay: "saturday" },
      { ...growThursday, limits: { dayLimitsMinutes: { thursday: 45 } } },
      { ...growThursday, reports: { ...familiar.reports, monday: { outcome: "completed", actualMiles: 2 } } },
      { ...growThursday, openingStartDate: createDateOnly("2027-01-11") },
      { ...growThursday, raceDate: createDateOnly("2027-05-23") },
    ];
    for (const newer of newerInputs) {
      expect(acceptFiveDayCheck(newer, change!, null)).toBeNull();
      expect(acceptFiveDayCheck(newer, hold, null)).toBeNull();
    }
    expect(acceptFiveDayCheck(growThursday, { ...change!, totalMiles: 30 }, null)).toBeNull();
    const accepted = acceptFiveDayCheck(growThursday, change!, null);
    expect(accepted?.totalMiles).toBe(25);
    expect(acceptFiveDayCheck(growThursday, hold, accepted)).toBeNull();
    expect(acceptFiveDayCheck(growThursday, change!, accepted)).toBeNull();
  });
});
