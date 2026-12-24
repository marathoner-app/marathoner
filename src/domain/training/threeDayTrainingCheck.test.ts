import { describe, expect, it } from "vitest";
import { addDays } from "./rehearsalWeekCalendar";
import { evaluateThreeDayCalendar, THREE_DAY_CALENDAR_VERSION, type ThreeDayCalendarInput } from "./threeDayCalendar";
import { decodeSavedThreeDayCalendar, applyThreeDayCalendarCheck } from "./threeDayCalendarAccount";
import { compareThreeDayRemainingCalendar } from "./threeDayRemainingCalendar";
import {
  applyThreeDayTrainingAction as apply, nextThreeDayReview, isThreeDayTrainingAction, needsThreeDayRecoveryCheck,
  previewThreeDayTrainingCheck as preview, replayThreeDayTraining as replay, THREE_DAY_CHECK_VERSION,
  type ThreeDayTrainingAction, type ThreeDayTrainingOutcome, type ThreeDayTrainingReport, type ThreeDayTrainingReview,
} from "./threeDayTrainingCheck";

const input: ThreeDayCalendarInput = {
  earliestStartDate: "2026-12-28", raceDate: "2027-05-16", fixedDay: "tuesday", growingDay: "thursday",
  longDay: "sunday", familiarLongMinutes: 30, dayLimitsMinutes: { sunday: 210 },
  ordinarySwapWeeks: [3, 5], cutoffMinutes: 360,
};
const weeks = evaluateThreeDayCalendar(input).weeks;
function dateAt(n: number) { return weeks[n - 1].workouts[2].date; }
function report(n: number, outcome: ThreeDayTrainingOutcome = "comfortable", change: Partial<ThreeDayTrainingReport> = {}): ThreeDayTrainingReport {
  return { week: n, safety: "clear", results: weeks[n - 1].workouts.map(run => ({
    date: run.date, outcome: run.role === "long" ? outcome : "comfortable",
  })), ...change };
}
const save = (history: readonly ThreeDayTrainingReview[], r: ThreeDayTrainingReport, today = dateAt(r.week)) =>
  apply(input, history, { kind: "report", report: r }, today);
const actionFor = (week: number, minutes: number, dest: number) =>
  ({ kind: "repeat", week, targetDate: dateAt(dest), minutes } as const);
const ready = save(save([], report(1)), report(2));
const travel = report(3, "travel_miss");

