import { describe, expect, it } from "vitest";
import { BASE_BLOCK_VERSION, evaluateBaseBlockCheck, replayBaseBlock, type BaseBlockReview, type BaseBlockState } from "./baseBlock";
import { evaluateBaseWeekCheck, type BaseWeekCheckAction, type BaseWeekOpening } from "./baseWeekCheck";
import { createDateOnly } from "./dates";
import { evaluateFirstBaseWeek } from "./firstBaseWeek";

const days = ["saturday", "monday", "wednesday"] as const;
const comfortable = ["comfortable", "comfortable", "comfortable"] as const;
type Choice = BaseWeekCheckAction["choice"];
type Outcomes = readonly BaseWeekCheckAction["results"][number]["outcome"][];

function answer(week: BaseWeekOpening, choice: Choice, outcomes: Outcomes = comfortable): BaseWeekCheckAction {
  return { safety: "clear", repeatable: true, choice,
    results: week.workouts.map(({ date }, index) => ({ date, outcome: outcomes[index] })),
  };
}

function block(
  minutes: readonly number[] = [20, 20, 20],
  firstChoice: Choice = "build",
  mode: BaseWeekOpening["mode"] = { kind: "run_walk", runSeconds: 150, walkSeconds: 60 },
) {
  const initial = evaluateFirstBaseWeek({
    outings: days.map((day, index) => ({ day, minutes: minutes[index] })),
    longerDay: "wednesday", mode,
    weeks: ["comfortable_full", "travel_miss", "comfortable_full"],
    repeatable: true, ready: true, safety: "clear",
  }, createDateOnly("2026-12-28"));
  if (initial.kind !== "preview") throw new Error("Expected a supported base week.");
  const opening = initial.week;
  const first = evaluateBaseWeekCheck(opening, answer(opening, firstChoice), opening.workouts[2].date);
  if (first.kind !== "preview") throw new Error(first.reason);
  const followUp = first.check;
  function accept(state: BaseBlockState, choice: Choice, outcomes: Outcomes = comfortable) {
    const action = answer(state.week, choice, outcomes);
    const review: BaseBlockReview = { action, reviewDate: state.week.workouts[2].date, version: BASE_BLOCK_VERSION };
    return replayBaseBlock(opening, followUp, [...state.reviews, review]);
  }
  function options(state: BaseBlockState, outcomes: Outcomes = comfortable) {
    return (["repeat", "build", "ease"] as const).filter((choice) =>
      evaluateBaseBlockCheck(state, answer(state.week, choice, outcomes), state.week.workouts[2].date).kind === "preview");
  }
  return { opening, followUp, start: replayBaseBlock(opening, followUp), accept, options };
}

const longerTime = (state: BaseBlockState) => state.week.workouts.find((run) => run.longer)!.minutes;

