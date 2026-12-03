import { describe, expect, it } from "vitest";
import { summarizeFiveDayOpeningCredit, type FiveDayOpeningReports } from "./fiveDayOpeningCredit";

const days = ["tuesday", "wednesday", "thursday", "saturday", "sunday"] as const;
const done = (actualMiles: number) => ({ outcome: "completed", actualMiles }) as const;
const fullWeek = {
  tuesday: done(6), wednesday: done(4), thursday: done(6), saturday: done(5), sunday: done(9),
} satisfies FiveDayOpeningReports;

describe("five-day opening completion and actual miles", () => {
  it("starts with no credit or mileage until outings are reported", () => {
    expect(summarizeFiveDayOpeningCredit(days, {})).toEqual({
      requiredCompleted: 0, requiredTotal: 5, actualMiles: 0, optionalMiles: 0,
    });
  });

  it.each<{ reports: FiveDayOpeningReports; miles: number }>([
    { reports: {}, miles: 0 },
    { reports: { monday: { outcome: "skipped" }, friday: { outcome: "skipped" } }, miles: 0 },
    { reports: { monday: done(2) }, miles: 2 },
    { reports: { monday: done(2), friday: done(2) }, miles: 4 },
  ])("gives five for five with $miles optional miles", ({ reports, miles }) => {
    expect(summarizeFiveDayOpeningCredit(days, { ...fullWeek, ...reports })).toEqual({
      requiredCompleted: 5, requiredTotal: 5, actualMiles: 30 + miles, optionalMiles: miles,
    });
  });

  it("does not let two optional runs make up for a missed required four-mile run", () => {
    expect(summarizeFiveDayOpeningCredit(days, {
      ...fullWeek, wednesday: { outcome: "skipped" }, monday: done(2), friday: done(2),
    })).toEqual({ requiredCompleted: 4, requiredTotal: 5, actualMiles: 30, optionalMiles: 4 });
  });

  it("counts the actual miles of partial runs without inferring completion", () => {
    expect(summarizeFiveDayOpeningCredit(days, {
      tuesday: { outcome: "partial", actualMiles: 2.5 },
      monday: { outcome: "partial", actualMiles: 0.75 },
    })).toEqual({ requiredCompleted: 0, requiredTotal: 5, actualMiles: 3.25, optionalMiles: 0.75 });
  });

  it("recalculates from the latest report without accumulating a repeated edit", () => {
    const reports: FiveDayOpeningReports = { ...fullWeek, monday: done(2) };
    const corrected = { ...reports, monday: done(1.5) };
    for (const snapshot of [corrected, { ...corrected, monday: done(1.5) }]) {
      expect(summarizeFiveDayOpeningCredit(days, snapshot)).toEqual({
        requiredCompleted: 5, requiredTotal: 5, actualMiles: 31.5, optionalMiles: 1.5,
      });
    }
    expect(summarizeFiveDayOpeningCredit(days, reports).actualMiles).toBe(32);
  });

  it.each([NaN, Infinity, 0, -1])("does not count a run with invalid actual mileage (%s)", (miles) => {
    expect(summarizeFiveDayOpeningCredit(days, { tuesday: done(miles), friday: done(miles) })).toEqual({
      requiredCompleted: 0, requiredTotal: 5, actualMiles: 0, optionalMiles: 0,
    });
  });

  it("refuses a malformed five-day opening instead of overstating completion", () => {
    expect(() => summarizeFiveDayOpeningCredit(["tuesday", "tuesday", "thursday", "saturday", "sunday"], {}))
      .toThrow("five distinct required days");
  });
});
