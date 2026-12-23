import { describe, expect, it } from "vitest";
import { createDateOnly, createIanaTimeZone, createUtcDateTime, type DateOnly } from "./dates";
import { decodeFiveDayWednesdayEvidence, summarizeFiveDayWednesdayEvidence } from "./fiveDayWednesdayEvidence";
import { developmentWeekPlanIds, developmentWeekWorkoutId } from "./developmentWeekIds";
import { matchesSavedOuting } from "../../services/fiveDayEvidenceClient";
import { evaluateFiveDayNextWeek, initialFiveDayNextWeekAnswers } from "./fiveDayNextWeek";
import { fiveDayCalendarTargets, isOptionalDays } from "./fiveDayOptional";
import { nextFiveDayAccountWeek, restoreFiveDayAccountWeek } from "./fiveDayAccountWeek";
import {
  applyFiveDayWeekEvidence as apply, decodeFiveDayWeekEvidence, decodeFiveDayWeekReports,
  isFiveDayWeekMutation, summarizeFiveDayWeekEvidence as summarize, type FiveDayWeekReports,
} from "./fiveDayWeekEvidence";
import { createCompletedRunId, createTrainingPlanId, createUserId } from "./identifiers";
import { addDays } from "./rehearsalWeekCalendar";
import type { CompletedRun } from "./types";
import { createDurationSeconds, milesToMeters } from "./units";

const today = createDateOnly("2027-01-18");
const weekStart = createDateOnly("2027-01-11");
const opening = nextFiveDayAccountWeek(null, { kind: "start" }, today);
const plan = nextFiveDayAccountWeek(opening, {
  kind: "acceptWednesday", reviewedWeekStart: weekStart, feel: "manageable",
  wouldRepeat: true, wednesdayAvailable: true, wednesdayLimitMinutes: null,
}, today);

function trackRun(date: DateOnly, miles: number, id: string = date): CompletedRun {
  const instant = createUtcDateTime(date + "T12:00:00Z");
  return {
    userId: createUserId("runner"), id: createCompletedRunId(id), startedAt: instant,
    timeZone: createIanaTimeZone("UTC"), distance: milesToMeters(miles), duration: createDurationSeconds(miles * 600),
    createdAt: instant, updatedAt: instant,
  };
}

const required = [1, 2, 3, 5, 6].map(offset => {
  const date = addDays(weekStart, offset);
  return { date, run: trackRun(date, offset === 6 ? 9 : 4) };
});
const training = nextFiveDayAccountWeek(null, { kind: "startTraining", reviewedWeekStart: weekStart,
  weeklyMiles: 25, elapsedMinutesPerMile: 10 }, weekStart);
const wednesday = required[1];
const thursday = required[2];
function confirmAll(records: readonly CompletedRun[]) {
  let reports: FiveDayWeekReports = {};
  for (const { date, run } of required) {
    if (records.some(activity => activity.id === run.id)) {
      reports = apply(plan, records, reports, { weekStart, date, kind: "confirm", runId: run.id });
    }
  }
  return reports;
}

