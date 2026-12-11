import { describe, expect, it } from "vitest";
import { BASE_BLOCK_VERSION, BASE_SECOND_DAY_VERSION, baseBlockReview, evaluateBaseBlockCheck, replayBaseBlock, type BaseBlockState } from "./baseBlock";
import { decodeBaseWeekCheck, evaluateBaseWeekCheck, isBaseWeekCheckAction, type BaseWeekCheckAction, type BaseWeekOpening } from "./baseWeekCheck";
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
  function accept(state: BaseBlockState, choice: Choice, outcomes: Outcomes = comfortable, secondDay?: BaseWeekCheckAction["secondDay"]) {
    const action = { ...answer(state.week, choice, outcomes), ...(secondDay ? { secondDay } : {}) };
    const review = baseBlockReview(state, action, state.week.workouts[2].date);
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

  it.each([[20, 20, 20], [25, 34, 35], [80 / 60, 80 / 60, 80 / 60]])("reviews weekly balance after adding ten minutes to the chosen day's baseline", (...minutes) => {
    const { start, accept, options } = block(minutes, "build", { kind: "continuous" });
    const atSixExtra = accept(start, "build");
    const held = accept(atSixExtra, "repeat");
    const atEightExtra = accept(held, "build");
    expect(atEightExtra.reviewOtherDays).toBe(false);
    const atTenExtra = accept(atEightExtra, "build");
    expect(Math.round(longerTime(atTenExtra) * 60)).toBe(Math.round(minutes[2] * 60) + 600);
    expect(atTenExtra.reviewOtherDays).toBe(true);
    expect(atTenExtra.week.mode.kind).toBe("continuous");
    expect(options(atTenExtra)).toEqual(["repeat", "ease"]);
    expect(longerTime(accept(atTenExtra, "repeat"))).toBe(longerTime(atTenExtra));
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

describe("choosing a second day after ten comfortable minutes of progress", () => {
  function atBalance(minutes: readonly number[] = [20, 20, 20]) {
    const path = block(minutes);
    let balance = path.start;
    for (const choice of ["build", "repeat", "build", "build"] as const) balance = path.accept(balance, choice);
    return { ...path, balance };
  }

  it.each(["monday", "saturday"] as const)("previews %s alongside repeating the same dated week", (day) => {
    const { opening, followUp, accept, balance } = atBalance();
    const keep = accept(balance, "repeat");
    const grow = accept(balance, "build_second", comfortable, day);
    expect(keep.week.totalMinutes).toBe(70);
    expect(grow.week.totalMinutes).toBe(72);
    expect(grow.week.mode).toEqual(opening.mode);
    expect(grow.secondDay).toBe(day);
    expect(grow.week.workouts).toEqual(keep.week.workouts.map((run) => ({
      ...run, minutes: run.day === day ? 22 : run.minutes,
    })));
    expect(grow.reviews.slice(-1)[0].version).toBe(BASE_SECOND_DAY_VERSION);
    expect(replayBaseBlock(opening, followUp, JSON.parse(JSON.stringify(grow.reviews)))).toEqual(grow);
    expect(balance.secondDay).toBeNull();
    expect(balance.week.totalMinutes).toBe(70);
  });

  it("uses actual outing durations and keeps the extended day across subsequent comfortable holds", () => {
    const { accept, balance } = atBalance([24, 17, 35]);
    const next = accept(balance, "build_second", comfortable, "monday");
    let held = next;
    for (let i = 0; i < 4; i++) held = accept(held, "repeat");
    expect(held.week.workouts.map((run) => run.minutes)).toEqual([19, 45, 24]);
    expect(held.reviews.slice(-1)[0].version).toBe(BASE_SECOND_DAY_VERSION);
    expect(() => accept(held, "build_second", comfortable, "saturday")).toThrow();
    expect(() => accept(held, "build_second", comfortable, "monday")).toThrow();
    expect(() => accept(held, "build")).toThrow();
    expect(accept(held, "ease_second").week.workouts.map((run) => run.minutes)).toEqual([17, 45, 24]);
  });

  it.each(["ease_second", "repeat"] as const)("can choose 30 as the weekday goal and take a %s week after three increases", (recovery) => {
    const { accept, balance, opening, followUp } = atBalance();
    const at22 = accept(balance, "build_second", comfortable, "monday");
    expect(at22.secondDayTargetMinutes).toBeNull();
    expect(accept(at22, "repeat").secondDayTargetMinutes).toBeNull();
    const at24 = accept(at22, "build_second_toward_30");
    expect(at24).toMatchObject({ secondDay: "monday", secondDayTargetMinutes: 30, previousComfortableSecondPeak: 22 });
    const at26 = accept(at24, "build_second_toward_30");
    expect(at26).toMatchObject({ suggestEasierSecondWeek: true, easierSecondMinutes: 24 });
    expect(() => accept(at26, "build_second_toward_30")).toThrow(/lighter week/);
    const afterRecovery = accept(at26, recovery);
    expect(afterRecovery.previousComfortableSecondPeak).toBe(26);
    const steady = recovery === "ease_second" ? accept(afterRecovery, "build_second_toward_30") : afterRecovery;
    expect(steady.suggestEasierSecondWeek).toBe(false);
    const at28 = accept(steady, "build_second_toward_30");
    const at30 = accept(at28, "build_second_toward_30");
    expect(at30.week.workouts.map((run) => run.minutes)).toEqual([30, 30, 20]);
    expect(at30.week.mode).toEqual(opening.mode);
    expect(at30.previousComfortableSecondPeak).toBe(28);
    expect(() => accept(at30, "build_second_toward_30")).toThrow(/already covers/);
    const confirmed = accept(at30, "repeat");
    expect(confirmed.previousComfortableSecondPeak).toBe(30);
    expect(replayBaseBlock(opening, followUp, JSON.parse(JSON.stringify(confirmed.reviews)))).toEqual(confirmed);
  });

  it.each(["difficult", "travel_miss"] as const)("retains the weekday goal after a %s at 24 and after easing back to the original 20", (outcome) => {
    const { accept, balance } = atBalance();
    const at22 = accept(balance, "build_second", comfortable, "saturday");
    const at24 = accept(at22, "build_second_toward_30");
    const report = ["comfortable", "comfortable", outcome] as const;
    expect(() => accept(at24, "repeat", report)).toThrow();
    expect(() => accept(at24, "build_second_toward_30", report)).toThrow();
    const backTo22 = accept(at24, "ease_second", report);
    expect(backTo22.week.workouts.map((run) => run.minutes)).toEqual([20, 30, 22]);
    expect(backTo22.previousComfortableSecondPeak).toBe(22);
    const baseline = accept(backTo22, "ease_second", report);
    expect(baseline).toMatchObject({ secondDay: "saturday", secondDayTargetMinutes: 30 });
    expect(baseline.week.workouts.map((run) => run.minutes)).toEqual([20, 30, 20]);
    const travel = ["comfortable", "comfortable", "travel_miss"] as const;
    expect(accept(baseline, "repeat", travel).week.totalMinutes).toBe(70);
    expect(() => accept(baseline, "ease", travel)).toThrow();
    expect(accept(baseline, "build_second_toward_30").week.workouts.map((run) => run.minutes)).toEqual([20, 30, 22]);
  });

  it("offers just one minute when needed and only offers the goal to a weekday below 30", () => {
    const { accept, balance } = atBalance([27, 34, 35]);
    const near = accept(balance, "build_second", comfortable, "saturday");
    const capped = accept(near, "build_second_toward_30");
    expect(capped.week.workouts.map((run) => run.minutes)).toEqual([34, 45, 30]);
    expect(capped.week.totalMinutes).toBe(near.week.totalMinutes + 1);
    expect(() => accept(balance, "build_second_toward_30")).toThrow();
    const above = accept(balance, "build_second", comfortable, "monday");
    expect(() => accept(above, "build_second_toward_30")).toThrow(/already covers/);
    expect(accept(above, "repeat").secondDayTargetMinutes).toBeNull();
    const action = answer(near.week, "build_second_toward_30");
    for (const overrides of [
      { safety: "concern" }, { repeatable: false }, { secondDay: "monday" },
      { results: answer(near.week, "repeat", ["comfortable", "comfortable", "unknown"]).results },
      { results: answer(near.week, "repeat", ["comfortable", "comfortable", "partial"]).results },
    ] as const) {
      expect(evaluateBaseBlockCheck(near, { ...action, ...overrides }, near.week.workouts[2].date).kind).toBe("hold");
    }
  });

  it.each(["travel_miss", "difficult"] as const)("keeps the selected day's %s and offers its earlier time", (outcome) => {
    const { accept, balance } = atBalance();
    const raised = accept(balance, "build_second", comfortable, "saturday");
    const report = ["comfortable", "comfortable", outcome] as const;
    expect(() => accept(raised, "repeat", report)).toThrow();
    expect(() => accept(raised, "ease", report)).toThrow();
    const next = accept(raised, "ease_second", report);
    expect(next.secondDay).toBeNull();
    expect(next.week.workouts.map((run) => run.minutes)).toEqual([20, 30, 20]);
    expect(next.lastCheck.action.results[2]).toEqual({ date: raised.week.workouts[2].date, outcome });
    expect(accept(next, "build_second", comfortable, "monday").secondDay).toBe("monday");
    for (const unclear of ["partial", "unknown", "missed"] as const) {
      expect(() => accept(raised, "ease_second", ["comfortable", "comfortable", unclear])).toThrow();
    }
    expect(() => accept(raised, "ease_second", ["partial", "comfortable", outcome])).toThrow();
  });

  it("requires the balance milestone, the runner's actual day, all three dated outcomes and explicit readiness", () => {
    const { opening, start, balance, accept } = atBalance();
    expect(() => accept(start, "build_second", comfortable, "monday")).toThrow();
    expect(() => accept(balance, "build_second", comfortable, "wednesday")).toThrow();
    expect(() => accept(balance, "build_second", comfortable, "thursday")).toThrow();
    expect(() => accept(balance, "ease_second")).toThrow();
    const action = { ...answer(balance.week, "build_second"), secondDay: "monday" as const };
    const due = balance.week.workouts[2].date;
    for (const fields of [
      { repeatable: false }, { safety: "concern" }, { safety: "unknown" },
      { results: answer(opening, "repeat").results },
      { results: answer(balance.week, "build_second", ["comfortable", "travel_miss", "comfortable"]).results },
    ] as const) expect(evaluateBaseBlockCheck(balance, { ...action, ...fields }, due).kind).toBe("hold");
    expect(evaluateBaseBlockCheck(balance, action, balance.week.workouts[0].date).kind).toBe("hold");
    const impossible = atBalance([1_440, 17, 20]);
    expect(() => impossible.accept(impossible.balance, "build_second", comfortable, "saturday")).toThrow();
  });

  it("keeps old decisions strict and rejects missing, forged and downgraded ordinary-day records", () => {
    const { opening, followUp, balance, accept } = atBalance();
    const action = answer(balance.week, "build_second");
    for (const malformed of [
      action, { ...action, secondDay: "funday" }, { ...action, choice: "ease_second", secondDay: "monday" },
      { ...action, choice: "build", secondDay: "saturday" },
    ]) expect(isBaseWeekCheckAction(malformed)).toBe(false);
    const select = { ...action, secondDay: "monday" as const };
    expect(evaluateBaseWeekCheck(opening, { ...answer(opening, "build_second"), secondDay: "monday" }, opening.workouts[2].date).kind).toBe("hold");
    expect(() => decodeBaseWeekCheck(opening, { ...followUp, action: { ...followUp.action, choice: "build_second", secondDay: "monday" } })).toThrow();
    expect(() => replayBaseBlock(opening, followUp, [...balance.reviews, {
      version: BASE_BLOCK_VERSION, reviewDate: balance.week.workouts[2].date, action: select,
    }])).toThrow(/version/);
    const raised = accept(balance, "build_second", comfortable, "monday");
    expect(() => replayBaseBlock(opening, followUp, [...raised.reviews, {
      version: BASE_BLOCK_VERSION, reviewDate: raised.week.workouts[2].date, action: answer(raised.week, "repeat"),
    }])).toThrow(/version/);
  });
});

describe("building toward both three-day marathon opening weeks", () => {
  // These base runners already have a familiar 30-minute easy outing.
  function established(minutes: readonly number[] = [20, 30, 28]) {
    return block(minutes, "repeat");
  }

  it("shows actual comfortable and scheduled minutes separately and lets a runner change one date or hold", () => {
    const { start, accept, opening, followUp } = established();
    expect(start.completionBridge).toMatchObject({ easyDay: "saturday", longerDay: "wednesday", longCycle: null });
    expect(start.reportedChecks).toEqual([{ reviewedWeek: opening, check: followUp }]);
    const easy = accept(start, "build_bridge_easy");
    expect(easy.week.workouts.map((run) => run.minutes)).toEqual([30, 30, 22]);
    expect(easy.completionBridge?.days.find((run) => run.day === "saturday")?.lastComfortableMinutes).toBe(20);
    expect(easy.week.mode).toEqual(opening.mode);
    expect(accept(easy, "repeat").completionBridge?.days.find((run) => run.day === "saturday")?.lastComfortableMinutes).toBe(22);
    expect(accept(start, "repeat").week.totalMinutes).toBe(80);
    expect(accept(start, "build_bridge_long").week.totalMinutes).toBe(82);
    expect(() => accept(start, "build_bridge_easy", ["partial", "comfortable", "comfortable"])).toThrow();
    const earlier = block();
    expect(() => earlier.accept(earlier.start, "build_bridge_easy")).toThrow();
  });

  it("can start the bridge immediately after reporting the previously scheduled 30-minute ordinary outing", () => {
    const { start, accept } = block();
    let state = start;
    for (const choice of ["build", "repeat", "build", "build"] as const) state = accept(state, choice);
    state = accept(state, "build_second", comfortable, "monday");
    for (const choice of ["build_second_toward_30", "build_second_toward_30", "repeat", "build_second_toward_30", "build_second_toward_30"] as const) {
      state = accept(state, choice);
    }
    expect(state.previousComfortableSecondPeak).toBe(28);
    expect(() => accept(state, "build_bridge_easy", ["travel_miss", "comfortable", "comfortable"])).toThrow();
    const easy = accept(state, "build_bridge_easy");
    expect(easy.week.workouts.map((run) => run.minutes)).toEqual([30, 30, 22]);
    expect(easy.reportedChecks).toHaveLength(easy.reviews.length + 1);
    expect(easy.reportedChecks.at(-1)?.reviewedWeek.workouts[0].minutes).toBe(30);
    expect(easy.reportedChecks.at(-1)?.check.action.results[0].outcome).toBe("comfortable");
  });

  it.each(["travel_miss", "difficult"] as const)("restores only the previously comfortable easy day after %s", (outcome) => {
    const { start, accept } = established();
    const at22 = accept(start, "build_bridge_easy");
    const issue = ["comfortable", "comfortable", outcome] as const;
    expect(() => accept(at22, "build_bridge_long", issue)).toThrow();
    expect(() => accept(at22, "repeat", issue)).toThrow();
    const eased = accept(at22, "ease_bridge_easy", issue);
    expect(eased.week.workouts.map((run) => run.minutes)).toEqual([30, 30, 20]);
    expect(eased.lastCheck.action.results[2].outcome).toBe(outcome);
  });

  it("keeps the longer and familiar outings on alternating weeks on the same weekday", () => {
    const { start, accept, opening, followUp } = established();
    const at32 = accept(start, "build_bridge_long");
    const cycle = { phase: "long", familiarMinutes: 30, lastComfortableLongMinutes: 30, lastLongOutcome: null };
    expect(at32.completionBridge?.longCycle).toEqual(cycle);
    expect(() => accept(at32, "build_bridge_long")).toThrow();
    expect(() => accept(at32, "repeat")).toThrow();
    const steady = accept(at32, "return_bridge_familiar");
    expect(steady.completionBridge?.longCycle).toEqual({ ...cycle, phase: "familiar", lastComfortableLongMinutes: 32, lastLongOutcome: "comfortable" });
    expect(steady.week.workouts.map((run) => run.minutes)).toEqual([30, 30, 20]);
    const at34 = accept(steady, "build_bridge_long");
    expect(at34.week.workouts.map((run) => run.minutes)).toEqual([30, 34, 20]);
    expect(accept(steady, "repeat_bridge_long").week.totalMinutes).toBe(82);
    expect(accept(steady, "repeat").week.totalMinutes).toBe(80);
    expect(replayBaseBlock(opening, followUp, JSON.parse(JSON.stringify(at34.reviews)))).toEqual(at34);
    const priorDates = steady.week.workouts.map((run) => run.date);
    expect(at34.week.workouts.map((run) => run.date > priorDates[2])).toEqual([true, true, true]);
  });

  it.each(["difficult", "travel_miss"] as const)("keeps the familiar slot and restores the last comfortable longer turn after %s", (outcome) => {
    const { start, accept } = established();
    const at32 = accept(start, "build_bridge_long");
    const steady = accept(at32, "return_bridge_familiar");
    const at34 = accept(steady, "build_bridge_long");
    const afterMiss = accept(at34, "return_bridge_familiar", ["comfortable", outcome, "comfortable"]);
    expect(afterMiss.week.workouts[1].minutes).toBe(30);
    expect(afterMiss.completionBridge?.longCycle).toMatchObject({ lastComfortableLongMinutes: 32, lastLongOutcome: outcome });
    expect(() => accept(afterMiss, "build_bridge_long")).toThrow(/Repeat/);
    const restored = accept(afterMiss, "repeat_bridge_long");
    expect(restored.week.workouts[1].minutes).toBe(32);
    expect(accept(accept(restored, "return_bridge_familiar"), "build_bridge_long").week.workouts[1].minutes).toBe(34);
  });

  it("keeps the last real longer turn when a runner holds that slot to change a different day", () => {
    const { start, accept } = established();
    const peak = accept(start, "build_bridge_long");
    const familiar = accept(peak, "return_bridge_familiar");
    const easy = accept(familiar, "build_bridge_easy");
    expect(easy.week.workouts.map((run) => run.minutes)).toEqual([30, 30, 22]);
    const nextFamiliar = accept(easy, "return_bridge_familiar");
    expect(accept(nextFamiliar, "repeat_bridge_long").week.workouts[1].minutes).toBe(32);

    const failedPeak = accept(nextFamiliar, "build_bridge_long");
    const afterMiss = accept(failedPeak, "return_bridge_familiar", ["comfortable", "travel_miss", "comfortable"]);
    const heldSlot = accept(afterMiss, "repeat");
    const reportedHold = accept(heldSlot, "return_bridge_familiar");
    expect(() => accept(reportedHold, "build_bridge_long")).toThrow(/Repeat/);
    expect(accept(reportedHold, "repeat_bridge_long").week.workouts[1].minutes).toBe(32);
  });

  it("rehearses the full journey from three 20-minute days through a comfortably reported pair at the draft opening", () => {
    const { start, accept } = block();
    let state = start;
    for (const choice of ["build", "repeat", "build", "build"] as const) state = accept(state, choice);
    state = accept(state, "build_second", comfortable, "monday");
    for (const choice of ["build_second_toward_30", "build_second_toward_30", "repeat", "build_second_toward_30", "build_second_toward_30"] as const) {
      state = accept(state, choice);
    }
    expect(state.week.workouts.map(run => run.minutes)).toEqual([30, 30, 20]);

    for (const expected of [22, 24, 26, 28, 30]) {
      if (state.completionBridge!.suggestEasierWeek) state = accept(state, "repeat");
      state = accept(state, "build_bridge_easy");
      expect(state.week.workouts.map(run => run.minutes)).toEqual([30, 30, expected]);
    }
    const mode = state.week.mode;
    for (let nextPeak = 32; nextPeak <= 60; nextPeak += 2) {
      if (state.completionBridge!.suggestEasierWeek) {
        const previous = nextPeak - 2;
        state = accept(state, "repeat_bridge_long");
        expect(state.week.workouts.map(run => run.minutes)).toEqual([30, previous, 30]);
        state = accept(state, "return_bridge_familiar");
      }
      state = accept(state, "build_bridge_long");
      expect(state.week.workouts.map(run => run.minutes)).toEqual([30, nextPeak, 30]);
      expect(state.week.mode).toEqual(mode);
      state = accept(state, "return_bridge_familiar");
      expect(state.week.workouts.map(run => run.minutes)).toEqual([30, 30, 30]);
    }
    expect(state.completionBridge?.longCycle?.lastComfortableLongMinutes).toBe(60);
    expect(() => accept(state, "build_bridge_long")).toThrow();
    const again = accept(state, "repeat_bridge_long");
    expect(again.week.workouts.map(run => run.minutes)).toEqual([30, 60, 30]);
    const lastPair = again.reportedChecks.slice(-2).map(({ reviewedWeek, check }) => ({
      minutes: reviewedWeek.workouts.map(run => run.minutes),
      reports: check.action.results.map(run => run.outcome),
    }));
    expect(lastPair).toEqual([
      { minutes: [30, 60, 30], reports: [...comfortable] },
      { minutes: [30, 30, 30], reports: [...comfortable] },
    ]);
  });

  it("counts gains on both days together and keeps mandatory familiar weeks in their own slots", () => {
    const { start, accept } = established();
    const easy22 = accept(start, "build_bridge_easy");
    const easy24 = accept(easy22, "build_bridge_easy");
    const long32 = accept(easy24, "build_bridge_long");
    expect(long32.completionBridge?.suggestEasierWeek).toBe(true);
    const familiar = accept(long32, "return_bridge_familiar");
    expect(familiar.completionBridge?.suggestEasierWeek).toBe(true);
    expect(() => accept(familiar, "build_bridge_easy")).toThrow(/lighter/);
    expect(() => accept(familiar, "build_bridge_long")).toThrow(/lighter/);
    const repeated = accept(familiar, "repeat_bridge_long");
    expect(accept(accept(repeated, "return_bridge_familiar"), "build_bridge_long").week.workouts[1].minutes).toBe(34);
  });

  it("caps both outings, keeps the qualifying weekday stable, and replays only the matching rule versions", () => {
    const { start, accept, opening, followUp } = established([29, 31, 57]);
    const balanced = accept(start, "build_bridge_easy");
    expect(balanced.week.workouts.map((run) => run.minutes)).toEqual([31, 59, 30]);
    expect(balanced.completionBridge?.easyDay).toBe("saturday");
    expect(() => accept(balanced, "build_bridge_easy")).toThrow();
    const target = accept(balanced, "build_bridge_long");
    expect(target.week.workouts.map((run) => run.minutes)).toEqual([31, 60, 30]);
    const lighter = accept(target, "return_bridge_familiar");
    expect(() => accept(lighter, "build_bridge_long")).toThrow(/already/);
    expect(accept(lighter, "repeat_bridge_long").week.workouts[1].minutes).toBe(60);
    expect(target.reviews.map((review) => review.version)).toEqual(["base-block@3", "base-block@3"]);
    expect(() => replayBaseBlock(opening, followUp, [{ ...balanced.reviews[0], version: BASE_SECOND_DAY_VERSION }])).toThrow(/version/);
    expect(() => replayBaseBlock(opening, followUp, [balanced.reviews[0], { ...target.reviews[1], version: BASE_BLOCK_VERSION }])).toThrow(/version/);
    const action = answer(start.week, "build_bridge_easy");
    expect(isBaseWeekCheckAction({ ...action, secondDay: "sunday" })).toBe(false);
    for (const overrides of [{ safety: "concern" }, { repeatable: false }, { results: followUp.action.results }] as const) {
      expect(evaluateBaseBlockCheck(start, { ...action, ...overrides }, start.week.workouts[2].date).kind).toBe("hold");
    }
  });
});