describe("repeatable early base building", () => {
  it("continues a previously saved week across the new year with the selected day, mode and other durations", () => {
    const { start, accept, opening, followUp } = block([25, 17, 20]);
    expect(start).toMatchObject({ reviews: [], week: followUp.week, reviewedWeek: opening, easierMinutes: 22 });
    const next = accept(start, "build");
    expect(next.week.workouts.map(({ day, date, minutes }) => [day, date, minutes])).toEqual([
      ["monday", "2027-01-11", 17], ["wednesday", "2027-01-13", 26], ["saturday", "2027-01-16", 25],
    ]);
    expect(next.week.mode).toEqual(opening.mode);
    expect(next.week.totalMinutes).toBe(68);
    expect(next.reviewedWeek).toEqual(followUp.week);
    expect(start.reviews).toEqual([]);
    expect(replayBaseBlock(opening, followUp, JSON.parse(JSON.stringify(next.reviews)))).toEqual(next);
  });

  it("offers an easier week or holding after three gains, and a comfortable hold releases the next step", () => {
    const { start, accept, options } = block();
    expect(options(start)).toEqual(["repeat", "build", "ease"]);
    const at26 = accept(start, "build");
    expect(at26).toMatchObject({ easierMinutes: 24, suggestEasierWeek: true });
    expect(options(at26)).toEqual(["repeat", "ease"]);
    expect(() => accept(at26, "build")).toThrow(/lighter week/);
    const held = accept(at26, "repeat");
    expect(options(held)).toEqual(["repeat", "build", "ease"]);
    expect(options(held, ["comfortable", "difficult", "comfortable"])).toEqual(["ease"]);
    expect(longerTime(accept(held, "build"))).toBe(28);
  });

  it("offers the last lower comfortable dose, and recovering range doesn't count as gaining a new peak", () => {
    const { start, accept, options } = block();
    const at26 = accept(start, "build");
    const light = accept(at26, "ease");
    expect(longerTime(light)).toBe(24);
    expect(light.previousComfortablePeak).toBe(26);
    const resumed = accept(light, "build");
    expect(longerTime(resumed)).toBe(26);
    expect(resumed.suggestEasierWeek).toBe(false);
    const at28 = accept(resumed, "build");
    expect(options(at28)).toContain("build");
    const at30 = accept(at28, "build");
    expect(at30.suggestEasierWeek).toBe(false);
    expect(replayBaseBlock(block().opening, block().followUp, at30.reviews)).toEqual(at30);
  });

  it.each([[20, 20, 20], [25, 34, 35]])("reviews weekly balance after adding ten minutes to the chosen day's baseline", (...minutes) => {
    const { start, accept, options } = block(minutes, "build", { kind: "continuous" });
    const atSixExtra = accept(start, "build");
    const held = accept(atSixExtra, "repeat");
    const atEightExtra = accept(held, "build");
    expect(atEightExtra.reviewOtherDays).toBe(false);
    const atTenExtra = accept(atEightExtra, "build");
    expect(longerTime(atTenExtra)).toBe(minutes[2] + 10);
    expect(atTenExtra.reviewOtherDays).toBe(true);
    expect(atTenExtra.week.mode.kind).toBe("continuous");
    expect(options(atTenExtra)).toEqual(["repeat", "ease"]);
    expect(longerTime(accept(atTenExtra, "repeat"))).toBe(minutes[2] + 10);
    expect(options(atTenExtra, ["comfortable", "difficult", "comfortable"])).toEqual(["ease"]);
  });

  it("keeps travel misses in their dated history and uses a familiar duration after a hard or missed longer day", () => {
    const { start, accept, options } = block();
    const at26 = accept(start, "build");
    for (const issue of ["difficult", "travel_miss"] as const) {
      const report = ["comfortable", issue, "comfortable"] as const;
      expect(options(at26, report)).toEqual(["ease"]);
      const next = accept(at26, "ease", report);
      expect(longerTime(next)).toBe(24);
      expect(next.reviews[1].action.results[1]).toEqual({ date: at26.week.workouts[1].date, outcome: issue });
      expect(next.previousComfortablePeak).toBe(24);
    }
    expect(options(at26, ["travel_miss", "comfortable", "comfortable"])).toEqual(["repeat", "ease"]);
  });

  it("can resume at the familiar baseline after travel, and asks for a new routine if even that feels hard", () => {
    const { start, options } = block([20, 20, 20], "ease");
    expect(longerTime(start)).toBe(20);
    expect(options(start)).toEqual(["repeat", "build"]);
    expect(options(start, ["comfortable", "travel_miss", "comfortable"])).toEqual(["repeat"]);
    expect(options(start, ["comfortable", "difficult", "comfortable"])).toEqual([]);
    expect(options(start, ["difficult", "comfortable", "difficult"])).toEqual([]);
  });

  it("validates version, fields, evidence dates, safety, consent and review window for every saved entry", () => {
    const { start, accept, opening, followUp } = block();
    const valid = accept(start, "repeat").reviews[0];
    const action = valid.action;
    for (const invalid of [
      null, {}, Array(1), [{ ...valid, version: "base-block@2" }], [{ ...valid, extra: "injected" }],
      [{ ...valid, reviewDate: opening.workouts[2].date }], [{ ...valid, reviewDate: "2027-09-01" }],
      [{ ...valid, action: { ...action, results: followUp.action.results } }],
      [{ ...valid, action: { ...action, safety: "concern" } }], [{ ...valid, action: { ...action, repeatable: false } }],
      [valid, valid], [valid, { ...valid, action: { ...action, choice: "advance" } }],
    ]) expect(() => replayBaseBlock(opening, followUp, invalid)).toThrow();
    expect(replayBaseBlock(opening, followUp, [valid]).reviews).toEqual([valid]);
  });
});