describe("Training Check on the accepted three-day calendar", () => {
  it("counts three completed targets on both longer and shorter weeks, including a reported difficult completion", () => {
    for (const n of [1, 2]) {
      expect(preview(input, [], report(n), dateAt(n))).toMatchObject({ completed: 3, unknown: 0, proposal: null, canSave: true });
    }
    expect(preview(input, ready, report(3, "difficult"), dateAt(3))).toMatchObject({ completed: 3, proposal: null, familiar: { minutes: 30 } });
    expect(replay(input, ready).calendar.weeks).toEqual(weeks);
  });

  it("records a travel miss without a write to the schedule and repeats 60 only on the explicitly approved longer date", () => {
    expect(preview(input, ready, travel, dateAt(3))).toMatchObject({
      completed: 2, unknown: 0, familiar: { date: dateAt(4), minutes: 30 },
      proposal: { date: dateAt(5), beforeMinutes: 95, minutes: 60, priorDate: dateAt(1) },
    });
    const history = save(ready, travel);
    expect(replay(input, history).calendar.weeks).toEqual(weeks);
    const approved = apply(input, history, actionFor(3, 60, 5), dateAt(3));
    const state = replay(input, JSON.parse(JSON.stringify(approved)));
    expect(state.reports).toEqual([report(1), report(2), travel]);
    const all = state.calendar.weeks;
    expect(all.filter(w => w.week !== 5)).toEqual(weeks.filter(w => w.week !== 5));
    expect(all[4].totalMinutes).toBe(weeks[4].totalMinutes - 35);
    expect(all[4].workouts).toEqual(weeks[4].workouts.map(run =>
      run.role === "long" ? { ...run, minutes: 60, measured: true } : run));
    expect(preview(input, approved, travel, dateAt(3)).proposal).toBeNull();
    expect(() => apply(input, approved, actionFor(3, 60, 5), dateAt(3))).toThrow();
    // A later comfortable repeat establishes the duration actually prescribed on the amended calendar.
    const repeatFeltFine = save(approved, report(5));
    for (const n of [5, 6]) expect(preview(input, repeatFeltFine, report(n), dateAt(n))).toMatchObject({
      completed: 3, proposal: null, reason: expect.stringMatching(/not reassessed/),
    });
    expect(preview(input, repeatFeltFine, report(7, "travel_miss"), dateAt(7)).proposal).toMatchObject({
      priorDate: dateAt(5), minutes: 60, date: dateAt(9),
    });
  });

  it("waits for explicit recovery after an unusually difficult longer outing and a comfortable lighter week", () => {
    const hard = save(ready, report(3, "difficult"));
    expect(needsThreeDayRecoveryCheck(replay(input, hard), 4)).toBe(true);
    expect(preview(input, hard, report(3, "difficult"), dateAt(3)).reason).toContain(dateAt(4));
    for (const r of [report(4), report(4, "comfortable", { recovered: false }),
      report(4, "partial", { recovered: true }), report(4, "comfortable", { safety: "concern", recovered: true })]) {
      expect(preview(input, hard, r, dateAt(4)).proposal).toBeNull();
    }
    const recovered = report(4, "comfortable", { recovered: true });
    const p = preview(input, hard, recovered, dateAt(4));
    expect(p.proposal).toMatchObject({ date: dateAt(5), minutes: 60 });
    expect(p.reason).toContain(dateAt(3));
    const history = save(hard, recovered);
    expect(apply(input, history, actionFor(4, 60, 5), dateAt(4))).toHaveLength(5);
    expect(preview(input, history, report(4, "comfortable", { recovered: false }), dateAt(4)).proposal).toBeNull();
  });

  const buildRepeat = (hard: boolean) => hard
    ? apply(input, save(save(ready, report(3, "difficult")), report(4, "comfortable", { recovered: true })), actionFor(4, 60, 5), dateAt(4))
    : apply(input, save(ready, travel), actionFor(3, 60, 5), dateAt(3));
  const lighter = report(6, "comfortable", { recovered: true });
  const resume = (minutes: number) => ({ ...actionFor(6, minutes, 7), kind: "resume" as const });

  it("waits for actual reports from the resumed week and saves the lighter-week recovery answer separately", () => {
    const afterRepeat = save(buildRepeat(false), report(5));
    const approved = apply(input, save(afterRepeat, lighter), resume(75), dateAt(6));
    expect(needsThreeDayRecoveryCheck(replay(input, approved), 8)).toBe(false);
    const selection = replay(input, approved).calendar;
    const incomplete = save(approved, report(7, "unknown"));
    expect(needsThreeDayRecoveryCheck(replay(input, incomplete), 8)).toBe(false);
    expect(() => save(incomplete, report(8, "comfortable", { recovered: true }))).toThrow(/recovery question/);
    const complete = save(incomplete, report(7));
    expect(needsThreeDayRecoveryCheck(replay(input, complete), 8)).toBe(true);
    for (const recovered of [false, true]) {
      const history = save(complete, report(8, "comfortable", { recovered }));
      const state = replay(input, JSON.parse(JSON.stringify(history)));
      expect(state.reports.at(-1)?.recovered).toBe(recovered);
      expect(state.calendar.weeks).toEqual(selection.weeks);
    }
  });

  const selectedWeekSeven = (minutes: number) =>
    apply(input, save(save(buildRepeat(false), report(5)), lighter), resume(minutes), dateAt(6));
  const checkedWeekEight = report(8, "comfortable", { recovered: true });
  const remaining = (minutes: number) => ({ ...actionFor(8, minutes, 9), kind: "remaining" as const });

  it.each([[60, 60], [60, 75], [75, 75], [75, 95]])(
    "after confirming %i minutes, saves only the first remaining longer date at %i minutes",
    (confirmedMinutes, acceptedMinutes) => {
      const history = save(save(selectedWeekSeven(confirmedMinutes), report(7)), checkedWeekEight);
      const before = replay(input, history);
      const updated = apply(input, history, remaining(acceptedMinutes), dateAt(8));
      const after = replay(input, JSON.parse(JSON.stringify(updated)));
      expect(after.reports).toEqual(before.reports);
      expect(after.calendar.weeks).toEqual(before.calendar.weeks.map(week => week.week !== 9 ? week : {
        ...week, totalMinutes: week.totalMinutes - 135 + acceptedMinutes,
        workouts: week.workouts.map(run => run.role === "long" ? { ...run, minutes: acceptedMinutes } : run),
      }));
      expect(() => apply(input, updated, remaining(acceptedMinutes), dateAt(8))).toThrow();
      const nextStep = confirmedMinutes === 60 ? 75 : 95;
      const otherOption = acceptedMinutes === nextStep ? confirmedMinutes : nextStep;
      expect(() => apply(input, updated, remaining(otherOption), dateAt(8))).toThrow();
    });

  it("rejects remaining-calendar changes without the right reports, recovery, date, or authored target", () => {
    const selected = selectedWeekSeven(75);
    const confirmed = save(selected, report(7));
    const history = save(confirmed, checkedWeekEight);
    const concernDate = weeks[8].workouts[0].date;
    const withConcern = save(history, report(9, "unknown", { safety: "concern",
      results: weeks[8].workouts.map(run => ({ date: run.date, outcome: "unknown" })) }), concernDate);
    for (const unavailable of [selected, confirmed, save(confirmed, report(8)),
      save(confirmed, { ...checkedWeekEight, recovered: false }), save(history, report(7, "difficult"), dateAt(8)),
      save(history, report(8, "unknown")), withConcern]) {
      expect(() => apply(input, unavailable, remaining(95), unavailable === withConcern ? concernDate : dateAt(8))).toThrow();
    }
    for (const wrong of [remaining(60), remaining(115), remaining(135), { ...remaining(95), week: 7 },
      { ...remaining(95), targetDate: weeks[8].workouts[0].date }, { ...remaining(95), targetDate: dateAt(11) },
      { ...remaining(95), targetDate: dateAt(20) }, { ...remaining(95), kind: "resume" as const }]) {
      expect(() => apply(input, history, wrong, dateAt(8))).toThrow();
    }
    expect(() => apply(input, history, remaining(95), dateAt(9))).toThrow();
    expect(isThreeDayTrainingAction({ ...remaining(95), other: true })).toBe(false);
  });

  it("decodes the former travel-repeat rule without offering it again, then appends a current report", () => {
    const initial = save(save(selectedWeekSeven(75), report(7)), checkedWeekEight);
    const weekNine = apply(input, initial, remaining(95), dateAt(8));
    const missed = save(weekNine, report(9, "travel_miss"));
    expect(preview(input, missed, report(9, "travel_miss"), dateAt(9))).toMatchObject({ completed: 2, proposal: null });
    expect(() => apply(input, missed, actionFor(9, 75, 11), dateAt(9))).toThrow();
    const oldRepeat = { version: "three-day-training-check@1", reviewDate: dateAt(9), action: actionFor(9, 75, 11) };
    const history = [...missed.map(review => ({ ...review, version: oldRepeat.version })), oldRepeat];
    const saved = decodeSavedThreeDayCalendar({ revision: history.length + 1, version: THREE_DAY_CALENDAR_VERSION,
      acceptedOn: "2026-12-27", longerDate: "2026-12-20", lighterDate: "2026-12-27", source: "returnWeek",
      sourceRevision: 30, input, mode: { kind: "run_walk", runSeconds: 180, walkSeconds: 60 }, trainingChecks: history });
    const next = applyThreeDayCalendarCheck(saved, { kind: "report", report: report(11) }, dateAt(11));
    const reopened = decodeSavedThreeDayCalendar(JSON.parse(JSON.stringify(next)));
    expect(reopened.trainingChecks?.slice(0, -1)).toEqual(history);
    expect(reopened.trainingChecks?.at(-1)?.version).toBe(THREE_DAY_CHECK_VERSION);
    expect(reopened.mode).toEqual(saved.mode);
    expect(replay(input, reopened.trainingChecks).calendar.weeks[10].workouts[2].minutes).toBe(75);
    const recovered = applyThreeDayCalendarCheck(reopened, { kind: "report", report: report(12, "comfortable", { recovered: true }) }, dateAt(12));
    const retained = replay(input, decodeSavedThreeDayCalendar(recovered).trainingChecks);
    expect(compareThreeDayRemainingCalendar(input, retained, dateAt(12))).toMatchObject({
      status: "ready", confirmed: { date: dateAt(11), minutes: 75 }, baseWeek: { week: 12 },
    });
    expect(() => replay(input, [...reopened.trainingChecks!, { ...recovered.trainingChecks!.at(-1)!, version: oldRepeat.version }])).toThrow();
  });

  it.each([false, true])("offers only the prior step or proven repeat after six comfortable outcomes, then changes exactly one date (prior hard = %s)", hard => {
    const repeated = save(buildRepeat(hard), report(5));
    expect(needsThreeDayRecoveryCheck(replay(input, repeated), 6)).toBe(true);
    expect(preview(input, repeated, lighter, dateAt(6))).toMatchObject({ completed: 3, proposal: null,
      resumption: { week: 7, date: dateAt(7), beforeMinutes: 115, repeatMinutes: 60, stepMinutes: 75, repeatDate: dateAt(5), stepDate: dateAt(3) } });
    const reported = save(repeated, lighter);
    const before = replay(input, reported).calendar;
    expect(before.weeks[6].workouts[2].minutes).toBe(115);
    for (const minutes of [60, 75]) {
      const accepted = apply(input, reported, resume(minutes), dateAt(6));
      const after = replay(input, accepted).calendar;
      expect(after.weeks.flatMap(w => w.workouts)).toEqual(before.weeks.flatMap(w => w.workouts).map(run =>
        run.date === dateAt(7) ? { ...run, minutes } : run));
      expect(after.weeks[6].totalMinutes).toBe(before.weeks[6].totalMinutes - 115 + minutes);
      expect(() => apply(input, accepted, resume(minutes), dateAt(6))).toThrow();
      const resumed = save(accepted, report(7));
      for (const n of [7, 8]) expect(preview(input, resumed, report(n), dateAt(n))).toMatchObject({
        completed: 3, proposal: null, resumption: null, reason: expect.stringMatching(/not reassessed/),
      });
    }
    for (const forged of [resume(115), resume(90), { ...resume(75), targetDate: dateAt(9) }, actionFor(6, 75, 7)]) {
      expect(() => apply(input, reported, forged, dateAt(6))).toThrow();
    }
  });

  it("withholds both choices for missing or adverse evidence, a declined recovery check, corrections, or a stale proposal", () => {
    const approved = buildRepeat(false);
    for (const unfavorable of ["difficult", "partial", "unknown", "missed", "travel_miss"] as const) {
      const reports = save(approved, report(5, unfavorable));
      expect(preview(input, reports, lighter, dateAt(6)).resumption).toBeNull();
    }
    const repeated = save(approved, report(5));
    for (const unfavorable of ["difficult", "partial", "unknown", "missed", "travel_miss"] as const) {
      const p = preview(input, repeated, { ...lighter, results: report(6, unfavorable).results }, dateAt(6));
      expect(p.resumption).toBeNull();
      expect(p.reason).not.toMatch(/earlier outing felt unusually difficult/);
    }
    for (const row of [report(6), { ...lighter, recovered: false }, { ...lighter, safety: "concern" as const }]) {
      expect(preview(input, repeated, row, dateAt(6)).resumption).toBeNull();
    }
    const reported = save(repeated, lighter);
    expect(() => apply(input, reported, resume(75), dateAt(7))).toThrow();
    expect(preview(input, reported, lighter, dateAt(7)).reason).toMatch(/no longer in the future/);
    const corrected = save(reported, report(3), dateAt(6));
    expect(() => apply(input, corrected, resume(75), dateAt(6))).toThrow();
    const concernDate = weeks[6].workouts[0].date;
    const concern = report(7, "unknown", { safety: "concern",
      results: weeks[6].workouts.map(run => ({ date: run.date, outcome: "unknown" })) });
    const withConcern = save(reported, concern, concernDate);
    expect(preview(input, withConcern, lighter, concernDate)).toMatchObject({ resumption: null, reason: expect.stringMatching(/safety concern/) });
    expect(() => apply(input, withConcern, resume(75), concernDate)).toThrow();
  });

  it("changes the runner's chosen Thursday longer outing even when a different workout closes the calendar week", () => {
    const thursday: ThreeDayCalendarInput = { ...input, longDay: "thursday", growingDay: "sunday" };
    const calendar = evaluateThreeDayCalendar(thursday);
    expect(calendar.status).toBe("fits");
    const longDate = (n: number) => calendar.weeks[n - 1].workouts.find(run => run.role === "long")!.date;
    const longReport = (n: number, travelMiss = false): ThreeDayTrainingReport => ({ week: n, safety: "clear",
      results: calendar.weeks[n - 1].workouts.map(run => ({ date: run.date, outcome: run.role === "long" && travelMiss ? "travel_miss" : "comfortable" })) });
    let history: readonly ThreeDayTrainingReview[] = [];
    const submit = (action: ThreeDayTrainingAction, n: number) => {
      history = apply(thursday, history, action, calendar.weeks[n - 1].workouts[2].date);
    };
    for (const n of [1, 3]) submit({ kind: "report", report: longReport(n, n === 3) }, n);
    submit({ kind: "repeat", week: 3, targetDate: longDate(5), minutes: 60 }, 3);
    submit({ kind: "report", report: longReport(5) }, 5);
    submit({ kind: "report", report: { ...longReport(6), recovered: true } }, 6);
    submit({ kind: "resume", week: 6, targetDate: longDate(7), minutes: 75 }, 6);
    expect(replay(thursday, history).calendar.weeks[6].workouts[1]).toMatchObject({ day: "thursday", role: "long", minutes: 75 });
    submit({ kind: "report", report: longReport(7) }, 7);
    submit({ kind: "report", report: { ...longReport(8), recovered: true } }, 8);
    submit({ kind: "remaining", week: 8, targetDate: longDate(9), minutes: 95 }, 8);
    expect(replay(thursday, history).calendar.weeks[8].workouts[1]).toMatchObject({ day: "thursday", role: "long", minutes: 95 });
  });

  it("does not invent a larger step if the latest missed target was already an amended 60 minutes", () => {
    const firstRepeat = buildRepeat(false);
    const missedAgain = save(firstRepeat, report(5, "travel_miss"));
    const secondRepeat = apply(input, missedAgain, actionFor(5, 60, 7), dateAt(5));
    const comfortable = save(secondRepeat, report(7));
    const nextLighter = report(8, "comfortable", { recovered: true });
    expect(preview(input, comfortable, nextLighter, dateAt(8)).resumption).toBeNull();
    expect(() => apply(input, save(comfortable, nextLighter), { kind: "resume", week: 8, targetDate: dateAt(9), minutes: 95 }, dateAt(8))).toThrow();
  });

  it("uses only reported longer-week evidence, keeps the familiar date untouched and never changes the taper or race", () => {
    const noLong = save([], report(2));
    expect(preview(input, noLong, travel, dateAt(3))).toMatchObject({ proposal: null, reason: expect.stringMatching(/No earlier/) });
    const partial = save([], report(1, "partial"));
    expect(preview(input, partial, travel, dateAt(3)).proposal).toBeNull();
    for (const n of [17, 18, 19]) expect(preview(input, ready, report(n, "travel_miss"), dateAt(n)).proposal).toBeNull();
    const history = save(ready, travel);
    for (const wrong of [actionFor(3, 60, 4), actionFor(3, 180, 5), actionFor(3, 60, 7), actionFor(3, 60, 20)]) {
      expect(() => apply(input, history, wrong, dateAt(3))).toThrow();
    }
    expect(() => apply(input, ready, actionFor(3, 60, 5), dateAt(3))).toThrow(/Save/);
    expect(() => apply(input, history, actionFor(3, 60, 5), dateAt(5))).toThrow();
    expect(preview(input, history, report(20), dateAt(20)).canSave).toBe(false);
  });

  it("recalculates the published peak and busiest week when the final building outing is shortened", () => {
    const history = save(save([], report(13)), report(15, "travel_miss"));
    const approved = apply(input, history, actionFor(15, 175, 17), dateAt(15));
    const { calendar } = replay(input, approved);
    expect(calendar.peakLongRun).toMatchObject({ week: 15, minutes: 195 });
    expect(calendar.busiestWeek).toMatchObject({ week: 15, totalMinutes: 280 });
    expect(calendar.weeks[16].totalMinutes).toBe(260);
    expect(calendar.weeks.slice(17)).toEqual(weeks.slice(17));
    expect(preview(input, approved, report(17), dateAt(17))).toMatchObject({
      completed: 3, proposal: null, reason: expect.stringMatching(/taper and race date stay/),
    });
  });

  it("keeps missing distinct from missed, allows corrections and does not silently revise an already accepted calendar", () => {
    const missing = report(3, "unknown");
    const p = preview(input, ready, missing, dateAt(3));
    expect(p).toMatchObject({ completed: 2, unknown: 1, proposal: null });
    const recorded = save(ready, missing);
    expect(preview(input, recorded, missing, dateAt(3)).canSave).toBe(false);
    const corrected = save(recorded, travel);
    const accepted = apply(input, corrected, actionFor(3, 60, 5), dateAt(3));
    const updated = save(accepted, report(3, "difficult"));
    const state = replay(input, updated);
    expect(state.reports.map(r => r.week)).toEqual([1, 2, 3]);
    expect(state.reports[2]).toEqual(report(3, "difficult"));
    expect(state.reviews).toHaveLength(6);
    expect(state.calendar.weeks[4].workouts[2].minutes).toBe(60);
  });

  it("saves a concern immediately without reporting future workouts and prevents changes against newer conflicting feedback", () => {
    const week = weeks[3];
    const partial = report(4, "unknown", { safety: "concern", results: week.workouts.map(run => ({ date: run.date, outcome: "unknown" })) });
    const prior = save(ready, travel);
    const history = save(prior, partial, week.workouts[0].date);
    expect(preview(input, history, travel, dateAt(4)).proposal).toBeNull();
    expect(preview(input, prior, { ...partial, results: report(4).results }, week.workouts[0].date).canSave).toBe(false);
    expect(preview(input, prior, partial, week.workouts[0].date)).toMatchObject({ unknown: 3, proposal: null, reason: expect.stringMatching(/Pause/) });
    expect(preview(input, prior, report(4), addDays(dateAt(4), -1)).canSave).toBe(false);
    for (const outcome of ["difficult", "partial", "unknown"] as const) {
      const newer = save(prior, report(4, outcome));
      expect(preview(input, newer, travel, dateAt(4)).proposal).toBeNull();
    }
  });

  it("blocks a previously eligible repeat if the runner reports pain midweek before that very outing", () => {
    const scheduled = weeks[4];
    const tuesday = scheduled.workouts[0].date;
    const concern = report(5, "unknown", { safety: "concern", results: scheduled.workouts.map(run => ({
      date: run.date, outcome: run.date === tuesday ? "difficult" : "unknown",
    })) });
    const travelHistory = save(ready, travel);
    const difficult = save(ready, report(3, "difficult"));
    const recovered = report(4, "comfortable", { recovered: true });
    for (const [history, reason] of [[travelHistory, travel], [save(difficult, recovered), recovered]] as const) {
      expect(preview(input, history, reason, tuesday).proposal?.minutes).toBe(60);
      const recent = save(history, concern, tuesday);
      expect(preview(input, recent, reason, tuesday)).toMatchObject({ proposal: null, reason: expect.stringMatching(/safety concern/) });
      expect(() => apply(input, recent, actionFor(reason.week, 60, 5), tuesday)).toThrow();
    }
  });

  it("rejects forged dates, invalid versions, altered targets, non-fitting calendars and chronological reversals during replay", () => {
    const duplicate = report(3, "travel_miss", { results: Array(3).fill(travel.results[0]) });
    expect(() => save(ready, duplicate)).toThrow(/one outcome/);
    expect(() => save(ready, travel, dateAt(1))).toThrow();
    expect(isThreeDayTrainingAction({ kind: "repeat", week: 3, minutes: 60, targetDate: dateAt(5), workouts: [] })).toBe(false);
    expect(() => replay({ ...input, raceDate: null }, ready)).toThrow();
    expect(() => replay(input, [null])).toThrow();
    expect(() => replay(input, [{ ...ready[0], version: "future" }])).toThrow();
    const bad: ThreeDayTrainingAction = { ...actionFor(3, 60, 5), minutes: 999 };
    expect(() => replay(input, [...save(ready, travel), { version: THREE_DAY_CHECK_VERSION, reviewDate: dateAt(3), action: bad }])).toThrow();
  });
});

