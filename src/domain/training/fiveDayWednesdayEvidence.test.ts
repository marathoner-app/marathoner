import { describe, expect, it } from "vitest";
import { createDateOnly, createIanaTimeZone, createUtcDateTime } from "./dates";
import { nextFiveDayAccountWeek } from "./fiveDayAccountWeek";
import { applyFiveDayWednesdayEvidence as apply, decodeFiveDayWednesdayEvidence as decode,
  decodeFiveDayWednesdayReport, isFiveDayWednesdayMutation, summarizeFiveDayWednesdayEvidence as summarize,
  type FiveDayWednesdayReport } from "./fiveDayWednesdayEvidence";
import { createCompletedRunId, createPlannedWorkoutId, createTrainingPlanId, createUserId } from "./identifiers";
import type { CompletedRun } from "./types";
import { createDurationSeconds, milesToMeters } from "./units";

const today = createDateOnly("2027-01-18");
const weekStart = createDateOnly("2027-01-11");
const opened = nextFiveDayAccountWeek(null, { kind: "start" }, today);
const accepted = nextFiveDayAccountWeek(opened, { kind: "acceptWednesday", reviewedWeekStart: weekStart,
  feel: "manageable", wouldRepeat: true, wednesdayAvailable: true, wednesdayLimitMinutes: null }, today);
const recordedAt = createUtcDateTime("2027-01-20T12:00:00Z");
function activity(id: string, start: string, miles: number, changes: Partial<CompletedRun> = {}): CompletedRun {
  return { userId: createUserId("runner"), id: createCompletedRunId(id),
    startedAt: createUtcDateTime(start), timeZone: createIanaTimeZone("America/Los_Angeles"),
    distance: milesToMeters(miles), duration: createDurationSeconds(2400),
    createdAt: recordedAt, updatedAt: recordedAt, ...changes };
}
const wednesday = activity("garmin", "2027-01-14T03:00:00Z", 4,
  { importProvider: "garmin_connect", perceivedEffort: "harder_than_expected" });
const wednesday2 = activity("second", "2027-01-13T23:30:00Z", 2);
const monday = activity("optional", "2027-01-11T23:30:00Z", 2);
const sunday = activity("sunday", "2027-01-18T02:00:00Z", 9);
const confirm = { kind: "confirm", weekStart, runId: wednesday.id } as const;
const feedback = { kind: "feedback", weekStart, runId: wednesday.id, effort: "unusually_hard", recovery: null } as const;
const clear = { kind: "clear", weekStart } as const;
const skip = { kind: "skip", weekStart } as const;

