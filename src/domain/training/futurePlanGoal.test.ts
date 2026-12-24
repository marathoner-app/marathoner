import { describe, expect, it } from "vitest";
import { createDateOnly } from "./dates";
import { calendarDays, personalComparison, type FourDayFacts } from "./fourDayPersonal";
import { currentComparison, decodeGoal, fourDayMilestone, goalMilestone, isFuturePlanGoal, type GoalComparison } from "./futurePlanGoal";

const facts: FourDayFacts = {
  today: createDateOnly("2026-01-05"), available: calendarDays, longDay: "sunday", weekly: 30, longest: 12,
  hold: null, digest: "a".repeat(64), history: [], race: null,
};
const comparison: GoalComparison = {
  digest: facts.digest, sourceRevision: 1, raceDate: createDateOnly("2026-05-24"),
  history: ["usual", "recovery", "usual", "usual"], unavailable: [], wednesdayLimit: null,
  fit: { usualMiles: [6, 6, 6, 12], repeatableWeeklyMiles: 30, repeatableEasyRunMiles: 6, repeatableLongRunMiles: 12,
    weeklyRhythmConfirmed: true, spacingConfirmed: true, earliestStartDate: facts.today,
    dayLimitsMinutes: [null, 60, null, null], elapsedSecondsPerMile: 600 },
};

describe("future plan goals", () => {
  it("uses available days before distance and keeps time-based runners in their own units", () => {
    expect(goalMilestone("four", ["tuesday", "thursday", "sunday"], "sunday", 3)).toContain("Saturday");
    expect(goalMilestone("five", calendarDays, "sunday", 4)).toContain("Wednesday");
    expect(goalMilestone("four", calendarDays, "sunday", 3)).toContain("fourth easy day");
    expect(goalMilestone("four", calendarDays, "saturday", 4)).toContain("Sunday");
    expect(goalMilestone("five", [...calendarDays, "wednesday"], "sunday", 4)).toContain("without adding");
  });

  it("shows the limiting week and reevaluates the full comparison when a limit changes", () => {
    const compare = (fit: GoalComparison["fit"]) => fourDayMilestone(
      personalComparison(facts, fit, comparison.raceDate, comparison.history, []));
    expect(compare(comparison.fit)).toContain("70 min needed, 60 min available");
    expect(compare({ ...comparison.fit, dayLimitsMinutes: [null, 70, null, null] })).toContain("fits all 20 weeks");
    expect(compare({ ...comparison.fit, repeatableWeeklyMiles: 24 })).toContain("24 miles");
  });

  it("drops old evidence without discarding the target", () => {
    const saved = decodeGoal({ target: "four", revision: 2, comparison });
    expect(currentComparison(saved, facts, 1)).toEqual(comparison);
    expect(currentComparison(saved, facts, 2)).toBeNull();
    expect(currentComparison(saved, { ...facts, digest: "b".repeat(64) }, 1)).toBeNull();
    expect(currentComparison(saved, { ...facts, hold: "Wait" }, 1)).toBeNull();
    expect(saved.target).toBe("four");
    expect(decodeGoal({ target: null, comparison: null, revision: 3 }).target).toBeNull();
  });

  it("rejects consent, calendar writes and malformed or unversioned data", () => {
    for (const value of [{ target: null, comparison }, { target: "six", comparison },
      { target: "four", comparison: { ...comparison, confirmed: true } },
      { target: "four", comparison: { ...comparison, history: ["usual"] } },
      { target: "four", comparison: null, workouts: [] }]) {
      expect(isFuturePlanGoal(value)).toBe(false);
    }
    expect(() => decodeGoal({ target: "five", comparison })).toThrow();
  });
});

it("retains reviewed distances without carrying a higher-week confirmation or grandfathering a travel gap", () => {
  const weeks = ["2025-12-14", "2025-12-21", "2025-12-28", "2026-01-04"].map((date, index) => ({
    date: createDateOnly(date), miles: [34, 26, 35, 35][index], longMiles: index === 1 ? 8 : 14,
  }));
  const review = { ...comparison, weeks };
  const record = { revision: 1, target: "four", comparison: review };
  const current = { ...facts, history: weeks.map(w => ({ ...w, completedLong: false })) };
  expect(currentComparison(decodeGoal(record), current, 1)).toEqual(review);
  expect(() => decodeGoal({ ...record, comparison: { ...review, confirmedOpening: [7, 7, 7, 14] } })).toThrow();
  const prior = decodeGoal({ ...record, comparison: { ...comparison, history: ["usual", "usual", "travel", "usual"] } });
  expect(currentComparison(prior, current, 1)).toBeNull();
  expect(prior.target).toBe("four");
});
