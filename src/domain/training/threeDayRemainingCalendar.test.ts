import { describe, expect, it } from "vitest";
import { createDateOnly } from "./dates";
import { addDays } from "./rehearsalWeekCalendar";
import { evaluateThreeDayCalendar, type ThreeDayCalendarInput } from "./threeDayCalendar";
import { compareThreeDayRemainingCalendar as compare } from "./threeDayRemainingCalendar";
import {
  applyThreeDayTrainingAction as apply, nextThreeDayReview, replayThreeDayTraining as replay, type ThreeDayTrainingAction,
  type ThreeDayTrainingOutcome, type ThreeDayTrainingReport, type ThreeDayTrainingReview,
} from "./threeDayTrainingCheck";

const fixture: ThreeDayCalendarInput = {
  earliestStartDate: "2026-10-26", raceDate: "2027-03-14", fixedDay: "tuesday", growingDay: "thursday",
  longDay: "sunday", familiarLongMinutes: 30, dayLimitsMinutes: { thursday: 50 }, cutoffMinutes: 360,
  ordinarySwapWeeks: [15, 17],
};

function account(choice: number, input = fixture) {
  const calendar = evaluateThreeDayCalendar(input);
  expect(calendar.status).toBe("fits");
  const week = (n: number) => calendar.weeks[n - 1];
  const end = (n: number) => week(n).workouts[2].date;
  const longDate = (n: number) => week(n).workouts.find(run => run.role === "long")!.date;
  let history: readonly ThreeDayTrainingReview[] = [];
  const submit = (action: ThreeDayTrainingAction, n: number) => { history = apply(input, history, action, end(n)); };
  const report = (n: number, outcome: ThreeDayTrainingOutcome = "comfortable", extra: Partial<ThreeDayTrainingReport> = {}) => {
    submit({ kind: "report", report: { week: n, safety: "clear", results: week(n).workouts.map(run =>
      ({ date: run.date, outcome: run.role === "long" ? outcome : "comfortable" })), ...extra } }, n);
  };
  report(1); report(2); report(3, "travel_miss");
  submit({ kind: "repeat", week: 3, targetDate: longDate(5), minutes: 60 }, 3);
  report(4); report(5); report(6, "comfortable", { recovered: true });
  submit({ kind: "resume", week: 6, targetDate: longDate(7), minutes: choice }, 6);
  return { report, submit, longDate, end, history: () => history, state: () => replay(input, history) };
}

