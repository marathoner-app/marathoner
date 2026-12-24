import { describe, expect, it } from "vitest";
import {
  decodeBaseWeekCheck,
  evaluateBaseWeekCheck,
  isBaseWeekCheckAction,
  returnBaseOpening,
  type BaseWeekCheckAction,
  type BaseWeekOpening,
} from "./baseWeekCheck";
import { createDateOnly as date } from "./dates";
import { evaluateFirstBaseWeek } from "./firstBaseWeek";

const original = evaluateFirstBaseWeek({
  outings: [
    { day: "monday", minutes: 20 },
    { day: "wednesday", minutes: 20 },
    { day: "saturday", minutes: 20 },
  ],
  longerDay: "wednesday",
  mode: { kind: "run_walk", runSeconds: 180, walkSeconds: 60 },
  weeks: ["comfortable_full", "travel_miss", "comfortable_full"],
  ready: true, repeatable: true, safety: "clear",
}, date("2026-12-28"));
if (original.kind !== "preview") throw new Error("Expected a worked first base week.");
const opening = original.week;

function input(
  current: BaseWeekOpening,
  outcomes: readonly BaseWeekCheckAction["results"][number]["outcome"][],
  choice: BaseWeekCheckAction["choice"],
): BaseWeekCheckAction {
  return {
    results: current.workouts.map(({ date }, i) => ({ date, outcome: outcomes[i] })),
    choice, repeatable: true, safety: "clear",
  };
}
const comfortable = ["comfortable", "comfortable", "comfortable"] as const;
const end = opening.workouts[2].date;
const build = input(opening, comfortable, "build");

function preview(current: BaseWeekOpening, action: BaseWeekCheckAction, today = end) {
  const decision = evaluateBaseWeekCheck(current, action, today);
  if (decision.kind !== "preview") throw new Error(decision.reason);
  expect(decodeBaseWeekCheck(current, decision.check)).toEqual(decision.check);
  return decision.check;
}