describe("planning travel on a personal three-day calendar", () => {
  const thursday = weeks[2].workouts[1].date;
  const friday = addDays(thursday, 1);
  const move = { kind: "date", version: 1, change: { kind: "move", date: thursday, to: friday, confirmed: true } } as const;
  const skip = { kind: "date", version: 1, change: { kind: "skip", date: weeks[2].workouts[0].date } } as const;
  const when = dateAt(2);

  it("moves only one ordinary slot, keeps the existing swap and rejects the old report dates", () => {
    const moved = apply(input, ready, move, when);
    const state = replay(input, JSON.parse(JSON.stringify(moved)));
    const week = state.calendar.weeks[2];
    expect(week.workouts[1]).toEqual({ ...weeks[2].workouts[1], date: friday, originalDate: thursday, day: "friday" });
    expect(week.totalMinutes).toBe(weeks[2].totalMinutes);
    expect(week.workouts[2]).toEqual(weeks[2].workouts[2]);
    expect(state.calendar.weeks.slice(3)).toEqual(weeks.slice(3));
    expect(() => save(moved, report(3))).toThrow();
    const result = { ...report(3), results: week.workouts.map(run => ({ date: run.date, outcome: "comfortable" as const })) };
    expect(preview(input, moved, result, dateAt(3))).toMatchObject({ completed: 3, proposal: null });
    expect(() => apply(input, moved, move, when)).toThrow();
    expect(() => apply(input, moved, { ...skip, change: { kind: "skip", date: friday } }, when)).toThrow();
  });

  it("guards spacing, limits, the race, past dates and confirmation", () => {
    expect(isThreeDayTrainingAction({ ...move, change: { ...move.change, confirmed: false } })).toBe(false);
    expect(() => apply(input, ready, move, thursday)).toThrow();
    for (const date of [dateAt(3), weeks[19].workouts[0].date, dateAt(20)]) {
      expect(() => apply(input, ready, { ...skip, change: { kind: "skip", date } }, when)).toThrow();
    }
    for (const to of [addDays(thursday, -1), addDays(thursday, 2), addDays(thursday, 7)]) {
      expect(() => apply(input, ready, { ...move, change: { ...move.change, to } }, when)).toThrow();
    }
    expect(() => apply({ ...input, dayLimitsMinutes: { friday: 29 } }, ready, move, when)).toThrow();
    const late = weeks[17].workouts[1].date;
    expect(() => apply(input, ready, { ...move, change: { ...move.change, date: late, to: addDays(late, 1) } }, when)).toThrow();
  });

  it("credits only required work and preserves the lighter week before a recovery decision", () => {
    const skipped = apply(input, ready, skip, when);
    const third = (outcome: "comfortable" | "difficult"): ThreeDayTrainingReport => ({
      ...report(3), results: report(3).results.map((row, i) => ({ ...row, outcome: i ? outcome : "planned_skip" })),
    });
    expect(() => save(ready, third("comfortable"))).toThrow();
    expect(() => save(skipped, report(3))).toThrow();
    expect(preview(input, skipped, third("comfortable"), dateAt(3))).toMatchObject({ completed: 2, unknown: 0, proposal: null });
    const hard = save(skipped, third("difficult"));
    expect(replay(input, hard).calendar.weeks[2].totalMinutes).toBe(105);
    expect(replay(input, hard).calendar.weeks[3]).toEqual(weeks[3]);
    expect(needsThreeDayRecoveryCheck(replay(input, hard), 4)).toBe(true);
    expect(() => apply(input, hard, actionFor(3, 60, 5), dateAt(3))).toThrow();
    for (const answer of [report(4), report(4, "comfortable", { recovered: false }),
      report(4, "comfortable", { recovered: true, safety: "concern" }), report(4, "unknown", { recovered: true })]) {
      expect(preview(input, hard, answer, dateAt(4)).proposal).toBeNull();
    }
    const recovered = report(4, "comfortable", { recovered: true });
    const offer = preview(input, hard, recovered, dateAt(4));
    expect(offer.proposal).toMatchObject({ minutes: 60, beforeMinutes: 95, date: dateAt(5) });
    expect(offer.reason).toContain(thursday);
    const approved = apply(input, save(hard, recovered), actionFor(4, 60, 5), dateAt(4));
    expect(replay(input, approved).calendar.weeks[4].workouts[2]).toMatchObject({ minutes: 60, measured: true });
    const after = save(approved, report(5));
    expect(preview(input, after, report(6, "comfortable", { recovered: true }), dateAt(6)).resumption?.stepMinutes).toBe(75);
  });
});

