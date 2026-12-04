import { describe, expect, it, vi } from "vitest";
import * as checks from "./fiveDayTrainingCheck";
import { createDateOnly } from "./dates";
import {
  decodeSavedFiveDayAccountWeek, evaluateFiveDayAccountWednesday, isFiveDayAccountMutation,
  nextFiveDayAccountWeek, restoreFiveDayAccountWeek, type FiveDayAccountFeedback, type FiveDayAccountMutation,
} from "./fiveDayAccountWeek";

const monday = createDateOnly("2027-01-11");
const start: FiveDayAccountMutation = { kind: "start" };
const feedback: FiveDayAccountFeedback = {
  feel: "manageable", wouldRepeat: true, wednesdayAvailable: true, wednesdayLimitMinutes: 40,
};
const accept = { ...feedback, kind: "acceptWednesday", reviewedWeekStart: monday } satisfies FiveDayAccountMutation;
const familiar = nextFiveDayAccountWeek(null, start, monday);

describe("the development account's five-day practice week", () => {
  it.each([
    ["2027-01-11", "2027-01-04"], ["2027-01-17", "2027-01-04"], ["2027-01-18", "2027-01-11"],
    ["2027-01-01", "2026-12-21"], ["2028-03-01", "2028-02-21"],
  ])("anchors the opening from the completed week before local date %s", (today, expectedOpening) => {
    expect(nextFiveDayAccountWeek(null, start, createDateOnly(today)).openingStartDate).toBe(expectedOpening);
  });

  it("separates the sample opening's optional load from its held targets and goal", () => {
    const review = evaluateFiveDayAccountWednesday(familiar, feedback);
    expect(review.credit).toEqual({ requiredCompleted: 5, requiredTotal: 5, actualMiles: 26, optionalMiles: 2 });
    expect(familiar).toMatchObject({ revision: 1, goalWeeklyMiles: 30, raceDate: null, accepted: null });
    const week = restoreFiveDayAccountWeek(familiar);
    expect(week.startDate).toBe(monday);
    expect(week.days.map(day => day.miles)).toEqual([0, 4, 3, 4, 0, 4, 9]);
    expect(week.totalMiles).toBe(24);
  });

  it("replays every dated outing in the original 24-mile and approved 25-mile snapshots", () => {
    const approved = nextFiveDayAccountWeek(familiar, accept, monday);
    function targets(saved: typeof familiar) {
      return restoreFiveDayAccountWeek(decodeSavedFiveDayAccountWeek(JSON.parse(JSON.stringify(saved))))
        .days.map(row => [row.date, row.day, row.kind, row.effort, row.miles]);
    }
    const original = [
      ["2027-01-11", "monday", "off", null, 0],
      ["2027-01-12", "tuesday", "easy", "easy", 4],
      ["2027-01-13", "wednesday", "easy", "easy", 3],
      ["2027-01-14", "thursday", "easy", "easy", 4],
      ["2027-01-15", "friday", "off", null, 0],
      ["2027-01-16", "saturday", "easy", "easy", 4],
      ["2027-01-17", "sunday", "long", "easy", 9],
    ];
    expect(targets(familiar)).toEqual(original);
    const revised = original.map(row => row[1] === "wednesday" ? [...row.slice(0, 4), 4] : row);
    expect(targets(approved)).toEqual(revised);
  });

  it("rejects a newer rule that silently moves a mile to Tuesday while keeping the weekly total", () => {
    const saved = nextFiveDayAccountWeek(familiar, accept, monday);
    const evaluate = checks.evaluateFiveDayTrainingCheck;
    const drift = vi.spyOn(checks, "evaluateFiveDayTrainingCheck").mockImplementation(input => {
      const result = evaluate(input);
      if (!result.change) return result;
      const days = result.change.days.map(row => {
        const deltaMiles = row.day === "tuesday" ? 1 : 0;
        return { ...row, deltaMiles, miles: row.previousMiles + deltaMiles };
      });
      return { ...result, change: { ...result.change, days } };
    });
    try {
      expect(() => decodeSavedFiveDayAccountWeek(saved)).toThrow(/original version/);
      expect(() => nextFiveDayAccountWeek(familiar, accept, monday)).toThrow(/original version/);
    } finally {
      drift.mockRestore();
    }
  });

  it("restores exactly one extra mile Wednesday after serialization and keeps the dated opening evidence", () => {
    const before = JSON.stringify(familiar);
    const preview = evaluateFiveDayAccountWednesday(familiar, feedback).change;
    expect(preview?.conflicts).toEqual([]);
    const saved = nextFiveDayAccountWeek(familiar, accept, monday);
    const restored = decodeSavedFiveDayAccountWeek(JSON.parse(JSON.stringify(saved)));
    expect(restored).toEqual(saved);
    expect(restored.revision).toBe(2);
    expect(restoreFiveDayAccountWeek(restored)).toEqual(preview);
    expect(restoreFiveDayAccountWeek(restored).days.filter(run => run.deltaMiles !== 0)).toEqual([
      expect.objectContaining({ date: "2027-01-13", day: "wednesday", miles: 4, deltaMiles: 1 }),
    ]);
    expect(restoreFiveDayAccountWeek(restored).days[6]).toMatchObject({ date: "2027-01-17", miles: 9, kind: "long" });
    expect(restored.reports).toEqual(familiar.reports);
    expect(JSON.stringify(familiar)).toBe(before);
    expect(() => nextFiveDayAccountWeek(restored, accept, monday)).toThrow();
    expect(() => nextFiveDayAccountWeek(restored, start, monday)).toThrow();
  });

  it.each([
    [{ feel: null }, /how the five-day rhythm felt/],
    [{ feel: "hard" }, /unusually hard/],
    [{ wouldRepeat: false }, /not repeat/],
    [{ wouldRepeat: null }, /whether you would repeat/],
    [{ wednesdayAvailable: false }, /unavailable/],
    [{ wednesdayLimitMinutes: 39 }, /40 minutes.*39 minutes/],
    [{ reviewedWeekStart: createDateOnly("2027-01-18") }, /another week/],
  ] as const)("rejects an unsupported change even when submitted directly (%j)", (fields, message) => {
    expect(() => nextFiveDayAccountWeek(familiar, { ...accept, ...fields }, monday)).toThrow(message);
  });

  it("rejects replacement, early acceptance and client-authored histories or workouts", () => {
    expect(() => nextFiveDayAccountWeek(null, accept, monday)).toThrow();
    expect(() => nextFiveDayAccountWeek(familiar, start, monday)).toThrow();
    for (const bad of [
      { ...start, reports: familiar.reports }, { ...accept, raceDate: "2027-05-23" }, { ...accept, previousTotalMiles: 24, totalMiles: 29 },
      { ...accept, reviewedWeekStart: "January" }, { ...accept, wednesdayLimitMinutes: -1 }, { ...accept, wednesdayLimitMinutes: Infinity },
      { kind: "cancel" },
    ]) expect(isFiveDayAccountMutation(bad)).toBe(false);
  });

  it("rejects unreadable persisted goals, schedules, feedback and activity", () => {
    for (const bad of [
      { ...familiar, version: "future" }, { ...familiar, openingStartDate: "2027-01-05" },
      { ...familiar, goalWeeklyMiles: 40 }, { ...familiar, raceDate: monday },
      { ...familiar, reports: { ...familiar.reports, friday: { outcome: "completed", actualMiles: 5 } } },
      { ...familiar, reports: { ...familiar.reports, monday: { outcome: "completed", actualMiles: 8 } } },
      { ...familiar, accepted: accept }, { ...familiar, revision: 2 }, { ...familiar, revision: 9 },
      { ...familiar, revision: 2, accepted: { ...accept, wouldRepeat: false } },
      { ...familiar, revision: 2, accepted: { ...accept, reviewedWeekStart: "2027-02-15" } },
    ]) expect(() => decodeSavedFiveDayAccountWeek(bad)).toThrow();
  });
});
