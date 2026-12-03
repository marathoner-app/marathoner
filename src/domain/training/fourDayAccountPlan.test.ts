import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  decodeSavedFourDayPlan,
  nextFourDayPlan,
  restoreFourDayCalendar,
  type FourDayMutation,
} from "./fourDayAccountPlan";
import { fourDayCalendars, trainingMiles } from "./fourDayCalendar";

const today = "2027-01-04";
const approval = {
  kind: "accept",
  opening: "30/12",
  split: "similar",
  priority: "weeklyMiles",
  raceDate: "2027-05-23",
  fit: {
    usualMiles: [6, 6, 6, 14],
    repeatableWeeklyMiles: 35,
    repeatableLongRunMiles: 14,
    repeatableEasyRunMiles: 7,
    weeklyRhythmConfirmed: true,
    spacingConfirmed: true,
    earliestStartDate: today,
    elapsedSecondsPerMile: 600,
    dayLimitsMinutes: [null, null, null, null],
  },
} as const satisfies FourDayMutation;
const change = {
  kind: "apply",
  weekNumber: 6,
  minuteLimits: [70, 60, 60, 140],
  comfortableEasyMiles: [7, null, null],
  feelsRecovered: true,
  secondsPerMile: 600,
  proposedMiles: [7, 6, 6, 14],
} as const satisfies FourDayMutation;

