import { describe, expect, it } from "vitest";
import { createDateOnly } from "./dates";
import {
  decodeSavedTwoDayFoundation,
  evaluateTwoDayFoundation,
  isTwoDayFoundationAction,
  type SavedTwoDayFoundation,
  type TwoDayFoundationAction,
  type TwoDayRhythm,
} from "./twoDayFoundation";

type Start = Extract<TwoDayFoundationAction, { kind: "start" }>;
type Check = Extract<TwoDayFoundationAction, { kind: "check" }>;
type Status = Check["results"][number]["status"];

const weekdayStart = createDateOnly("2026-12-30"); // Wednesday
const start: Start = {
  kind: "start",
  outings: [
    { day: "monday", minutes: 25 },
    { day: "friday", minutes: 25 },
  ],
  baseline: "current",
  safety: "clear",
  repeatable: true,
  rhythm: { kind: "continuous" },
};

function preview(
  current: SavedTwoDayFoundation | null,
  action: TwoDayFoundationAction,
  date = weekdayStart,
) {
  const decision = evaluateTwoDayFoundation(current, action, date);
  if (decision.kind !== "preview") throw new Error(decision.reason);
  return decision.plan;
}

const opening = preview(null, start);
const lastDay = opening.week.workouts[1].date;
function check(first: Status = "completed", second: Status = "completed"): Check {
  return {
    kind: "check",
    results: opening.week.workouts.map(({ date }, index) => ({
      date,
      status: index === 0 ? first : second,
    })),
    repeatable: true,
    safety: "clear",
  };
}

describe("a two-day foundation week", () => {
  it("offers two 25-minute outings on the runner’s actual weekdays without a race date", () => {
    expect(opening.week.workouts).toEqual([
      { day: "friday", date: "2027-01-01", minutes: 25 },
      { day: "monday", date: "2027-01-04", minutes: 25 },
    ]);
    expect(opening.lastCompletedCount).toBeNull();
    expect(opening.revision).toBe(1);
  });

  it.each<TwoDayRhythm>([
    { kind: "walk_as_needed" },
    { kind: "intervals", runSeconds: 120, walkSeconds: 45 },
  ])(
    "keeps the familiar rhythm, unequal durations and adjacent days across a calendar change",
    (rhythm) => {
      const plan = preview(
        null,
        {
          ...start,
          outings: [
            { day: "monday", minutes: 20 },
            { day: "sunday", minutes: 30 },
          ],
          rhythm,
        },
        createDateOnly("2027-03-14"),
      );
      expect(plan.week.workouts).toEqual([
        { day: "sunday", date: "2027-03-14", minutes: 30 },
        { day: "monday", date: "2027-03-15", minutes: 20 },
      ]);
      expect(plan.week.rhythm).toEqual(rhythm);
    },
  );

  it.each<Partial<Start>>([
    { baseline: "before_break" },
    { baseline: "unknown" },
    { repeatable: false },
    { repeatable: null },
    { safety: "unknown" },
    { safety: "concern" },
    { outings: [start.outings[0], start.outings[0]] },
    { outings: [...start.outings, { day: "thursday", minutes: 10 }] },
  ])("holds when the current two-day routine is unconfirmed", (edit) => {
    expect(evaluateTwoDayFoundation(null, { ...start, ...edit }, weekdayStart).kind).toBe("hold");
  });

  it("cannot overwrite an accepted week via the opening", () => {
    expect(evaluateTwoDayFoundation(opening, start, lastDay).kind).toBe("hold");
    expect(evaluateTwoDayFoundation(null, check(), lastDay).kind).toBe("hold");
  });

  it("rejects malformed durations, rhythm and extraneous fields", () => {
    expect(isTwoDayFoundationAction({ ...start, availableDays: 4 })).toBe(false);
    expect(
      isTwoDayFoundationAction({
        ...start,
        outings: [{ day: "friday", minutes: Infinity }, start.outings[0]],
      }),
    ).toBe(false);
    expect(
      isTwoDayFoundationAction({
        ...start,
        rhythm: { kind: "intervals", runSeconds: 20, walkSeconds: -1 },
      }),
    ).toBe(false);
    expect(
      isTwoDayFoundationAction({
        ...start,
        rhythm: { kind: "continuous", walkSeconds: 45 },
      }),
    ).toBe(false);
  });
});