describe("race week and the accepted rhythm", () => {
  it.each([{ kind: "continuous" }, { kind: "run_walk", runSeconds: 90, walkSeconds: 60 }] as const)(
    "preserves the chosen mode across a full calendar and closes on the actual race", mode => {
      let plan = decodeSavedThreeDayCalendar({ revision: 1, version: THREE_DAY_CALENDAR_VERSION, mode,
        acceptedOn: "2026-12-27", longerDate: "2026-12-20", lighterDate: "2026-12-27", source: "returnWeek",
        sourceRevision: 30, input });
      if (mode.kind === "continuous") {
        expect(() => applyThreeDayCalendarCheck(plan, { kind: "report", report: report(1, "changed_rhythm") }, dateAt(1))).toThrow();
      }
      for (let n = 1; n < 20; n++) {
        plan = applyThreeDayCalendarCheck(plan, { kind: "report", report: report(n) }, dateAt(n));
      }
      expect(nextThreeDayReview(input, replay(input, plan.trainingChecks), dateAt(19))?.week).toBe(20);
      const finish = report(20, "comfortable", { results: weeks[19].workouts.map(run => ({
        date: run.date, outcome: run.role === "race" ? "finished" : "comfortable",
      })) });
      const before = replay(input, plan.trainingChecks);
      expect(preview(input, plan.trainingChecks!, finish, dateAt(20)).completed).toBe(3);
      const saved = applyThreeDayCalendarCheck(plan, { kind: "report", report: finish }, dateAt(20));
      expect(decodeSavedThreeDayCalendar(saved).mode).toEqual(mode);
      const closed = replay(input, saved.trainingChecks);
      expect(nextThreeDayReview(input, closed, dateAt(20))).toBeUndefined();
      expect(closed.calendar).toEqual(before.calendar);
      expect(() => save(closed.reviews, report(19, "partial"), dateAt(20))).toThrow(/closed/);
    });

  it("keeps changed intervals out of longer-day progression", () => {
    const first = save([], report(1, "changed_rhythm"));
    const lighter = save(first, report(2));
    const result = preview(input, lighter, travel, dateAt(3));
    expect(result.proposal).toBeNull();
    expect(preview(input, [], report(1, "finished"), dateAt(1)).canSave).toBe(false);
  });
});
