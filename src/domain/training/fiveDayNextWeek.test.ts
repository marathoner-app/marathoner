import { describe, expect, it } from "vitest";
import { createDateOnly, createIanaTimeZone, createUtcDateTime } from "./dates";
import { nextFiveDayAccountWeek } from "./fiveDayAccountWeek";
import {
  elapsedFiveDayFollowup, evaluateFiveDayNextWeek as evaluate, initialFiveDayNextWeekAnswers, isFiveDayNextWeekAnswers,
  isFiveDayNextWeekPreview, type FiveDayNextWeekAnswers,
} from "./fiveDayNextWeek";
import { applyFiveDayWeekEvidence, decodeFiveDayWeekEvidence, summarizeFiveDayWeekEvidence, type FiveDayWeekReports } from "./fiveDayWeekEvidence";
import { createCompletedRunId, createUserId } from "./identifiers";
import { addDays } from "./rehearsalWeekCalendar";
import type { CompletedRun } from "./types";
import { createDurationSeconds, milesToMeters } from "./units";

const today = createDateOnly("2027-01-18");
const monday = createDateOnly("2027-01-11");
const wednesday = addDays(monday, 2);
const source = nextFiveDayAccountWeek(nextFiveDayAccountWeek(null, { kind: "start" }, today), {
  kind: "acceptWednesday", reviewedWeekStart: monday, feel: "manageable", wouldRepeat: true,
  wednesdayAvailable: true, wednesdayLimitMinutes: 40,
}, today);
const answers: FiveDayNextWeekAnswers = {
  ...initialFiveDayNextWeekAnswers, weekFeel: "comfortable", wouldRepeat: true, growDay: "thursday", spacingWorks: true,
};

function run(offset: number, miles: number): CompletedRun {
  const date = addDays(monday, offset);
  const startedAt = createUtcDateTime(date + "T12:00:00Z");
  return { userId: createUserId("runner"), id: createCompletedRunId(date), startedAt, createdAt: startedAt, updatedAt: startedAt,
    timeZone: createIanaTimeZone("UTC"), duration: createDurationSeconds(miles * 600), distance: milesToMeters(miles) };
}

function week({ skipWednesday = false, confirmWednesday = true, hardWednesday = false, recovered = false,
  importedHard = false, ratedAll = false, easyMiles = 4 } = {}, additionalRuns: CompletedRun[] = []) {
  const runs = [run(0, 2), run(1, easyMiles), run(3, easyMiles), run(5, 4), run(6, 9)];
  if (skipWednesday) runs.push(run(4, 2));
  else runs.push({ ...run(2, easyMiles), perceivedEffort: importedHard ? "harder_than_expected" : undefined });
  runs.push(...additionalRuns);
  let reports: FiveDayWeekReports = {};
  for (const offset of [1, 2, 3, 5, 6]) {
    const date = addDays(monday, offset);
    if (skipWednesday && offset === 2) {
      reports = applyFiveDayWeekEvidence(source, runs, reports, { kind: "skip", weekStart: monday, date });
    } else if (offset !== 2 || confirmWednesday) {
      reports = applyFiveDayWeekEvidence(source, runs, reports, { kind: "confirm", weekStart: monday, date, runId: date });
      if (ratedAll || (offset === 2 && hardWednesday)) {
        reports = applyFiveDayWeekEvidence(source, runs, reports, { kind: "feedback", weekStart: monday, date, runId: date,
          effort: offset === 2 && hardWednesday ? "unusually_hard" : "manageable", recovery: recovered ? "recovered" : null });
      }
    }
  }
  return summarizeFiveDayWeekEvidence(source, runs, reports);
}