describe("versioned four-day account plans", () => {
  it("pins all eight v1 calendars so opening a previously accepted plan reproduces its dates and miles", () => {
    const calendarDigest = fourDayCalendars(approval.raceDate).map((c) => ({
      opening: c.opening,
      split: c.split,
      weeks: c.weeks.map((w) => [w.number, w.dates, w.miles, w.race]),
    }));
    expect(createHash("sha256").update(JSON.stringify(calendarDigest)).digest("hex")).toBe(
      "4663b26390d39034be32637c6633009c0cf0981ec0f095468a238933796fd732",
    );
  });

  it("restores a choice, a change and a subsequent change to the same week from wire data", () => {
    const initial = nextFourDayPlan(null, approval, today);
    expect(initial).not.toHaveProperty("fit");
    const first = nextFourDayPlan(
      decodeSavedFourDayPlan(JSON.parse(JSON.stringify(initial))),
      change,
      "2027-02-08",
    );
    const second = nextFourDayPlan(
      first,
      {
        ...change,
        minuteLimits: [60, 60, 60, 140],
        proposedMiles: [6, 6, 6, 14],
      },
      "2027-02-08",
    );
    const restored = decodeSavedFourDayPlan(JSON.parse(JSON.stringify(second)));
    const weeks = restoreFourDayCalendar(restored).weeks;
    expect(restored).toMatchObject({
      priority: "weeklyMiles",
      revision: 3,
      weekChanges: [{ weekNumber: 6, miles: [6, 6, 6, 14] }],
    });
    expect(weeks[5].dates).toEqual(["2027-02-09", "2027-02-11", "2027-02-13", "2027-02-14"]);
    expect(weeks[5].miles).toEqual([6, 6, 6, 14]);
    expect(trainingMiles(weeks[6])).toBe(34);
    expect(initial.weekChanges).toEqual([]);
    expect(first.weekChanges).toEqual([{ weekNumber: 6, miles: [7, 6, 6, 14] }]);
  });

  it("preserves the long-run preference when rescheduling and clears changes on explicit replacement", () => {
    const original = nextFourDayPlan(
      null,
      { ...approval, opening: "35/14", priority: "longRun" },
      today,
    );
    const loaded = decodeSavedFourDayPlan(JSON.parse(JSON.stringify(original)));
    const adjusted = nextFourDayPlan(
      loaded,
      {
        ...change,
        minuteLimits: [80, 75, 70, 150],
        comfortableEasyMiles: [8, null, null],
        proposedMiles: [8, 7, 7, 15],
      },
      "2027-02-08",
    );
    expect(restoreFourDayCalendar(adjusted).weeks[5].miles).toEqual([8, 7, 7, 15]);
    expect(nextFourDayPlan(adjusted, approval, today)).toMatchObject({
      priority: "weeklyMiles",
      revision: 3,
      weekChanges: [],
    });
  });

  it("omits raw intake and stores an absent pace as null when eligible without time limits", () => {
    const { elapsedSecondsPerMile: pace, ...fit } = approval.fit;
    expect(pace).toBe(600);
    const saved = nextFourDayPlan(null, { ...approval, fit }, today);
    expect(decodeSavedFourDayPlan(saved).elapsedSecondsPerMile).toBeNull();
    expect(saved).not.toHaveProperty("usualMiles");
    expect(() =>
      nextFourDayPlan(
        null,
        { ...approval, fit: { ...fit, dayLimitsMinutes: [null, 75, null, null] } },
        today,
      ),
    ).toThrow();
  });

  it("rechecks the horizon and the entire selected calendar at acceptance", () => {
    expect(() => nextFourDayPlan(null, approval, "2027-01-05")).toThrow();
    expect(() =>
      nextFourDayPlan(
        null,
        {
          ...approval,
          opening: "35/14",
          fit: { ...approval.fit, dayLimitsMinutes: [null, 75, null, null] },
        },
        today,
      ),
    ).toThrow();
    expect(() =>
      nextFourDayPlan(
        null,
        { ...approval, fit: { ...approval.fit, weeklyRhythmConfirmed: false } },
        today,
      ),
    ).toThrow();
    expect(() =>
      nextFourDayPlan(
        null,
        { ...approval, fit: { ...approval.fit, usualMiles: [6, 6, 6] } },
        today,
      ),
    ).toThrow();
    expect(() => nextFourDayPlan(null, { ...approval, approvalDate: today }, today)).toThrow();
  });

  it("uses the stored date, week and priority and compares all approved miles with a fresh preview", () => {
    const initial = nextFourDayPlan(null, approval, today);
    for (const altered of [
      { ...change, weekNumber: 20 },
      { ...change, proposedMiles: [6, 6, 6, 14] },
      { ...change, priority: "longRun" },
      { ...change, asOfDate: today },
      { ...change, feelsRecovered: false },
      { ...change, week: {} },
      { ...change, secondsPerMile: NaN },
      { ...change, comfortableEasyMiles: [8, 7, null, null] },
    ])
      expect(() => nextFourDayPlan(initial, altered, today)).toThrow();
    expect(() => nextFourDayPlan(initial, change, "2027-02-09")).toThrow();
    expect(() => nextFourDayPlan(null, change, today)).toThrow();
  });

  it("refuses an unrecognized or malformed saved record without inventing a priority", () => {
    const saved = { ...nextFourDayPlan(null, approval, today), revision: 4 };
    for (const altered of [
      { ...saved, schemaVersion: "newer" },
      { ...saved, catalogVersion: "newer" },
      { ...saved, priority: undefined },
      { ...saved, revision: 0 },
      { ...saved, raceDate: "2027-05-25" },
      { ...saved, dayLimitsMinutes: [null, null, null, Infinity] },
      { ...saved, elapsedSecondsPerMile: null, dayLimitsMinutes: [75, null, null, null] },
      { ...saved, revision: 1, weekChanges: [{ weekNumber: 6, miles: [6, 6, 6, 14] }] },
      { ...saved, weekChanges: [{ weekNumber: 6, miles: [8, 6, 6, 14] }] },
      { ...saved, weekChanges: [{ weekNumber: 6, miles: [7, 7, 6, 14] }] },
      { ...saved, weekChanges: [{ weekNumber: 6, miles: [6, 6, 6, 13] }] },
      { ...saved, weekChanges: Array(2).fill({ weekNumber: 6, miles: [6, 6, 6, 14] }) },
      { ...saved, weekChanges: [{ weekNumber: 20, miles: [4, 3, 2, 26.2] }] },
    ])
      expect(() => decodeSavedFourDayPlan(altered)).toThrow();
  });
});
