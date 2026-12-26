import { describe, expect, it } from "vitest";
import { createDateOnly as date, type DateOnly } from "./dates";
import {
  currentReturnWeek,
  decodeSavedReturnWeek,
  evaluateReturnWeek,
  isReturnWeekAction,
  type ReturnWeekAction,
  type SavedReturnWeek,
} from "./returnWeek";
type Start = Extract<ReturnWeekAction, { kind: "start" }>;
type Check = Extract<ReturnWeekAction, { kind: "check" }>;
const first: Start = {
  kind: "start",
  confirmedScenario: true,
  days: ["monday", "wednesday", "saturday"],
  firstRunDate: date("2026-12-30"),
  shorterMinutes: 16,
  mode: { kind: "run_walk", runSeconds: 180, walkSeconds: 60 },
  repeatable: true,
  safety: "clear",
};
const openingDate = first.firstRunDate;
function accept(current: SavedReturnWeek | null, action: ReturnWeekAction, today: DateOnly) {
  const result = evaluateReturnWeek(current, action, today);
  if (result.kind !== "preview") throw Error(result.reason);
  expect(decodeSavedReturnWeek(result.plan)).toEqual(result.plan);
  return result.plan;
}
const opening = accept(null, first, openingDate);
const check = (plan: SavedReturnWeek, patch: Partial<Check> = {}): Check => ({
  kind: "check",
  results: plan.week.workouts
    .filter((w) => !w.credited)
    .map(({ date }) => ({ date, status: "completed" })),
  feeling: "comfortable",
  repeatable: true,
  safety: "clear",
  choice: { kind: "build" },
  ...patch,
});
const end = (plan: SavedReturnWeek) => plan.week.workouts[2].date;
const next = (plan: SavedReturnWeek, patch: Partial<Check> = {}) =>
  accept(plan, check(plan, patch), end(plan));
const baseChoice: Check["choice"] = {
  kind: "base",
  longerDay: "saturday",
  ready: true,
};

