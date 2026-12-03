import { describe, expect, it } from "vitest";
import { fourDayCalendars } from "./fourDayCalendar";
import { evaluateFourDayPlans, type FourDayFitInput } from "./fourDayFit";

const calendars = fourDayCalendars("2027-05-23");
const runner: FourDayFitInput = {
  usualMiles: [6, 6, 6, 14],
  repeatableWeeklyMiles: 35,
  repeatableLongRunMiles: 14,
  repeatableEasyRunMiles: 7,
  weeklyRhythmConfirmed: true,
  spacingConfirmed: true,
  earliestStartDate: "2027-01-04",
  elapsedSecondsPerMile: 600,
  dayLimitsMinutes: [null, null, null, null],
};

function fit(overrides: Partial<FourDayFitInput> = {}) {
  return evaluateFourDayPlans(calendars, { ...runner, ...overrides });
}

describe("four-day plan fit", () => {
  it("keeps competing opening priorities available for an explicit choice", () => {
    const { recommended, alternatives } = fit();
    expect(recommended).toMatchObject([
      {
        calendar: { opening: "30/12", split: "similar" },
        priority: "weeklyMiles",
        comparison: { weeklyDelta: -2, dayDeltas: [0, 0, 0, -2] },
      },
      {
        calendar: { opening: "35/14", split: "similar" },
        priority: "longRun",
        comparison: { weeklyDelta: 3, dayDeltas: [1, 1, 1, 0] },
      },
    ]);
    expect(alternatives).toMatchObject([{ calendar: { opening: "30/10", split: "similar" } }]);
  });

  it("preserves the closest authored opening between examples", () => {
    const { recommended, alternatives, unavailable } = fit({
      usualMiles: [6, 7, 7, 13],
      repeatableWeeklyMiles: 33,
      repeatableLongRunMiles: 13,
    });
    expect(recommended).toMatchObject([
      {
        calendar: { opening: "30/12" },
        comparison: { weeklyDelta: -3, dayDeltas: [0, -1, -1, -1] },
      },
    ]);
    expect(recommended[0].priority).toBeUndefined();
    expect(alternatives).toMatchObject([{ calendar: { opening: "30/10" } }]);
    expect(
      unavailable.find(({ calendar }) => calendar.opening === "35/14")?.conflicts,
    ).toContainEqual(expect.objectContaining({ date: "2027-01-10", miles: 14 }));
  });

  it("shows the more familiar weekday split first when both schedules fit", () => {
    const { recommended, alternatives } = fit({
      usualMiles: [5, 8, 5, 12],
      repeatableEasyRunMiles: 8,
    });
    expect(recommended).toMatchObject([
      { calendar: { opening: "30/12", split: "longerThursday" } },
    ]);
    expect(alternatives).toContainEqual(
      expect.objectContaining({
        calendar: expect.objectContaining({ opening: "30/12", split: "similar" }),
      }),
    );
  });

  it("removes a closer long-run opening if subsequent training exceeds an actual daily limit", () => {
    const { recommended, unavailable } = fit({ dayLimitsMinutes: [null, 75, null, null] });
    expect(recommended).toMatchObject([{ calendar: { opening: "30/12", split: "similar" } }]);
    expect(recommended[0].priority).toBeUndefined();
    const conflicts = unavailable.find(
      ({ calendar }) => calendar.opening === "35/14" && calendar.split === "similar",
    )?.conflicts;
    expect(conflicts).toHaveLength(7);
    expect(conflicts?.[0]).toMatchObject({
      week: 6,
      date: "2027-02-11",
      miles: 8,
      estimatedMinutes: 80,
      limitMinutes: 75,
    });
  });

  it("accepts the exact time limit and excludes the race itself from training caps", () => {
    const { recommended, unavailable } = fit({ dayLimitsMinutes: [null, 80, null, 200] });
    expect(recommended).toHaveLength(2);
    expect(
      unavailable
        .flatMap((option) => option.conflicts)
        .some((conflict) => conflict.date === "2027-05-23"),
    ).toBe(false);
  });

  it("requires a measured or reported elapsed pace to clear firm limits", () => {
    expect(fit({ elapsedSecondsPerMile: undefined }).recommended).toHaveLength(2);
    const { recommended, unavailable } = fit({
      elapsedSecondsPerMile: undefined,
      dayLimitsMinutes: [null, null, null, 180],
    });
    expect(recommended).toEqual([]);
    expect(
      unavailable.every(({ conflicts }) =>
        conflicts.some(({ reason }) => reason.includes("elapsed pace")),
      ),
    ).toBe(true);
  });

  it("checks the full race horizon and asks for actual rhythm and spacing", () => {
    const result = fit({
      earliestStartDate: "2027-01-05",
      weeklyRhythmConfirmed: false,
      spacingConfirmed: false,
    });
    expect(result.recommended).toEqual([]);
    expect(result.unavailable[0].conflicts).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ date: "2027-01-04" }),
        expect.objectContaining({ reason: expect.stringContaining("weekly long run") }),
        expect.objectContaining({ reason: expect.stringContaining("day before your long run") }),
      ]),
    );
  });

  it("keeps an invalid input out of every ranking", () => {
    const result = fit({
      earliestStartDate: "2027-02-30",
      repeatableWeeklyMiles: NaN,
      elapsedSecondsPerMile: 0,
      dayLimitsMinutes: [null, -1, null, null],
    });
    expect(result.inputIssues).toHaveLength(4);
    expect(result.recommended).toEqual([]);
  });
});