describe("Training Check for two prescribed outings", () => {
  it.each<[Status, Status, number]>([
    ["completed", "completed", 2],
    ["skipped", "completed", 1],
    ["partial", "completed", 1],
    ["partial", "partial", 0],
    ["skipped", "partial", 0],
  ])("checks %s and %s against only the two planned outings", (first, second, expectedCount) => {
    const next = preview(opening, check(first, second), lastDay);
    expect(next.lastCompletedCount).toBe(expectedCount);
    expect(next.week.start).toBe("2027-01-06");
    expect(next.week.workouts).toEqual([
      { day: "friday", date: "2027-01-08", minutes: 25 },
      { day: "monday", date: "2027-01-11", minutes: 25 },
    ]);
    expect(next.revision).toBe(2);
  });

  it("requires both dated reports, current comfort and a clear symptom check", () => {
    for (const action of [
      check("unknown"),
      { ...check(), results: [...check().results].reverse() },
      { ...check(), repeatable: false },
      { ...check(), repeatable: null },
      { ...check(), safety: "concern" as const },
    ])
      expect(evaluateTwoDayFoundation(opening, action, lastDay).kind).toBe("hold");
    expect(evaluateTwoDayFoundation(opening, check(), createDateOnly("2027-01-03")).kind).toBe(
      "hold",
    );
  });

  it("restarts after both outings were skipped once the final day is over", () => {
    const none = check("skipped", "skipped");
    expect(evaluateTwoDayFoundation(opening, none, lastDay).kind).toBe("hold");
    const resumed = preview(opening, none, createDateOnly("2027-03-06"));
    expect(resumed.lastCompletedCount).toBe(0);
    expect(resumed.week.workouts.map(({ date }) => date)).toEqual(["2027-03-08", "2027-03-12"]);
    expect(
      evaluateTwoDayFoundation(opening, { ...none, repeatable: null }, createDateOnly("2027-03-06"))
        .kind,
    ).toBe("hold");
  });

  it("explicitly shortens an outing after difficulty, preserving days, rhythm and the other duration", () => {
    const adjusted: Check = {
      ...check("partial", "completed"),
      shorterOutings: [
        { day: "monday", minutes: 25 },
        { day: "friday", minutes: 15 },
      ],
    };
    const next = preview(opening, adjusted, createDateOnly("2027-03-06"));
    expect(next.week.workouts).toEqual([
      { day: "monday", date: "2027-03-08", minutes: 25 },
      { day: "friday", date: "2027-03-12", minutes: 15 },
    ]);
    expect(next.week.rhythm).toEqual(start.rhythm);
    expect(
      evaluateTwoDayFoundation(opening, { ...adjusted, repeatable: false }, lastDay).kind,
    ).toBe("hold");
  });

  it("rejects an increase disguised as a shorter total, a new weekday and a no-op reduction", () => {
    for (const shorterOutings of [
      [
        { day: "monday", minutes: 31 },
        { day: "friday", minutes: 10 },
      ] as const,
      [
        { day: "tuesday", minutes: 15 },
        { day: "friday", minutes: 25 },
      ] as const,
      start.outings,
    ])
      expect(evaluateTwoDayFoundation(opening, { ...check(), shorterOutings }, lastDay).kind).toBe(
        "hold",
      );
  });
});

describe("stored weeks", () => {
  it("round-trips accepted weeks and rejects inconsistent calendars, counts and versions", () => {
    const next = preview(opening, check("skipped", "completed"), lastDay);
    for (const plan of [opening, next]) expect(decodeSavedTwoDayFoundation(plan)).toEqual(plan);
    const [first, second] = opening.week.workouts;
    for (const invalid of [
      { ...opening, version: "future" },
      { ...opening, lastCompletedCount: 0 },
      { ...next, lastCompletedCount: null },
      { ...next, lastCompletedCount: 3 },
      { ...opening, week: { ...opening.week, workouts: [second, first] } },
      {
        ...opening,
        week: {
          ...opening.week,
          workouts: [{ ...first, date: second.date }, second],
        },
      },
      { ...opening, week: { ...opening.week, workouts: [first, first] } },
      {
        ...opening,
        week: { ...opening.week, workouts: [{ ...first, minutes: 0 }, second] },
      },
    ])
      expect(() => decodeSavedTwoDayFoundation(invalid)).toThrow();
  });

  it("holds when the following week would exceed the supported calendar", () => {
    const final = preview(null, start, createDateOnly("9999-12-25"));
    const action = {
      ...check(),
      results: final.week.workouts.map(({ date }) => ({
        date,
        status: "completed" as const,
      })),
    };
    expect(evaluateTwoDayFoundation(final, action, final.week.workouts[1].date).kind).toBe("hold");
    expect(evaluateTwoDayFoundation(null, start, createDateOnly("9999-12-26")).kind).toBe("hold");
  });
});

it("credits both outings and keeps the intervals after different walk breaks", () => {
  const rhythm = { kind: "intervals", runSeconds: 90, walkSeconds: 60 } as const;
  const plan = preview(null, { ...start, rhythm });
  const result = preview(plan, check("changed_rhythm"), lastDay);
  expect(result.lastCompletedCount).toBe(2);
  expect(result.week.rhythm).toEqual(rhythm);
  expect(evaluateTwoDayFoundation(opening, check("changed_rhythm"), lastDay).kind).toBe("hold");
});