describe("returning from three weeks of travel", () => {
  it("credits the actual 20-minute outing, keeps the usual rhythm, and dates two shorter outings across New Year", () => {
    expect(opening.week.workouts).toEqual([
      { day: "wednesday", date: "2026-12-30", minutes: 20, credited: true },
      { day: "saturday", date: "2027-01-02", minutes: 16, credited: false },
      { day: "monday", date: "2027-01-04", minutes: 16, credited: false },
    ]);
    expect(opening).toMatchObject({
      mode: first.mode,
      history: [],
      revision: 1,
      week: { kind: "return" },
    });
    expect(evaluateReturnWeek(null, first, date("2027-01-02")).kind).toBe("preview");
    expect(evaluateReturnWeek(null, first, date("2027-01-03")).kind).toBe("hold");
  });
  it.each<Partial<Start>>([
    { confirmedScenario: false },
    { confirmedScenario: null },
    { repeatable: false },
    { repeatable: null },
    { safety: "concern" },
    { safety: "unknown" },
    { shorterMinutes: 20 },
    { shorterMinutes: 0 },
    { days: ["saturday", "monday", "monday"] },
    { days: ["monday", "tuesday", "friday"] },
    { firstRunDate: date("2027-01-02") },
    { mode: { kind: "run_walk", runSeconds: 0, walkSeconds: 10 } },
  ])("holds unsupported or incomplete intake", (patch) => {
    expect(evaluateReturnWeek(null, { ...first, ...patch }, openingDate).kind).toBe("hold");
  });
  it("accepts adjacent usual weekdays and continuous running", () => {
    const plan = accept(
      null,
      {
        ...first,
        mode: { kind: "continuous" },
        days: ["wednesday", "thursday", "friday"],
      },
      openingDate,
    );
    expect(plan.week.workouts.map((w) => w.date)).toEqual([
      "2026-12-30",
      "2026-12-31",
      "2027-01-01",
    ]);
    expect(plan.mode).toEqual({ kind: "continuous" });
  });
  it("does not turn a signed-in restart into an overwrite, or evaluate a check with no accepted week", () => {
    expect(evaluateReturnWeek(opening, first, openingDate).kind).toBe("hold");
    expect(evaluateReturnWeek(null, check(opening), openingDate).kind).toBe("hold");
  });
  it("compares the check against both remaining dates, without asking about the already completed hard run", () => {
    const good = check(opening);
    const cases: Partial<Check>[] = [
      {
        results: [...good.results, { date: openingDate, status: "completed" }],
      },
      { results: [good.results[0], good.results[0]] },
      {
        results: [good.results[0], { date: date("2027-01-05"), status: "completed" }],
      },
      { results: [good.results[0], { ...good.results[1], status: "unknown" }] },
      { safety: "unknown" },
      { safety: "concern" },
      { repeatable: null },
      { repeatable: false },
      { feeling: "unknown" },
    ];
    for (const edit of cases)
      expect(evaluateReturnWeek(opening, { ...good, ...edit }, end(opening)).kind).toBe("hold");
    expect(evaluateReturnWeek(opening, good, date("2027-01-03")).kind).toBe("hold");
    const progressed = next(opening);
    expect(progressed.week.workouts.map((w) => [w.day, w.minutes, w.credited])).toEqual([
      ["wednesday", 18, false],
      ["saturday", 18, false],
      ["monday", 18, false],
    ]);
    expect(progressed.history).toEqual(["shorter"]);
  });
  it("permits a manageable repeat or runner-chosen easier duration when the week felt hard", () => {
    expect(
      evaluateReturnWeek(opening, check(opening, { feeling: "difficult" }), end(opening)).kind,
    ).toBe("hold");
    expect(
      next(opening, {
        feeling: "difficult",
        choice: { kind: "repeat" },
      }).week.workouts.map((w) => w.minutes),
    ).toEqual([16, 16, 16]);
    expect(
      next(opening, {
        feeling: "difficult",
        choice: { kind: "ease", minutes: 12 },
      }).week.workouts.map((w) => w.minutes),
    ).toEqual([12, 12, 12]);
    expect(
      evaluateReturnWeek(
        opening,
        check(opening, { choice: { kind: "ease", minutes: 17 } }),
        end(opening),
      ).kind,
    ).toBe("hold");
  });
  it("treats partial outings or confirmed misses as insufficient for an increase; a repeat is available", () => {
    for (const status of ["partial", "missed", "travel_miss"] as const) {
      const results = check(opening).results.map((w, i) => (i === 0 ? { ...w, status } : w));
      expect(evaluateReturnWeek(opening, check(opening, { results }), end(opening)).kind).toBe(
        "hold",
      );
      expect(
        next(opening, {
          results,
          choice: { kind: "repeat" },
        }).week.workouts.map((w) => w.minutes),
      ).toEqual([16, 16, 16]);
    }
    const missed = check(opening).results.map(({ date }) => ({
      date,
      status: "missed" as const,
    }));
    expect(
      next(opening, {
        results: missed,
        feeling: "unknown",
        choice: { kind: "repeat" },
      }).week.kind,
    ).toBe("routine");
  });
  it("credits two comfortable restored weeks before offering the first base week; staying at 20 is always an option", () => {
    const eighteen = next(opening);
    const twenty = next(eighteen);
    expect(twenty.week.workouts.map((w) => w.minutes)).toEqual([20, 20, 20]);
    expect(
      evaluateReturnWeek(twenty, check(twenty, { choice: baseChoice }), end(twenty)).kind,
    ).toBe("hold");
    const one = next(twenty, { choice: { kind: "repeat" } });
    expect(one.history).toEqual(["shorter", "shorter", "comfortable_full"]);
    expect(next(one, { choice: { kind: "repeat" } }).week.workouts.map((w) => w.minutes)).toEqual([
      20, 20, 20,
    ]);
    for (const choice of [
      { ...baseChoice, ready: false },
      { ...baseChoice, ready: null },
      { ...baseChoice, longerDay: "thursday" },
    ] as const)
      expect(evaluateReturnWeek(one, check(one, { choice }), end(one)).kind).toBe("hold");
    const base = next(one, { choice: baseChoice });
    expect(base.week.workouts).toEqual([
      { day: "wednesday", date: "2027-01-27", minutes: 20, credited: false },
      { day: "saturday", date: "2027-01-30", minutes: 22, credited: false },
      { day: "monday", date: "2027-02-01", minutes: 20, credited: false },
    ]);
    expect(base.mode).toEqual(first.mode);
    expect(base.week.kind).toBe("base");
    expect(evaluateReturnWeek(base, check(base), end(base)).kind).toBe("hold");
    expect(evaluateReturnWeek(twenty, check(twenty), end(twenty)).kind).toBe("hold");
  });
  it("retains the first comfortable 20-minute week across a single confirmed travel miss, and distinguishes other interruptions", () => {
    const twenty = next(next(opening));
    const one = next(twenty, { choice: { kind: "repeat" } });
    for (const status of ["travel_miss", "partial", "missed"] as const) {
      const results = check(one).results.map((w, i) => (i === 1 ? { ...w, status } : w));
      const interrupted = next(one, { results, choice: { kind: "repeat" } });
      expect(
        evaluateReturnWeek(
          interrupted,
          check(interrupted, { choice: baseChoice }),
          end(interrupted),
        ).kind,
      ).toBe(status === "travel_miss" ? "preview" : "hold");
    }
  });
  it("asks for fresh evidence after missed unobserved workout dates and never schedules catch-up runs", () => {
    const late = date("2027-01-08"); // Wednesday's next workout has passed.
    expect(evaluateReturnWeek(opening, check(opening), late).kind).toBe("hold");
    const restarted = accept(opening, check(opening, { choice: { kind: "repeat" } }), late);
    expect(restarted.history).toEqual([]);
    expect(restarted.week.workouts.map((w) => w.date)).toEqual([
      "2027-01-09",
      "2027-01-11",
      "2027-01-13",
    ]);
    expect(
      accept(opening, check(opening, { choice: { kind: "ease", minutes: 12 } }), late).week
        .workouts[0].minutes,
    ).toBe(12);
    const one = next(next(next(opening)), { choice: { kind: "repeat" } });
    expect(
      evaluateReturnWeek(one, check(one, { choice: baseChoice }), date("2027-01-29")).kind,
    ).toBe("hold");
  });
  it("caps a last one-minute increase at 20", () => {
    const nineteen = accept(null, { ...first, shorterMinutes: 19 }, openingDate);
    expect(next(nineteen).week.workouts.map((w) => w.minutes)).toEqual([20, 20, 20]);
  });
  it("rejects unknown fields and a forged or out-of-order stored week", () => {
    expect(isReturnWeekAction({ ...first, hiddenMiles: 47 })).toBe(false);
    expect(isReturnWeekAction({ ...check(opening), results: Array(2) })).toBe(false);
    const [credited, second, third] = opening.week.workouts;
    for (const edit of [
      { ...opening, version: "future" },
      { ...opening, revision: 2 },
      { ...opening, history: ["comfortable_full"] },
      {
        ...opening,
        week: { ...opening.week, workouts: [second, credited, third] },
      },
      {
        ...opening,
        week: {
          ...opening.week,
          workouts: [{ ...credited, credited: false }, second, third],
        },
      },
      {
        ...opening,
        week: {
          ...opening.week,
          workouts: [credited, { ...second, date: third.date }, third],
        },
      },
      {
        ...opening,
        week: {
          ...opening.week,
          workouts: [credited, { ...second, minutes: 20 }, third],
        },
      },
    ])
      expect(() => decodeSavedReturnWeek(edit)).toThrow();
    const base = next(next(next(next(opening)), { choice: { kind: "repeat" } }), {
      choice: baseChoice,
    });
    expect(() =>
      decodeSavedReturnWeek({
        ...base,
        history: ["shorter", "comfortable_full"],
      }),
    ).toThrow();
    expect(() =>
      decodeSavedReturnWeek({
        ...base,
        week: {
          ...base.week,
          workouts: base.week.workouts.map((w) => ({ ...w, minutes: 20 })),
        },
      }),
    ).toThrow();
  });
  it("keeps a rolling Wednesday start when resuming an overdue return-to-base week", () => {
    const base = next(next(next(next(opening)), { choice: { kind: "repeat" } }), { choice: baseChoice });
    expect(base.week.start).toBe("2027-01-27");
    const resumed = accept(base, {
      kind: "base_check",
      check: {
        results: base.week.workouts.map(({ date }) => ({ date, outcome: "comfortable" })),
        safety: "clear", repeatable: true, choice: "resume",
      },
    }, date("2027-02-04"));
    expect(resumed.week).toEqual(base.week);
    const current = currentReturnWeek(resumed);
    expect(current.start).toBe("2027-02-10");
    expect(current.workouts.map(run => run.date)).toEqual(["2027-02-10", "2027-02-13", "2027-02-15"]);
  });

  it("only accepts Track references for the reviewed base dates and checks their versions", () => {
    const base = next(next(next(next(opening)), { choice: { kind: "repeat" } }), { choice: baseChoice });
    const action = {
      kind: "base_check",
      check: {
        results: base.week.workouts.map(({ date }) => ({ date, outcome: "comfortable" })),
        safety: "clear", repeatable: true, choice: "build",
      },
    };
    const day = base.week.workouts[0].date;
    const run = { id: "tracked", updatedAt: day + "T18:00:00.000Z" };
    expect(isReturnWeekAction(action)).toBe(true);
    expect(isReturnWeekAction({ ...action, recordedRuns: { [day]: run } })).toBe(true);
    for (const recordedRuns of [null, [], { [openingDate]: run }, { [day]: { id: "tracked" } }]) {
      expect(isReturnWeekAction({ ...action, recordedRuns })).toBe(false);
    }
  });

  it("holds dates too late to form a complete next week", () => {
    expect(
      evaluateReturnWeek(null, { ...first, firstRunDate: date("9999-12-29") }, date("9999-12-29"))
        .kind,
    ).toBe("hold");
    expect(evaluateReturnWeek(opening, check(opening), date("9999-12-30")).kind).toBe("hold");
  });
});

it("holds a return increase when the runner needed different breaks", () => {
  const results = check(opening).results.map(row => ({ ...row, status: "changed_rhythm" as const }));
  expect(evaluateReturnWeek(opening, check(opening, { results }), end(opening)).kind).toBe("hold");
  const repeated = next(opening, { results, choice: { kind: "repeat" } });
  expect(repeated.mode).toEqual(opening.mode);
  expect(repeated.history).not.toContain("comfortable_full");
});