describe("the check-in after the first base week", () => {
  it.each([
    ["repeat", 22, 62], ["build", 24, 64], ["ease", 20, 60],
  ] as const)("previews the runner's %s choice and preserves the other runs and walk breaks", (choice, minutes, total) => {
    const check = preview(opening, { ...build, choice, results: [...build.results].reverse() });
    expect(check.week.workouts.map((run) => [run.date, run.minutes])).toEqual([
      ["2027-01-04", 20], ["2027-01-06", minutes], ["2027-01-09", 20],
    ]);
    expect(check.week.totalMinutes).toBe(total);
    expect(check.week.mode).toEqual(opening.mode);
    expect(opening.workouts[1].minutes).toBe(22);
  });

  it.each(["travel_miss", "difficult"] as const)("uses the last familiar time after a %s on the chosen day", (outcome) => {
    const report = input(opening, ["comfortable", outcome, "comfortable"], "ease");
    const next = preview(opening, report);
    expect(next.action.results[1]).toEqual({ date: opening.workouts[1].date, outcome });
    expect(next.week.totalMinutes).toBe(60);
    expect(next.week.workouts[1]).toMatchObject({ day: "wednesday", minutes: 20, longer: true });
    for (const choice of ["repeat", "build"] as const) {
      expect(evaluateBaseWeekCheck(opening, { ...report, choice }, end).kind).toBe("hold");
    }
  });

  it("can repeat a comfortable longer outing after one ordinary day was missed for travel", () => {
    const report = input(opening, ["travel_miss", "comfortable", "comfortable"], "repeat");
    expect(preview(opening, report).week.totalMinutes).toBe(62);
    expect(evaluateBaseWeekCheck(opening, { ...report, choice: "build" }, end).kind).toBe("hold");
  });

  it("uses individual durations and the chosen day even when that day is shorter than another outing", () => {
    const different = {
      ...opening,
      mode: { kind: "continuous" } as const,
      workouts: opening.workouts.map((run) => ({
        ...run, minutes: run.longer ? 19 : 30, usualMinutes: run.longer ? 17 : 30,
      })),
    };
    const next = preview(different, build);
    expect(next.week.workouts.map((run) => run.minutes)).toEqual([30, 21, 30]);
    expect(next.week.mode.kind).toBe("continuous");
  });

  it("honors the dates of a returner's actual midweek opening across Sunday and New Year", () => {
    const rolling = returnBaseOpening({
      mode: { kind: "continuous" }, week: {
        kind: "base", start: date("2026-12-30"), workouts: [
          { date: date("2026-12-30"), day: "wednesday", minutes: 22, credited: false },
          { date: date("2027-01-02"), day: "saturday", minutes: 20, credited: false },
          { date: date("2027-01-04"), day: "monday", minutes: 20, credited: false },
        ],
      },
    });
    const check = preview(rolling, input(rolling, comfortable, "build"), date("2027-01-04"));
    expect(check.week.workouts.map((run) => [run.date, run.minutes])).toEqual([
      ["2027-01-06", 24], ["2027-01-09", 20], ["2027-01-11", 20],
    ]);
    expect(() => returnBaseOpening({
      mode: { kind: "continuous" }, week: { kind: "routine", start: end, workouts: [] },
    })).toThrow();
  });

  it.each([
    ["unknown", "comfortable", "comfortable"], ["comfortable", "unknown", "comfortable"],
    ["comfortable", "partial", "comfortable"], ["difficult", "comfortable", "comfortable"],
    ["comfortable", "missed", "comfortable"], ["travel_miss", "travel_miss", "comfortable"],
  ] as const)("holds when recent running needs clarification (%s, %s, %s)", (first, second, last) => {
    for (const choice of ["repeat", "build", "ease"] as const) {
      const report = input(opening, [first, second, last], choice);
      expect(evaluateBaseWeekCheck(opening, report, end).kind).toBe("hold");
    }
  });

  it("requires current safety and repeatability for the new targets; a symptom concern has precedence", () => {
    for (const patch of [{ safety: "unknown" as const }, { repeatable: false }, { repeatable: null }]) {
      expect(evaluateBaseWeekCheck(opening, { ...build, ...patch }, end).kind).toBe("hold");
    }
    expect(evaluateBaseWeekCheck(opening, {
      ...build, repeatable: null, safety: "concern",
    }, date("2026-12-29"))).toMatchObject({ kind: "hold", reason: expect.stringMatching(/symptoms/) });
  });

  it("can preview on the last date through the first next outing; blocks early or stale reviews", () => {
    expect(preview(opening, build, date("2027-01-04")).week.totalMinutes).toBe(64);
    for (const invalid of ["2027-01-01", "2027-01-05"]) {
      expect(evaluateBaseWeekCheck(opening, build, date(invalid)).kind).toBe("hold");
    }
  });

  it("checks results against precisely the three saved dates", () => {
    const [first, second, third] = build.results;
    expect(evaluateBaseWeekCheck(opening, { ...build, results: [first, second, first] }, end).kind).toBe("hold");
    expect(evaluateBaseWeekCheck(opening, {
      ...build, results: [first, second, { ...third, date: date("2027-01-03") }],
    }, end).kind).toBe("hold");
  });

  it("treats an unrepresentable next week or duration as a hold", () => {
    const late = { ...opening, workouts: opening.workouts.map((run, i) => ({
      ...run, date: date(["9999-12-20", "9999-12-22", "9999-12-25"][i]),
    })) };
    expect(evaluateBaseWeekCheck(late, input(late, comfortable, "repeat"), late.workouts[2].date).kind).toBe("hold");
    const atLimit = { ...opening, workouts: opening.workouts.map((run) =>
      run.longer ? { ...run, minutes: 1_440, usualMinutes: 1_438 } : run) };
    expect(evaluateBaseWeekCheck(atLimit, build, end).kind).toBe("hold");
    expect(preview(atLimit, { ...build, choice: "repeat" }).week.workouts[1].minutes).toBe(1_440);
  });

  it("rejects malformed wire input and verifies accepted choices against the opening when loading", () => {
    for (const value of [
      null, { ...build, injected: true }, { ...build, results: new Array(3) }, { ...build, repeatable: "yes" },
      { ...build, results: [{ date: end, outcome: "complete" }, ...build.results.slice(1)] },
    ]) expect(isBaseWeekCheckAction(value)).toBe(false);
    const checked = preview(opening, build);
    for (const invalid of [
      { ...checked, version: "base-week-check@2" }, { ...checked, reviewDate: "2027-01-05" },
      { ...checked, action: { ...build, choice: "repeat" } },
      { ...checked, week: { ...checked.week, totalMinutes: 66 } },
    ]) expect(() => decodeBaseWeekCheck(opening, invalid)).toThrow();
  });
});

it("repeats the full week without treating changed intervals as readiness for an increase", () => {
  const changed = input(opening, ["comfortable", "changed_rhythm", "comfortable"], "repeat");
  const saved = preview(opening, changed);
  expect(saved.week.workouts.map(run => run.minutes)).toEqual(opening.workouts.map(run => run.minutes));
  expect(evaluateBaseWeekCheck(opening, { ...changed, choice: "build" }, end).kind).toBe("hold");
  expect(evaluateBaseWeekCheck({ ...opening, mode: { kind: "continuous" } }, changed, end).kind).toBe("hold");
});