describe("remaining calendar after an approved longer-outing choice", () => {
  it("keeps approved travel dates and minutes when comparing the next longer outing", () => {
    const a = account(75);
    const [tuesday, thursday] = a.state().calendar.weeks[8].workouts;
    const friday = addDays(thursday.date, 1);
    a.submit({ kind: "date", version: 1, change: { kind: "move", date: thursday.date, to: friday, confirmed: true } }, 6);
    a.submit({ kind: "date", version: 1, change: { kind: "skip", date: tuesday.date } }, 6);
    a.report(7);
    a.report(8, "comfortable", { recovered: true });
    const result = compare(fixture, a.state(), a.end(8));
    if (result.status !== "ready") throw new Error(result.reason);
    expect(result.remaining[0].workouts[0].skipped).toBe(true);
    expect(result.remaining[0].workouts[1].date).toBe(friday);
    expect(result.slots[0]).toMatchObject({ originalWeekTotal: 180, stepMinutes: 95, stepWeekTotal: 140 });
  });

  it("reopens a pending choice on Home and advances after the runner approves it", () => {
    const a = account(75);
    a.report(7);
    a.report(8, "comfortable", { recovered: true });
    expect(nextThreeDayReview(fixture, a.state(), a.end(8))?.week).toBe(8);
    a.submit({ kind: "remaining", week: 8, targetDate: a.longDate(9), minutes: 95 }, 8);
    expect(nextThreeDayReview(fixture, a.state(), a.end(8))?.week).toBe(9);
  });

  it.each([
    { minutes: 60, increase: 75, steps: [75, 95, 115, 135, 155], totals: [150, 175, 195, 220, 240],
      extra: 3, peakDate: "2027-04-04", raceDate: "2027-04-25" },
    { minutes: 75, increase: 60, steps: [95, 115, 135, 155, 175], totals: [170, 195, 215, 240, 260],
      extra: 2, peakDate: "2027-03-21", raceDate: "2027-04-11" },
  ])("compares each unchanged date after a comfortable $minutes and a recovered familiar week", example => {
    const a = account(example.minutes);
    a.report(7); a.report(8, "comfortable", { recovered: true });
    const state = a.state();
    const before = JSON.stringify([state, fixture]);
    const result = compare(fixture, state, a.end(8));
    expect(result.status).toBe("ready");
    if (result.status !== "ready") throw new Error(result.reason);
    expect(result).toMatchObject({ confirmed: { date: "2026-12-13", minutes: example.minutes }, familiar: { date: "2026-12-20", minutes: 30 },
      firstJumpMinutes: example.increase, daysToRace: 84, daysToTaper: 64, taperStart: "2027-02-22",
      peakMinutes: 210, extraSlots: example.extra, extraDays: example.extra * 14, laterPeakDate: example.peakDate, laterRaceDate: example.raceDate });
    expect(result.slots.map(s => s.date)).toEqual(["2026-12-27", "2027-01-10", "2027-01-24", "2027-02-07", "2027-02-21"]);
    expect(result.slots.map(s => s.originalWeekTotal)).toEqual([210, 235, 255, 280, 295]);
    expect(result.slots.map(s => s.stepMinutes)).toEqual(example.steps);
    expect(result.slots.map(s => s.stepWeekTotal)).toEqual(example.totals);
    expect(result.slots.filter(s => s.measured).map(s => s.week)).toEqual([9, 13, 17]);
    expect(result.baseWeek.workouts.map(r => [r.day, r.minutes])).toEqual([["tuesday", 30], ["thursday", 35], ["sunday", 30]]);
    const swapped = result.remaining.filter(w => w.week === 15 || w.week === 17);
    for (const week of swapped) expect(week.workouts.slice(0, 2).map(r => r.minutes)).toEqual([55, 30]);
    expect(result.remaining.slice(-3).map(w => w.totalMinutes)).toEqual([95, 80, 35]);
    expect(JSON.stringify([state, fixture])).toBe(before);
  });

  it.each(["unknown", "difficult", "partial", "travel_miss", "missed"] as const)("withholds progression with a %s outing", outcome => {
    for (const troubled of [7, 8]) {
      const a = account(75);
      a.report(7, troubled === 7 ? outcome : "comfortable");
      a.report(8, troubled === 8 ? outcome : "comfortable");
      expect(compare(fixture, a.state(), a.end(8))).toMatchObject({ status: "waiting", selected: { date: "2026-12-13", minutes: 75 } });
    }
  });

  it("distinguishes selection, missing reports, an unanswered recovery question and an explicit no", () => {
    const a = account(75);
    expect(compare(fixture, replay(fixture, []), a.end(8)).status).toBe("unavailable");
    expect(compare(fixture, a.state(), a.end(6))).toMatchObject({ status: "waiting", selected: { minutes: 75 }, reason: expect.stringMatching(/week 7/) });
    a.report(7);
    expect(compare(fixture, a.state(), a.end(7))).toMatchObject({ status: "waiting", reason: expect.stringMatching(/week 8/) });
    a.report(8);
    expect(compare(fixture, a.state(), a.end(8))).toMatchObject({ status: "waiting", reason: expect.stringMatching(/confirm/i) });
    a.report(8, "comfortable", { recovered: false });
    expect(compare(fixture, a.state(), a.end(8))).toMatchObject({ status: "waiting", reason: expect.stringMatching(/recovery still feels different/) });
  });

  it("does not offer further increases after a newer safety concern, a correction or a passed decision date", () => {
    const a = account(60);
    a.report(7); a.report(8, "comfortable", { recovered: true });
    expect(compare(fixture, a.state(), a.end(9))).toMatchObject({ status: "waiting", reason: expect.stringMatching(/no longer ahead/) });
    const state = a.state();
    const [tuesday] = state.calendar.weeks[8].workouts;
    const review = apply(fixture, a.history(), { kind: "report", report: { week: 9, safety: "concern",
      results: state.calendar.weeks[8].workouts.map(run => ({ date: run.date, outcome: "unknown" })) } }, tuesday.date);
    expect(compare(fixture, replay(fixture, review), tuesday.date)).toMatchObject({ status: "waiting", reason: expect.stringMatching(/safety concern/) });
    const w7 = state.reports.find(r => r.week === 7)!;
    const correction = apply(fixture, a.history(), { kind: "report", report: { ...w7, safety: "unknown" } }, addDays(a.end(8), 1));
    expect(compare(fixture, replay(fixture, correction), addDays(a.end(8), 1))).toMatchObject({ status: "waiting", reason: expect.stringMatching(/safety check/) });
    expect(compare(fixture, state, addDays(a.end(8), -1)).status).toBe("waiting");
  });

  it("uses the runner's Thursday longer date and preserves the actual interval from peak to Sunday race", () => {
    const input: ThreeDayCalendarInput = { ...fixture, longDay: "thursday", growingDay: "sunday", dayLimitsMinutes: { thursday: 210 } };
    const a = account(75, input);
    a.report(7); a.report(8, "comfortable", { recovered: true });
    const result = compare(input, a.state(), createDateOnly("2026-12-20"));
    expect(result).toMatchObject({ status: "ready", confirmed: { day: "thursday", date: "2026-12-10" },
      laterPeakDate: "2027-03-18", laterRaceDate: "2027-04-11", baseWeek: { totalMinutes: 95 } });
    if (result.status === "ready") expect(result.slots[0].date).toBe("2026-12-24");
  });

  function weekNine() {
    const a = account(75);
    a.report(7); a.report(8, "comfortable", { recovered: true });
    a.submit({ kind: "remaining", week: 8, targetDate: a.longDate(9), minutes: 95 }, 8);
    return a;
  }

  it("keeps the actual saved later outing distinct from the next printed target until recovery is confirmed", () => {
    const a = weekNine();
    const expected = { selected: { date: a.longDate(9), minutes: 95 },
      nextOriginal: { week: 11, date: a.longDate(11), minutes: 155 } };
    expect(compare(fixture, a.state(), a.end(8))).toMatchObject({ status: "waiting", ...expected, reason: expect.stringMatching(/week 9/) });
    a.report(9); a.report(10);
    expect(compare(fixture, a.state(), a.end(10))).toMatchObject({ status: "waiting", ...expected, reason: expect.stringMatching(/confirm/i) });
    a.report(10, "comfortable", { recovered: false });
    expect(compare(fixture, a.state(), a.end(10))).toMatchObject({ status: "waiting", ...expected, reason: expect.stringMatching(/different/i) });
    a.report(10, "comfortable", { recovered: true });
    expect(compare(fixture, a.state(), a.end(10))).toMatchObject({ status: "ready", confirmed: expected.selected,
      baseWeek: { week: 10 }, slots: expect.arrayContaining([{ week: 11, date: a.longDate(11),
        originalMinutes: 155, originalWeekTotal: 235, stepMinutes: 115, stepWeekTotal: 195, measured: false }]) });
    const expired = compare(fixture, a.state(), a.longDate(11));
    expect(expired).toMatchObject({ status: "waiting", reason: expect.stringMatching(/week 11.*no catch-up/i),
      nextOriginal: { week: 13, date: a.longDate(13), minutes: 175 } });
    a.report(11);
    expect(compare(fixture, a.state(), a.end(11))).toMatchObject({ status: "waiting", reason: expect.stringMatching(/week 11 are recorded.*familiar base/i) });
    expect(compare(fixture, a.state(), a.end(18))).toMatchObject({ status: "terminal", selected: expected.selected,
      reason: expect.stringMatching(/Taper has started/), taperStart: "2027-02-22", raceDate: fixture.raceDate });
    expect(compare(fixture, a.state(), a.end(20))).toMatchObject({ status: "terminal", reason: expect.stringMatching(/Today is the scheduled race date/) });
    expect(compare(fixture, a.state(), addDays(a.end(20), 1))).toMatchObject({ status: "terminal", reason: expect.stringMatching(/race date has passed/) });
  });

  it("uses a newly corrected concern even when its workout preceded the latest accepted change", () => {
    const a = weekNine();
    a.report(9); a.report(10, "comfortable", { recovered: true });
    const w8 = a.state().reports.find(r => r.week === 8)!;
    const history = apply(fixture, a.history(), { kind: "report", report: { ...w8, safety: "concern" } }, a.end(10));
    expect(compare(fixture, replay(fixture, history), a.end(10))).toMatchObject({ status: "waiting", reason: expect.stringMatching(/safety concern/) });
    const action = { kind: "remaining" as const, week: 10, targetDate: a.longDate(11), minutes: 115 };
    expect(() => apply(fixture, history, action, a.end(10))).toThrow();
    const corrected = apply(fixture, history, { kind: "report", report: w8 }, a.end(10));
    expect(compare(fixture, replay(fixture, corrected), a.end(10)).status).toBe("ready");
    expect(apply(fixture, corrected, action, a.end(10))).toHaveLength(corrected.length + 1);
  });

  it.each(["difficult", "travel_miss", "partial", "unknown"] as const)(
    "rejects generic and rolling changes after a %s longer outing even after the lighter week", outcome => {
      const a = weekNine();
      a.report(9, outcome);
      a.report(10, "comfortable", outcome === "difficult" ? { recovered: true } : {});
      for (const kind of ["repeat", "resume", "remaining"] as const) {
        for (const week of [9, 10]) {
          for (const minutes of [75, 95, 115]) {
            expect(() => a.submit({ kind, week, minutes, targetDate: a.longDate(11) }, 10)).toThrow();
          }
        }
      }
    });

  it.each(["difficult", "partial", "unknown", "missed", "travel_miss"] as const)(
    "withholds the next choice if either week has a %s ordinary outing", outcome => {
      for (const changedWeek of [9, 10]) {
        const a = weekNine();
        const amended = (n: number) => a.state().calendar.weeks[n - 1].workouts.map(run => ({
          date: run.date, outcome: n === changedWeek && run.role === "fixed" ? outcome : "comfortable" as const,
        }));
        a.report(9, "comfortable", { results: amended(9) });
        a.report(10, "comfortable", { results: amended(10), ...(changedWeek === 10 && { recovered: true }) });
        expect(compare(fixture, a.state(), a.end(10))).toMatchObject({ status: "waiting", selected: { minutes: 95 } });
      }
    });

  it.each([
    { day: "sunday", targets: [75, 75, 75, 75, 75], extraSlots: [2, 3, 4, 5, 6] },
    { day: "thursday", targets: [95, 115, 135, 155, 175], extraSlots: [2, 2, 2, 2, 2] },
  ] as const)("rehearses one decision per $day outing all the way to taper", ({ day, targets, extraSlots }) => {
    const input: ThreeDayCalendarInput = day === "sunday" ? fixture :
      { ...fixture, longDay: day, growingDay: "sunday", dayLimitsMinutes: { thursday: 210, sunday: 55 } };
    const a = account(75, input);
    let previousMinutes = 75;
    const firstCalendar = evaluateThreeDayCalendar(input);
    for (const [i, minutes] of targets.entries()) {
      const source = 7 + 2 * i, target = source + 2;
      const before = a.state().calendar.weeks;
      const action = { kind: "remaining" as const, week: source + 1, targetDate: a.longDate(target), minutes };
      a.report(source);
      expect(() => a.submit(action, source)).toThrow();
      a.report(source + 1, "comfortable", { recovered: true });
      const result = compare(input, a.state(), a.end(source + 1));
      if (result.status !== "ready") throw new Error(result.reason);
      expect(result.confirmed).toMatchObject({ minutes: previousMinutes, date: a.longDate(source) });
      expect(result.slots[0]).toMatchObject({ week: target, date: a.longDate(target), originalMinutes:
        firstCalendar.weeks[target - 1].workouts.find(run => run.role === "long")!.minutes });
      expect(result.extraSlots).toBe(extraSlots[i]);
      expect(result.extraDays).toBe(extraSlots[i] * 14);
      expect(result.daysToTaper).toBe(64 - 14 * i);
      expect(result.daysToRace).toBe(84 - 14 * i);
      for (const forged of [{ ...action, minutes: result.slots[0].originalMinutes }, { ...action, targetDate: a.end(20) }]) {
        expect(() => a.submit(forged, source + 1)).toThrow();
      }
      expect(() => apply(input, a.history(), action, a.longDate(target))).toThrow();
      a.submit(action, source + 1);
      expect(() => a.submit(action, source + 1)).toThrow();
      const after = replay(input, JSON.parse(JSON.stringify(a.history())));
      expect(after.calendar.weeks).toEqual(before.map(week => week.week !== target ? week : {
        ...week, totalMinutes: week.totalMinutes - result.slots[0].originalMinutes + minutes,
        workouts: week.workouts.map(run => run.date === action.targetDate ? { ...run, minutes } : run),
      }));
      expect(after.reports.some(report => report.week === target)).toBe(false);
      previousMinutes = minutes;
    }
    const selected = { date: a.longDate(17), minutes: previousMinutes };
    expect(compare(input, a.state(), a.end(16))).toMatchObject({ status: "terminal", selected,
      finalOuting: { date: selected.date, targetMinutes: previousMinutes, outcome: "unknown" } });
    for (const outcome of ["comfortable", "difficult", "partial", "travel_miss"] as const) {
      a.report(17, outcome);
      expect(compare(input, a.state(), a.end(17))).toMatchObject({ status: "terminal", selected, finalOuting: { outcome } });
      expect(() => a.submit({ kind: "remaining", week: 17, targetDate: a.longDate(19), minutes: previousMinutes }, 17)).toThrow();
    }
    expect(a.state().calendar.weeks.slice(17)).toEqual(firstCalendar.weeks.slice(17));
  });
});