describe("Wednesday evidence for the approved practice week", () => {
  it("only checks an accepted week and never carries the synthetic opening log into its actual totals", () => {
    expect(() => summarize(opened, [], null)).toThrow(/Approve/);
    expect(summarize(accepted, [], null)).toMatchObject({ status: "unreported", weekStart, wednesdayDate: "2027-01-13",
      plannedWeekMiles: 25, plannedWednesdayMiles: 4, plannedSundayMiles: 9, actualMiles: 0, optionalMiles: 0,
      candidates: [], creditedRunId: null, needsReview: false, effort: null, recovery: null });
  });

  it("uses the run's own calendar and counts off-day and required-day distance in the actual total", () => {
    const thursday = activity("thursday", "2027-01-13T16:00:00Z", 3, { timeZone: createIanaTimeZone("Asia/Tokyo") });
    const outside = activity("next-monday", "2027-01-18T15:00:00Z", 17);
    const previous = activity("previous-sunday", "2027-01-11T07:50:00Z", 4);
    const runs = [wednesday, monday, sunday, outside, thursday, previous];
    const evidence = summarize(accepted, runs, null);
    expect(evidence.candidates).toEqual([expect.objectContaining({ runId: "garmin", date: "2027-01-13",
      source: "garmin_connect", durationSeconds: 2400, eligible: true, recordedEffort: "harder_than_expected" })]);
    expect(evidence.optionalRuns.map(run => run.runId)).toEqual(["optional"]);
    expect(evidence.actualMiles).toBeCloseTo(18);
    expect(evidence.optionalMiles).toBeCloseTo(2);
    expect(evidence.status).toBe("unreported");
    for (const run of [monday, sunday, outside, thursday, previous])
      expect(() => apply(accepted, runs, null, { ...confirm, runId: run.id })).toThrow(/Wednesday/);
  });

  it("keeps distinct same-day activities unresolved, even the one matching the four-mile target exactly", () => {
    const runs = [wednesday, wednesday2, wednesday, wednesday2];
    const evidence = summarize(accepted, runs, null);
    expect(evidence.candidates.map(run => run.runId)).toEqual(["second", "garmin"]);
    expect(evidence.creditedRunId).toBeNull();
    expect(evidence.actualMiles).toBeCloseTo(6);
    const report = apply(accepted, runs, null, confirm);
    expect(apply(accepted, runs, report, confirm)).toEqual(report);
    const withLate = [...runs, activity("late", "2027-01-14T03:00:00Z", 4)];
    expect(summarize(accepted, withLate, report)).toMatchObject({ status: "completed", creditedRunId: "garmin" });
    expect(summarize(accepted, withLate, report).actualMiles).toBeCloseTo(10);
  });

  it("preserves a skip across late imports and lets the runner correct it without altering activities or targets", () => {
    const before = JSON.stringify([accepted, wednesday]);
    const skipped = apply(accepted, [], null, skip);
    expect(summarize(accepted, [wednesday], skipped)).toMatchObject({ status: "skipped", creditedRunId: null });
    const report = apply(accepted, [wednesday], skipped, confirm);
    expect(summarize(accepted, [wednesday], report)).toMatchObject({ status: "completed", creditedRunId: wednesday.id,
      effort: null, recovery: null });
    const cleared = apply(accepted, [wednesday], report, clear);
    expect(summarize(accepted, [wednesday], cleared)).toMatchObject({ status: "unreported", creditedRunId: null });
    expect(JSON.stringify([accepted, wednesday])).toBe(before);
  });

  it("never transfers effort and recovery between runs, and does not infer either report from Track effort", () => {
    const runs = [wednesday, wednesday2];
    const report = apply(accepted, runs, null, confirm);
    expect(summarize(accepted, runs, report)).toMatchObject({ effort: null, recovery: null, status: "completed" });
    const hard = apply(accepted, runs, report, feedback);
    expect(summarize(accepted, runs, hard)).toMatchObject({ effort: "unusually_hard", recovery: null,
      status: "completed_unusually_hard", plannedWeekMiles: 25, plannedSundayMiles: 9, creditedRunId: wednesday.id });
    const recovered = apply(accepted, runs, hard, { ...feedback, recovery: "recovered" });
    expect(decodeFiveDayWednesdayReport(JSON.parse(JSON.stringify(recovered)))).toEqual(recovered);
    expect(() => apply(accepted, runs, recovered, { ...feedback, runId: wednesday2.id })).toThrow(/Confirm/);
    const switched = apply(accepted, runs, recovered, { ...confirm, runId: wednesday2.id });
    expect(summarize(accepted, runs, switched)).toMatchObject({ effort: null, recovery: null, status: "completed" });
    expect(apply(accepted, runs, switched, { ...feedback, runId: wednesday2.id, effort: null,
      recovery: "still_recovering" })).toMatchObject({ effort: null, recovery: "still_recovering" });
  });

  it("requires fresh review if the confirmed run is deleted, changes local date, or becomes linked elsewhere", () => {
    const report = apply(accepted, [wednesday], apply(accepted, [wednesday], null, confirm), feedback);
    const linked = { ...wednesday, plannedWorkoutPlanId: createTrainingPlanId("other"),
      plannedWorkoutId: createPlannedWorkoutId("2027-01-13"), updatedAt: createUtcDateTime("2027-01-21T12:00:00Z") };
    for (const runs of [[], [wednesday2], [{ ...wednesday, startedAt: createUtcDateTime("2027-01-14T15:00:00Z") }],
      [linked], [linked, wednesday], [wednesday, linked]]) {
      expect(summarize(accepted, runs, report)).toMatchObject({ status: "unreported", needsReview: true,
        effort: null, recovery: null, creditedRunId: null });
      expect(() => apply(accepted, runs, report, confirm)).toThrow(/Choose/);
      expect(() => apply(accepted, runs, report, feedback)).toThrow(/Confirm/);
    }
    expect(summarize(accepted, [linked], null).candidates[0].eligible).toBe(false);
    expect(summarize(accepted, [{ ...wednesday, plannedWorkoutId: linked.plannedWorkoutId }], null).candidates[0].eligible).toBe(false);
  });

  it("rejects attempts to bind another week's decision or author mileage, status or recorded activities", () => {
    const wrongWeek = createDateOnly("2027-01-18");
    expect(() => apply(accepted, [], null, { ...skip, weekStart: wrongWeek })).toThrow(/different week/);
    const wrongReport: FiveDayWednesdayReport = { weekStart: wrongWeek, resolution: { kind: "skipped" }, effort: null, recovery: null };
    expect(() => summarize(accepted, [], wrongReport)).toThrow(/different week/);
    for (const mutation of [skip, clear, confirm, feedback]) expect(isFiveDayWednesdayMutation(mutation)).toBe(true);
    for (const bad of [{ ...confirm, runId: "a/b" }, { ...skip, runId: wednesday.id }, { ...confirm, miles: 4 },
      { ...feedback, status: "completed" }, { ...feedback, recovery: "yes" }, { ...confirm, weekStart: "2027-02-31" }])
      expect(isFiveDayWednesdayMutation(bad)).toBe(false);
    for (const saved of [{ ...wrongReport, recovery: "recovered" }, { ...wrongReport, runs: [wednesday] }, {}, undefined])
      expect(() => decodeFiveDayWednesdayReport(saved)).toThrow();
  });

  it("round-trips the projected evidence, and rejects an impossible status or missing confirmation", () => {
    const report = apply(accepted, [wednesday], null, confirm);
    const evidence = summarize(accepted, [wednesday, monday], report);
    expect(decode(JSON.parse(JSON.stringify(evidence)))).toEqual(evidence);
    for (const bad of [{...evidence, candidates: []}, {...evidence, optionalMiles: -1},
      {...evidence, creditedRunId: null}, {...evidence, status: "completed_unusually_hard"},
      {...evidence, candidates: [{ ...evidence.candidates[0], eligible: false }]},
      {...evidence, candidates: [{ ...evidence.candidates[0], date: "2027-01-12" }]}]) expect(() => decode(bad)).toThrow();
  });
});