describe("choosing the week after the accepted 25-mile week", () => {
  it.each(["tuesday", "wednesday", "thursday"] as const)("compares repeating with one easy extra mile on %s", growDay => {
    const { repeat, increase, reasons } = evaluate(week(), { ...answers, growDay, timeLimitMinutes: 50 });
    expect(reasons).toEqual([]);
    expect(repeat).toMatchObject({ totalMiles: 25, previousTotalMiles: 25, startDate: today });
    expect(increase).toMatchObject({ sourceWeekStart: monday, startDate: today, totalMiles: 26, goalWeeklyMiles: 30 });
    expect(increase?.days.filter(day => day.previousMiles !== day.miles)).toEqual([
      { day: growDay, date: addDays(today, ["monday", "tuesday", "wednesday", "thursday"].indexOf(growDay)), previousMiles: 4, miles: 5, estimatedMinutes: 50 },
    ]);
    expect(increase?.days[6]).toMatchObject({ day: "sunday", date: "2027-01-24", miles: 9, estimatedMinutes: 90 });
    expect(repeat?.days.every(row => row.miles === row.previousMiles)).toBe(true);
  });

  it.each([0, 2])("holds both choices for explicit unusual pain on a recorded outing at offset %i", offset => {
    // A second entry can be unmatched on a prescribed day. Its pain report still matters.
    const extra = { ...run(offset, 2), id: createCompletedRunId("second-run"), unusualPain: true };
    const evidence = decodeFiveDayWeekEvidence(week({}, [extra]));
    const result = evaluate(evidence, answers);
    expect(result).toMatchObject({ repeat: null, increase: null, reasons: [expect.stringMatching(/follow up on the pain/)] });
    expect(evidence.requiredCompleted).toBe(5);
  });

  it("preserves an explicit no-pain answer and accepts older snapshots without an answer", () => {
    const prior = week();
    const run = prior.optionalRuns[0];
    expect(decodeFiveDayWeekEvidence(prior).optionalRuns[0]).not.toHaveProperty("unusualPain");
    const withAnswer = { ...prior, optionalRuns: [{ ...run, unusualPain: false }] };
    expect(decodeFiveDayWeekEvidence(withAnswer).optionalRuns[0].unusualPain).toBe(false);
    expect(evaluate(prior, answers).increase).not.toBeNull();
    expect(evaluate(withAnswer, answers).increase).not.toBeNull();
    expect(() => decodeFiveDayWeekEvidence({ ...prior, optionalRuns: [{ ...run, unusualPain: "true" }] })).toThrow();
  });

  it("retains five completion credits but pauses both previews when the five matched runs were each one mile", () => {
    const corrected = [1, 2, 3, 5, 6].map(offset => ({
      ...run(offset, 1), updatedAt: createUtcDateTime("2027-01-18T12:00:00Z"),
    }));
    const evidence = week({}, corrected);
    expect(evidence.requiredCompleted).toBe(5);
    const decision = evaluate(evidence, answers);
    expect(decision).toMatchObject({ repeat: null, increase: null });
    expect(decision.reasons).toHaveLength(5);
    expect(decision.reasons.join(" ")).toMatch(/Sunday run covered 1 of 9 planned miles/);
  });

  it("keeps extra same-day and optional miles out of the prescribed run's distance", () => {
    const credited = { ...run(2, 1), updatedAt: createUtcDateTime("2027-01-18T12:00:00Z") };
    const extra = { ...run(2, 3), id: createCompletedRunId("evening-three") };
    const evidence = week({}, [credited, extra]);
    expect(evidence.days[1].recordedMiles).toBeCloseTo(4);
    expect(evidence.actualMiles).toBeCloseTo(27);
    expect(evidence.requiredCompleted).toBe(5);
    expect(evaluate(evidence, answers)).toMatchObject({
      repeat: null, increase: null, reasons: [expect.stringMatching(/Wednesday run covered 1 of 4 planned miles/)],
    });
  });

  it.each([[3.994, false], [3.996, true], [4.01, true]] as const)(
    "compares a %s-mile GPS Wednesday using the weekly review's hundredth-mile display", (miles, fits) => {
      const credited = { ...run(2, 4), distance: milesToMeters(miles), updatedAt: createUtcDateTime("2027-01-18T12:00:00Z") };
      const decision = evaluate(week({}, [credited]), answers);
      expect(Boolean(decision.repeat)).toBe(fits);
      expect(Boolean(decision.increase)).toBe(fits);
      if (!fits) expect(decision.reasons.join(" ")).toMatch(/3.99 of 4 planned miles/);
    },
  );

  it("lets the weekly answer stand in for five routine outing reports, or uses existing individual reports", () => {
    expect(evaluate(week(), answers).increase).not.toBeNull();
    expect(evaluate(week({ ratedAll: true, recovered: true }), { ...answers, weekFeel: null }).increase).not.toBeNull();
    expect(evaluate(week(), { ...answers, weekFeel: null }).reasons.join(" ")).toMatch(/overall/);
    expect(evaluate(week(), { ...answers, wouldRepeat: false }).repeat).toBeNull();
    expect(evaluate(week(), initialFiveDayNextWeekAnswers).repeat).toBeNull();
  });

  it("leaves an eligible runner free to repeat without choosing a day to grow", () => {
    expect(evaluate(week(), { ...answers, growDay: null, spacingWorks: null })).toMatchObject({
      repeat: { totalMiles: 25 }, increase: null,
    });
  });

  it("uses a dated one-off travel explanation and keeps optional miles separate from completion credit", () => {
    const skipped = week({ skipWednesday: true });
    expect(evaluate(skipped, answers)).toMatchObject({ repeat: null, increase: null });
    const result = evaluate(skipped, { ...answers, skips: { [wednesday]: { reason: "travel", affectsNextWeek: false } } });
    expect(result).toMatchObject({ repeat: { totalMiles: 25 }, increase: null });
    expect(result.reasons.join(" ")).toMatch(/4 of five.*25 recorded miles include 4 optional miles/);
    expect(evaluate(skipped, { ...answers, skips: { [wednesday]: { reason: "schedule", affectsNextWeek: true } } }).repeat).toBeNull();
    expect(evaluate(week(), { ...answers, skips: { [wednesday]: { reason: "travel", affectsNextWeek: false } } }).increase).toBeNull();
  });

  it("asks for a fresh schedule review after several misses, even with a comfortable aggregate answer", () => {
    const reports = Object.fromEntries([1, 2, 3, 5, 6].map(offset => [addDays(monday, offset),
      { weekStart: monday, resolution: { kind: "skipped" as const }, effort: null, recovery: null }]));
    const evidence = summarizeFiveDayWeekEvidence(source, [run(0, 2)], reports);
    const skips = Object.fromEntries(evidence.days.map(day => [day.date, { reason: "travel" as const, affectsNextWeek: false }]));
    const decision = evaluate(evidence, { ...answers, skips });
    expect(decision).toMatchObject({ repeat: null, increase: null });
    expect(decision.reasons.join(" ")).toMatch(/missed several.*how many days and miles/);
  });

  it("gives individual effort and recovery exceptions priority over a comfortable weekly answer", () => {
    expect(evaluate(week({ confirmWednesday: false }), answers).reasons.join(" ")).toMatch(/Review Wednesday/);
    expect(evaluate(week({ hardWednesday: true }), answers)).toMatchObject({ repeat: null, increase: null });
    expect(evaluate(week({ hardWednesday: true, recovered: true }), answers)).toMatchObject({
      repeat: { totalMiles: 25 }, increase: null,
    });
    expect(evaluate(week({ importedHard: true }), answers).reasons.join(" ")).toMatch(/Wednesday.*harder than expected/);
    expect(evaluate(week({ importedHard: true, ratedAll: true, recovered: true }), answers).increase).not.toBeNull();
  });

  it("checks the time needed by both options and the recovery spacing before offering an increase", () => {
    expect(evaluate(week(), { ...answers, timeLimitMinutes: 45 })).toMatchObject({ repeat: { totalMiles: 25 }, increase: null });
    expect(evaluate(week(), { ...answers, timeLimitMinutes: 39 }).repeat).toBeNull();
    expect(evaluate(week(), { ...answers, spacingWorks: false })).toMatchObject({ repeat: { totalMiles: 25 }, increase: null });
    expect(evaluate(week(), { ...answers, spacingWorks: null }).increase).toBeNull();
  });

  it("uses the pace reviewed with a live weekday limit while keeping historical practice decisions intact", () => {
    const evidence = { ...week(), elapsedMinutesPerMile: null };
    const limited = { ...answers, timeLimitMinutes: 55 };
    expect(evaluate(evidence, limited).repeat).toBeNull();
    const updated = { ...limited, elapsedMinutesForFourMiles: 44 };
    const decision = evaluate(evidence, updated);
    expect(decision.increase?.days.find(day => day.day === answers.growDay)).toMatchObject({ miles: 5, estimatedMinutes: 55 });
    expect(evaluate(evidence, { ...updated, timeLimitMinutes: 54 })).toMatchObject({ repeat: { totalMiles: 25 }, increase: null });
    expect(evaluate({ ...evidence, elapsedMinutesPerMile: 10 }, updated).increase?.elapsedMinutesPerMile).toBe(11);
    expect(evaluate(week(), updated)).toMatchObject({ repeat: null, increase: null });
    for (const elapsedMinutesForFourMiles of [0, -1, Infinity, NaN]) {
      expect(isFiveDayNextWeekAnswers({ ...updated, elapsedMinutesForFourMiles })).toBe(false);
    }
    expect(isFiveDayNextWeekAnswers({ ...updated, timeLimitMinutes: null })).toBe(false);
  });

  it("keeps the actual approved split until the runner chooses a different day and stops at 30", () => {
    const evidence = { ...week({ easyMiles: 6 }), elapsedMinutesPerMile: 11 };
    const days = evidence.days.map(row => row.day === "tuesday" ? { ...row, plannedMiles: 5 } : row);
    const current = decodeFiveDayWeekEvidence({ ...evidence, plannedWeekMiles: 26, days });
    const { repeat, increase } = evaluate(current, answers);
    expect(repeat?.days.map(row => row.miles)).toEqual([0, 5, 4, 4, 0, 4, 9]);
    expect(increase?.days.map(row => row.miles)).toEqual([0, 5, 4, 5, 0, 4, 9]);
    expect(isFiveDayNextWeekPreview(increase)).toBe(true);
    expect(isFiveDayNextWeekPreview(repeat)).toBe(true);
    expect(() => decodeFiveDayWeekEvidence({ ...current, plannedWeekMiles: 27 })).toThrow();
    const full = decodeFiveDayWeekEvidence({ ...current, plannedWeekMiles: 30, days: days.map((row, i) =>
      ({ ...row, plannedMiles: [6, 5, 6, 4, 9][i] })) });
    expect(evaluate(full, answers).repeat?.totalMiles).toBe(30);
    expect(evaluate(full, answers).increase).toBeNull();
    expect(evaluate({ ...full, plannedWeekMiles: 29, days: full.days.map((row, i) =>
      ({ ...row, plannedMiles: [6, 6, 4, 4, 9][i] })) }, { ...answers, growDay: "tuesday" }).increase).toBeNull();
  });

  it("rejects plans with another date, another long run, or an unapproved second change", () => {
    const { increase, repeat } = evaluate(week(), answers);
    expect(isFiveDayNextWeekPreview(increase)).toBe(true);
    expect(isFiveDayNextWeekPreview(repeat)).toBe(true);
    expect(isFiveDayNextWeekPreview({ ...increase, sourceWeekStart: "2027-01-12" })).toBe(false);
    expect(isFiveDayNextWeekPreview({ ...increase, startDate: "2027-01-25" })).toBe(false);
    expect(isFiveDayNextWeekPreview({ ...increase, totalMiles: 25 })).toBe(false);
    for (const day of ["tuesday", "sunday"]) {
      const rows = increase!.days.map(row => row.day === day ? { ...row, miles: row.miles + 1 } : row);
      expect(isFiveDayNextWeekPreview({ ...increase, days: rows })).toBe(false);
    }
    expect(isFiveDayNextWeekPreview({ ...increase, days: increase!.days.slice(0, 5) })).toBe(false);
  });

  it("rejects malformed answers and skip feedback flowing to a different date", () => {
    expect(isFiveDayNextWeekAnswers(answers)).toBe(true);
    for (const changed of [{ growDay: "sunday" }, { timeLimitMinutes: -1 }, { timeLimitMinutes: Infinity },
      { skips: { other: { reason: "travel", affectsNextWeek: false } } },
      { skips: { [wednesday]: { reason: "travel" } } }, { extra: true }]) {
      expect(isFiveDayNextWeekAnswers({ ...answers, ...changed })).toBe(false);
    }
  });
});

it("keeps the live follow-up open through its last outing and flags a wholly elapsed week", () => {
  expect(elapsedFiveDayFollowup(monday, addDays(monday, 13))).toBeNull();
  expect(elapsedFiveDayFollowup(monday, addDays(monday, 14))).toContain("follow-up week ended on 2027-01-24");
});