describe("Training Check for the full approved five-day week", () => {
  it("credits the linked activity once and keeps a shortened outing separate from a missed or full one", () => {
    const runs = required.map(({ run, date }) => ({ ...run, plannedWorkoutPlanId: developmentWeekPlanIds.fiveDay,
      plannedWorkoutId: developmentWeekWorkoutId(date) }));
    const early: CompletedRun = { ...runs[4], distance: milesToMeters(6), workoutAssessment: "shortened",
      importProvider: "garmin_connect", updatedAt: createUtcDateTime("2027-01-17T14:00:00Z") };
    const feedback = apply(training, runs, {}, { weekStart, date: required[4].date, kind: "feedback",
      runId: early.id, effort: "manageable", recovery: "recovered" });
    const evidence = summarize(training, [...runs, early, runs[4]], feedback);
    expect(evidence.actualMiles).toBeCloseTo(22, 2);
    expect(evidence.requiredCompleted).toBe(4);
    expect(evidence.days[4]).toMatchObject({ creditedRunId: early.id, workoutAssessment: "shortened",
      effort: "manageable", recovery: "recovered" });
    const answers = { ...initialFiveDayNextWeekAnswers, weekFeel: "comfortable", wouldRepeat: true,
      growDay: "tuesday", spacingWorks: true } as const;
    const choice = evaluateFiveDayNextWeek(evidence, answers);
    expect(choice.repeat).not.toBeNull();
    expect(choice.increase).toBeNull();
    const corrected = summarize(training, [...runs, { ...early, workoutAssessment: "as_planned" }], feedback);
    expect(corrected.requiredCompleted).toBe(5);
    expect(corrected.actualMiles).toBe(evidence.actualMiles);
    expect(evaluateFiveDayNextWeek(corrected, answers).repeat).not.toBeNull();
    const pain = summarize(training, [...runs, { ...early, unusualPain: true }], feedback);
    expect(evaluateFiveDayNextWeek(pain, answers).repeat).toBeNull();
  });

  it.each([
    [0, false, 5, 30],
    [1, false, 5, 32],
    [2, false, 5, 34],
    [2, true, 4, 30],
  ] as const)("counts %i linked extras once with Wednesday missed = %s", (count, missWednesday, completed, miles) => {
    const saved = nextFiveDayAccountWeek(null, { kind: "startTraining", reviewedWeekStart: weekStart,
      weeklyMiles: 30, elapsedMinutesPerMile: 11, optionalDays: { monday: 22, friday: null } }, weekStart);
    const targets = fiveDayCalendarTargets(restoreFiveDayAccountWeek(saved));
    expect(targets.map(day => day.miles)).toEqual([2, 6, 4, 6, 2, 5, 9]);
    const logged = targets.filter(({ day }) => {
      if (day === "monday") return count >= 1;
      if (day === "friday") return count === 2;
      return !(missWednesday && day === "wednesday");
    }).map(({ date, miles }) => ({ ...trackRun(date, miles), plannedWorkoutPlanId: developmentWeekPlanIds.fiveDay,
      plannedWorkoutId: developmentWeekWorkoutId(date) }));
    const evidence = summarize(saved, [...logged, logged[0]], {});
    expect(evidence).toMatchObject({ plannedWeekMiles: 30, goalWeeklyMiles: 30, requiredCompleted: completed });
    expect(evidence.days).toHaveLength(5);
    expect(evidence.actualMiles).toBeCloseTo(miles);
    expect(evidence.optionalMiles).toBeCloseTo(count * 2);
    expect(evidence.optionalRuns).toHaveLength(count);
    if (missWednesday) return;
    const answers = { ...initialFiveDayNextWeekAnswers, weekFeel: "comfortable", wouldRepeat: true } as const;
    const { repeat, reasons } = evaluateFiveDayNextWeek(evidence, answers);
    expect(reasons).toEqual([]);
    expect(fiveDayCalendarTargets(repeat!)).toHaveLength(5);
    expect(evaluateFiveDayNextWeek(evidence, { ...answers, optionalDays: { friday: 21 } }).repeat).toBeNull();
    const next = evaluateFiveDayNextWeek(evidence, { ...answers, optionalDays: { friday: 22 } });
    expect(fiveDayCalendarTargets(next.repeat!).map(day => day.miles)).toEqual([6, 4, 6, 2, 5, 9]);
  });

  it("only accepts the two free dates and whole-minute limits", () => {
    for (const invalid of [{}, { tuesday: null }, { friday: -1 }, { monday: 1.5 }, { friday: 1441 }]) {
      expect(isOptionalDays(invalid)).toBe(false);
    }
  });

  it("shows five confirmed outings and 27 actual miles including two optional miles", () => {
    const runs = [trackRun(weekStart, 2), ...required.map(day => day.run)];
    const result = summarize(plan, runs, confirmAll(runs));
    expect(result.days.map(day => [day.day, day.date, day.plannedMiles])).toEqual([
      ["tuesday", "2027-01-12", 4], ["wednesday", "2027-01-13", 4], ["thursday", "2027-01-14", 4],
      ["saturday", "2027-01-16", 4], ["sunday", "2027-01-17", 9],
    ]);
    expect(result.days.every(day => day.status === "completed")).toBe(true);
    expect(result).toMatchObject({ plannedWeekMiles: 25, goalWeeklyMiles: 30, requiredCompleted: 5 });
    expect(result.actualMiles).toBeCloseTo(27);
    expect(result.optionalMiles).toBeCloseTo(2);
    expect(decodeFiveDayWeekEvidence(JSON.parse(JSON.stringify(result)))).toEqual(result);
  });

  it("credits a durable Track link once and keeps an explicitly selected outing or skip", () => {
    const linked = { ...wednesday.run, plannedWorkoutPlanId: developmentWeekPlanIds.fiveDay,
      plannedWorkoutId: developmentWeekWorkoutId(wednesday.date) };
    const extra = trackRun(wednesday.date, 1, "second");
    const runs = [extra, linked, linked];
    const summarizeWednesday = (reports: FiveDayWeekReports) => summarize(training, runs, reports).days[1];
    expect(summarizeWednesday({})).toMatchObject({ creditedRunId: linked.id, creditedFromTrack: true, status: "completed" });
    expect(summarize(training, runs, {}).requiredCompleted).toBe(1);
    expect(summarize(plan, runs, {}).requiredCompleted).toBe(0);
    expect(summarize(training, runs, {}).actualMiles).toBeCloseTo(5);
    expect(decodeFiveDayWednesdayEvidence(summarizeFiveDayWednesdayEvidence(training, runs, null)))
      .toMatchObject({ creditedRunId: linked.id, creditedFromTrack: true });

    const mutation = { weekStart, date: wednesday.date };
    const selected = apply(training, runs, {}, { ...mutation, kind: "confirm", runId: extra.id });
    expect(summarizeWednesday(selected).creditedRunId).toBe(extra.id);
    const skipped = apply(training, runs, selected, { ...mutation, kind: "skip" });
    expect(summarizeWednesday(skipped).status).toBe("skipped");
    const clear = { ...mutation, kind: "clear" } as const;
    const cleared = apply(training, runs, skipped, clear);
    expect(summarizeWednesday(cleared)).toMatchObject({ creditedRunId: linked.id, creditedFromTrack: true });
    expect(matchesSavedOuting(summarizeWednesday(cleared), clear)).toBe(true);

    const feedback = apply(training, runs, {}, { ...mutation, kind: "feedback", runId: linked.id,
      effort: "unusually_hard", recovery: null });
    expect(decodeFiveDayWeekReports(feedback, weekStart)).toEqual(feedback);
    expect(summarizeWednesday(feedback)).toMatchObject({ creditedRunId: linked.id, status: "completed_unusually_hard" });
    expect(summarize(training, [extra, wednesday.run], feedback).days[1])
      .toMatchObject({ creditedRunId: null, effort: null, needsReview: true });
  });

  it("keeps wrong-day, wrong-plan and ambiguous Track links out of automatic credit", () => {
    const linked = { ...wednesday.run, plannedWorkoutPlanId: developmentWeekPlanIds.fiveDay,
      plannedWorkoutId: developmentWeekWorkoutId(wednesday.date) };
    const conflict = { ...linked, id: createCompletedRunId("other-linked-run") };
    expect(summarize(training, [conflict, linked], {}).days[1]).toMatchObject({ creditedRunId: null });
    const others = [{ ...linked, plannedWorkoutPlanId: developmentWeekPlanIds.learnToRun },
      { ...linked, id: conflict.id, plannedWorkoutId: developmentWeekWorkoutId(thursday.date) }];
    expect(summarize(training, others, {}).days[1]).toMatchObject({ creditedRunId: null, candidates: [
      { eligible: false }, { eligible: false },
    ] });
  });

  it("decodes an accepted 24-mile start with a three-mile Wednesday and preserves the actual pace estimate", () => {
    const start = nextFiveDayAccountWeek(null, { kind: "startTraining", reviewedWeekStart: weekStart,
      weeklyMiles: 24, elapsedMinutesPerMile: null }, weekStart);
    const week = summarize(start, [], {});
    expect(decodeFiveDayWeekEvidence(week)).toMatchObject({ plannedWeekMiles: 24, elapsedMinutesPerMile: null });
    const middle = summarizeFiveDayWednesdayEvidence(start, [], null);
    expect(decodeFiveDayWednesdayEvidence(middle).plannedWednesdayMiles).toBe(3);
    expect(() => decodeFiveDayWeekEvidence({ ...week, plannedWeekMiles: 25 })).toThrow();
    expect(() => decodeFiveDayWednesdayEvidence({ ...middle, plannedWednesdayMiles: 4 })).toThrow();
    expect(() => decodeFiveDayWeekEvidence({ ...week, elapsedMinutesPerMile: -1 })).toThrow();
    expect(summarize(plan, [], {})).not.toHaveProperty("elapsedMinutesPerMile");
  });

  it("keeps optional-only totals identical across both views for runs on different days", () => {
    const runs = [trackRun(weekStart, 2), trackRun(addDays(weekStart, 4), 3)];
    const week = summarize(plan, runs, {});
    const legacy = summarizeFiveDayWednesdayEvidence(plan, runs, null);
    expect(week.optionalMiles).toBe(week.actualMiles);
    expect(decodeFiveDayWeekEvidence(week).requiredCompleted).toBe(0);
    expect(decodeFiveDayWednesdayEvidence(legacy).optionalMiles).toBe(week.optionalMiles);
  });

  it("keeps four of five credits when the skipped Wednesday is offset by four optional miles", () => {
    const runs = [trackRun(weekStart, 2), trackRun(addDays(weekStart, 4), 2),
      ...required.filter(day => day !== wednesday).map(day => day.run)];
    const before = confirmAll(runs);
    expect(summarize(plan, runs, before).days[1].status).toBe("unreported");
    const skipped = apply(plan, runs, before, { weekStart, date: wednesday.date, kind: "skip" });
    const result = summarize(plan, runs, skipped);
    expect(result.requiredCompleted).toBe(4);
    expect(result.actualMiles).toBeCloseTo(25);
    expect(result.optionalMiles).toBeCloseTo(4);
    expect(result.optionalRuns).toHaveLength(2);
    expect(result.days[1]).toMatchObject({ status: "skipped", recordedMiles: 0, creditedRunId: null });
  });

  it("carries forward Wednesday's saved feedback and keeps an extra Thursday activity separate from credit", () => {
    const runs = [wednesday.run, thursday.run, trackRun(thursday.date, 1, "extra"), thursday.run];
    const existing = { weekStart, resolution: { kind: "confirmed", runId: wednesday.run.id },
      effort: "unusually_hard", recovery: null } as const;
    const start = { [wednesday.date]: existing };
    const initial = summarize(plan, runs, start);
    expect(initial.days[1]).toMatchObject({ creditedRunId: wednesday.run.id, status: "completed_unusually_hard", recovery: null });
    expect(initial.days[2]).toMatchObject({ creditedRunId: null, status: "unreported" });
    expect(initial.days[2].recordedMiles).toBeCloseTo(5);
    expect(initial.actualMiles).toBeCloseTo(9);
    const chosen = apply(plan, runs, start, { weekStart, date: thursday.date, kind: "confirm", runId: thursday.run.id });
    expect(chosen[wednesday.date]).toEqual(existing);
    expect(summarize(plan, runs, chosen).requiredCompleted).toBe(2);
    expect(summarize(plan, [...runs, trackRun(thursday.date, 2, "late")], chosen).days[2].creditedRunId).toBe(thursday.run.id);
    const cleared = apply(plan, runs, chosen, { weekStart, date: thursday.date, kind: "clear" });
    expect(cleared).toEqual(start);
    expect(decodeFiveDayWeekReports(JSON.parse(JSON.stringify(chosen)), weekStart)).toEqual(chosen);
  });

  it("requires a fresh decision when a previously confirmed activity moves to another required date", () => {
    const runs = [wednesday.run];
    const previous = confirmAll(runs);
    const corrected = { ...wednesday.run, startedAt: thursday.run.startedAt, updatedAt: thursday.run.updatedAt };
    const updatedRuns = [corrected, wednesday.run];
    const result = summarize(plan, updatedRuns, previous);
    expect(result.requiredCompleted).toBe(0);
    expect(result.days[1]).toMatchObject({ needsReview: true, creditedRunId: null, recordedMiles: 0 });
    expect(result.days[2].candidates).toHaveLength(1);
    const newMatch = { weekStart, date: thursday.date, kind: "confirm", runId: wednesday.run.id } as const;
    expect(() => apply(plan, updatedRuns, previous, newMatch)).toThrow(/Clear/);
    const cleared = apply(plan, updatedRuns, previous, { weekStart, date: wednesday.date, kind: "clear" });
    expect(summarize(plan, updatedRuns, apply(plan, updatedRuns, cleared, newMatch)).requiredCompleted).toBe(1);
  });

  it("validates dated requests and rejects borrowed, wrong-day and fabricated evidence", () => {
    const match = { kind: "confirm", weekStart, date: thursday.date, runId: thursday.run.id } as const;
    expect(isFiveDayWeekMutation(match)).toBe(true);
    expect(isFiveDayWeekMutation({ ...match, status: "completed" })).toBe(false);
    expect(isFiveDayWeekMutation({ ...match, date: "not a date" })).toBe(false);
    const linked = { ...thursday.run, plannedWorkoutPlanId: createTrainingPlanId("another-plan") };
    expect(() => apply(plan, [linked], {}, match)).toThrow(/Choose/);
    expect(() => apply(plan, [thursday.run], {}, { ...match, date: weekStart })).toThrow(/required outing/);
    expect(() => apply(plan, [thursday.run], {}, { ...match, date: wednesday.date })).toThrow(/Wednesday/);
    const report = { weekStart, resolution: { kind: "confirmed", runId: thursday.run.id }, effort: null, recovery: null };
    expect(() => decodeFiveDayWeekReports({ [weekStart]: report }, weekStart)).toThrow();
    expect(() => decodeFiveDayWeekReports({ [wednesday.date]: report, [thursday.date]: report }, weekStart)).toThrow();
    const evidence = summarize(plan, [thursday.run], {});
    for (const bad of [{ ...evidence, requiredCompleted: 1 }, { ...evidence, actualMiles: 0 },
      { ...evidence, days: [...evidence.days].reverse() }, { ...evidence, days: evidence.days.slice(1) }]) {
      expect(() => decodeFiveDayWeekEvidence(bad)).toThrow();
    }
  });
});
