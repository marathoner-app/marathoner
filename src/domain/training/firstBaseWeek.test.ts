import { describe, expect, it } from "vitest";
import { createDateOnly } from "./dates";
import {
  FIRST_BASE_WEEK_VERSION,
  evaluateFirstBaseWeek,
  firstBaseWeekHistoryRanges,
  firstBaseWeekStart,
  isFirstBaseWeekInput,
  isFirstBaseWeekReviewDate,
  isFirstBaseWeekStart,
  qualifyingFirstBaseWeekIndices,
  type FirstBaseWeekHistory,
  type FirstBaseWeekInput,
} from "./firstBaseWeek";

const weekStart = createDateOnly("2026-12-28");
const runner: FirstBaseWeekInput = {
  outings: [
    { day: "saturday", minutes: 20 },
    { day: "monday", minutes: 20 },
    { day: "wednesday", minutes: 20 },
  ],
  longerDay: "wednesday",
  mode: { kind: "run_walk", runSeconds: 180, walkSeconds: 60 },
  weeks: ["comfortable_full", "travel_miss", "comfortable_full"],
  ready: true,
  repeatable: true,
  safety: "clear",
};

describe("first base-building week", () => {
  it("counts the two complete weeks around a travel miss and preserves the chosen intervals", () => {
    expect(qualifyingFirstBaseWeekIndices(runner.weeks)).toEqual([0, 2]);
    expect(evaluateFirstBaseWeek(runner, weekStart)).toEqual({
      kind: "preview",
      qualifyingWeeks: 2,
      week: {
        version: FIRST_BASE_WEEK_VERSION,
        weekStart: "2026-12-28",
        mode: { kind: "run_walk", runSeconds: 180, walkSeconds: 60 },
        totalMinutes: 62,
        workouts: [
          { date: "2026-12-28", day: "monday", usualMinutes: 20, minutes: 20, longer: false },
          { date: "2026-12-30", day: "wednesday", usualMinutes: 20, minutes: 22, longer: true },
          { date: "2027-01-02", day: "saturday", usualMinutes: 20, minutes: 20, longer: false },
        ],
      },
    });
    expect(runner.weeks[1]).toBe("travel_miss");
  });

  it("extends only the chosen day and preserves the other distinct durations and continuous mode", () => {
    const result = evaluateFirstBaseWeek({
      ...runner,
      outings: [
        { day: "friday", minutes: 18 },
        { day: "sunday", minutes: 25 },
        { day: "tuesday", minutes: 17 },
      ],
      longerDay: "sunday",
      mode: { kind: "continuous" },
    }, weekStart);
    expect(result).toMatchObject({
      kind: "preview",
      week: {
        mode: { kind: "continuous" },
        totalMinutes: 62,
        workouts: [
          { day: "tuesday", minutes: 17, longer: false },
          { day: "friday", minutes: 18, longer: false },
          { day: "sunday", minutes: 27, longer: true },
        ],
      },
    });
  });

  it.each<FirstBaseWeekHistory>(["unknown", "break", "shorter", "difficult"])(
    "requires fresh comfortable weeks following a reported %s week",
    (interruption) => {
      expect(evaluateFirstBaseWeek({
        ...runner, weeks: ["comfortable_full", interruption, "comfortable_full"],
      }, weekStart)).toEqual({ kind: "hold", qualifyingWeeks: 1, reason: "recent_history" });
      expect(evaluateFirstBaseWeek({
        ...runner, weeks: [interruption, "comfortable_full", "comfortable_full"],
      }, weekStart)).toMatchObject({ kind: "preview", qualifyingWeeks: 2 });
    },
  );

  it("holds if the latest return week was unusually difficult", () => {
    expect(evaluateFirstBaseWeek({
      ...runner, weeks: ["comfortable_full", "comfortable_full", "difficult"],
    }, weekStart)).toEqual({ kind: "hold", qualifyingWeeks: 0, reason: "recent_history" });
  });

  it.each([
    [{ ready: false }, "not_ready"],
    [{ repeatable: false }, "not_ready"],
    [{ ready: null }, "check_in"],
    [{ repeatable: null }, "check_in"],
    [{ safety: "unknown" }, "check_in"],
    [{ safety: "concern", ready: null }, "safety"],
  ] as const)("requires today's check-in even with two full weeks", (checkIn, reason) => {
    expect(evaluateFirstBaseWeek({ ...runner, ...checkIn }, weekStart)).toEqual({
      kind: "hold", qualifyingWeeks: 2, reason,
    });
  });

  it("accepts only three distinct usual days, known history values and complete interval choices", () => {
    const [saturday, monday] = runner.outings;
    for (const malformed of [
      null,
      { ...runner, extra: true },
      { ...runner, outings: [saturday, monday, monday] },
      { ...runner, outings: [saturday, monday, { day: "wednesday", minutes: -1 }] },
      { ...runner, outings: [saturday, monday, { day: "wednesday", minutes: 1440 }] },
      { ...runner, longerDay: "friday" },
      { ...runner, mode: { kind: "run_walk", runSeconds: 60, walkSeconds: 0 } },
      { ...runner, mode: { kind: "continuous", runSeconds: 60 } },
      { ...runner, weeks: [] },
      { ...runner, weeks: Array(4).fill("comfortable_full") },
      { ...runner, weeks: ["comfortable_full", "made_up", "comfortable_full"] },
      { ...runner, ready: "yes" },
      { ...runner, safety: true },
    ]) expect(isFirstBaseWeekInput(malformed)).toBe(false);
  });
});

describe("dated first base week and recent full weeks", () => {
  it.each([
    ["2026-12-28", "2026-12-28"],
    ["2026-12-31", "2027-01-04"],
    ["2027-01-03", "2027-01-04"],
  ])("labels only completed weeks for a review on %s", (date, expectedStart) => {
    const reviewDate = createDateOnly(date);
    expect(firstBaseWeekHistoryRanges(reviewDate)).toEqual([
      { start: "2026-12-07", end: "2026-12-13" },
      { start: "2026-12-14", end: "2026-12-20" },
      { start: "2026-12-21", end: "2026-12-27" },
    ]);
    expect(firstBaseWeekStart(reviewDate)).toBe(expectedStart);
  });

  it("rejects impossible dates and histories that would fall outside the date contract", () => {
    expect(isFirstBaseWeekReviewDate("2028-02-29")).toBe(true);
    expect(isFirstBaseWeekReviewDate("2027-02-29")).toBe(false);
    expect(isFirstBaseWeekReviewDate("0100-01-01")).toBe(false);
    expect(isFirstBaseWeekReviewDate("9999-12-31")).toBe(false);
    expect(isFirstBaseWeekStart("2026-12-28")).toBe(true);
    expect(isFirstBaseWeekStart("2026-12-29")).toBe(false);
  });
});
