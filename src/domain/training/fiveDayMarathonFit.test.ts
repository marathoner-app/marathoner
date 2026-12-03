import { describe, expect, it } from "vitest";
import { buildFiveDayMarathonCalendar } from "./fiveDayMarathonCalendar";
import { evaluateFiveDayMarathonFit, fiveDayMarathonEvidence, type FiveDayMarathonEvidence } from "./fiveDayMarathonFit";

const built = buildFiveDayMarathonCalendar();
if (!built) throw new Error("Missing five-day sample calendar");
const calendar = built;
const four = fiveDayMarathonEvidence("four-day");
const seven = fiveDayMarathonEvidence("seven-day");
const check = (evidence: Partial<FiveDayMarathonEvidence> = {}) =>
  evaluateFiveDayMarathonFit(calendar, { ...four, ...evidence });

describe("evidence for the five-day calendar", () => {
  it("checks current capacity against the opening, separately from the peak demands", () => {
    expect(check()).toEqual({ fits: true, findings: [] });
    expect(calendar.peakLongRun.miles).toBeGreaterThan(four.repeatableLongRunMiles!);
    expect(calendar.longestWeekday.miles).toBeGreaterThan(four.repeatableEasyMiles!);
    expect(check({ repeatableWeeklyMiles: 24 }).findings).toEqual([
      expect.objectContaining({ code: "weekly-distance", plannedMiles: 30, kind: "conflict" }),
    ]);
    expect(check({ repeatableEasyMiles: 5 }).findings.map(f => [f.code, f.day, f.plannedMiles]))
      .toEqual([["ordinary-run", "thursday", 6], ["ordinary-run", "saturday", 6]]);
  });

  it("distinguishes the seven-day runner’s repeatable long run from their weekly capacity", () => {
    const { fits, findings } = evaluateFiveDayMarathonFit(calendar, seven);
    expect(fits).toBe(false);
    expect(findings).toEqual([expect.objectContaining({
      code: "long-run", kind: "conflict", day: "sunday", plannedMiles: 12, message: expect.stringContaining("9 repeatable miles"),
    })]);
    expect(evaluateFiveDayMarathonFit(calendar, { ...seven, repeatableWeeklyMiles: 24 }).findings.map(f => f.code))
      .toEqual(["weekly-distance", "long-run"]);
    expect(evaluateFiveDayMarathonFit(calendar, { ...seven, repeatableLongRunMiles: 12 }).fits).toBe(true);
  });

  it("keeps missing evidence distinct from confirmed insufficient capacity", () => {
    const missing = check({ repeatableLongRunMiles: null, repeatableWeeklyMiles: null, repeatableEasyMiles: null,
      regularWeeklyLongRun: null, spacingConfirmed: null, longRunDay: null, earliestStartDate: null,
      raceDayAvailable: null, availableTrainingDays: null });
    expect(missing.fits).toBe(false);
    expect(missing.findings.every(f => f.kind === "unknown")).toBe(true);
    expect(missing.findings.map(f => f.code).sort()).toEqual([
      "availability", "calendar-start", "long-run", "long-run-day", "ordinary-run", "race-day",
      "spacing", "weekly-distance", "weekly-rhythm",
    ]);
    const known = check({ repeatableWeeklyMiles: 0, regularWeeklyLongRun: false, spacingConfirmed: false, longRunDay: "saturday" });
    expect(known.findings.map(f => f.code).sort()).toEqual(["long-run-day", "spacing", "weekly-distance", "weekly-rhythm"]);
    expect(known.findings.every(f => f.kind === "conflict")).toBe(true);
  });

  it("can start on the first required outing but never removes a workout to shorten the calendar", () => {
    expect(check({ earliestStartDate: calendar.startDate }).fits).toBe(true);
    expect(check({ earliestStartDate: "2027-01-05" }).fits).toBe(true);
    expect(check({ earliestStartDate: "2027-01-06" }).findings).toEqual([
      expect.objectContaining({ code: "calendar-start", kind: "conflict", message: expect.stringContaining("first required outing is on 2027-01-05") }),
    ]);
    expect(check({ earliestStartDate: "2027-02-31" }).findings[0].kind).toBe("unknown");
  });

  it("names every dated Thursday exceeding 60 minutes, while week one at exactly the limit fits", () => {
    const { fits, findings } = check({ dayLimitsMinutes: { thursday: 60 } });
    expect(fits).toBe(false);
    expect(findings.map(f => [f.weekNumber, f.date, f.plannedMiles, f.estimatedMinutes])).toEqual([
      [7,"2027-02-18",7,70], [9,"2027-03-04",7,70], [10,"2027-03-11",7,70], [11,"2027-03-18",7,70],
      [13,"2027-04-01",7,70], [14,"2027-04-08",7,70], [15,"2027-04-15",8,80], [17,"2027-04-29",7,70],
    ]);
    expect(findings.every(f => f.code === "time-limit" && f.kind === "conflict" && f.limitMinutes === 60)).toBe(true);
    expect(check({ dayLimitsMinutes: { thursday: 80 } }).fits).toBe(true);
  });

  it("requires pace only to check a distance against a time limit", () => {
    expect(check({ elapsedMinutesPerMile: null }).fits).toBe(true);
    const unknown = check({ elapsedMinutesPerMile: null, dayLimitsMinutes: { thursday: 60 } });
    expect(unknown.findings).toEqual([expect.objectContaining({ code: "time-limit", day: "thursday", kind: "unknown" })]);
    expect(check({ elapsedMinutesPerMile: null, dayLimitsMinutes: { thursday: 0 } }).findings.every(f => f.kind === "conflict")).toBe(true);
  });

  it("reports unavailable training weekdays and individual dates without rescheduling anything", () => {
    const findings = check({
      availableTrainingDays: ["tuesday", "wednesday", "thursday", "sunday"],
      unavailableDates: ["2027-04-15","2027-01-04"],
    }).findings;
    expect(findings.filter(f => f.code === "availability" && f.day === "saturday")).toHaveLength(20);
    expect(findings.filter(f => f.day === "thursday")).toEqual([
      expect.objectContaining({ weekNumber: 15, date: "2027-04-15" }),
    ]);
    expect(findings.some(f => f.date === "2027-01-04")).toBe(false);
    expect(check().fits).toBe(true);
  });

  it("never applies a training time limit or pace estimate to race day and checks its availability separately", () => {
    const sundayLimit = { sunday: 200 };
    expect(check({ dayLimitsMinutes: sundayLimit }).fits).toBe(true);
    for (const evidence of [{ raceDayAvailable: false }, { unavailableDates: [calendar.raceDate] }]) {
      expect(check({ ...evidence, dayLimitsMinutes: sundayLimit }).findings).toEqual([
        expect.objectContaining({ weekNumber: 20, date: calendar.raceDate, code: "race-day", kind: "conflict" }),
      ]);
    }
    expect(check({ raceDayAvailable: null }).fits).toBe(false);
  });
});
