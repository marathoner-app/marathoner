import { describe, expect, it } from "vitest";
import { previewFourDayWeekChange, type FourDayChangeInput } from "./fourDayWeekChange";

const base: FourDayChangeInput = {
  week: {
    number: 6,
    dates: ["2027-02-09", "2027-02-11", "2027-02-13", "2027-02-14"],
    miles: [6, 7, 6, 14],
    race: false,
  },
  asOfDate: "2027-02-08",
  priority: "weeklyMiles",
  secondsPerMile: 600,
  minuteLimits: [70, 60, 60, 140],
  comfortableEasyMiles: [7, null, null],
  feelsRecovered: true,
};

describe("one-week four-day scheduling preview", () => {
  it("preserves the current week's total when Tuesday has both time and comfortable capacity", () => {
    expect(previewFourDayWeekChange(base)).toMatchObject({ status: "preview", miles: [7, 6, 6, 14] });
    expect(base.week.miles).toEqual([6, 7, 6, 14]);
  });

  it.each([
    { minuteLimits: [60, 60, 60, 140] as const },
    { comfortableEasyMiles: [null, null, null] as const },
  ])("offers the feasible 32-mile week when the additional Tuesday mile cannot fit", (change) => {
    expect(previewFourDayWeekChange({ ...base, ...change })).toMatchObject({
      status: "preview",
      miles: [6, 6, 6, 14],
    });
  });

  it("keeps the 35-mile opening's week-six long run at its prescribed 15 miles", () => {
    expect(
      previewFourDayWeekChange({
        ...base,
        week: { ...base.week, miles: [7, 8, 7, 15] },
        priority: "longRun",
        minuteLimits: [80, 75, 70, 150],
        comfortableEasyMiles: [8, null, null],
      }),
    ).toMatchObject({ status: "preview", miles: [8, 7, 7, 15] });
  });

  it("treats an exact time limit as a fit and checks a slower elapsed pace against that limit", () => {
    expect(previewFourDayWeekChange({ ...base, minuteLimits: [60, 70, 60, 140] }).status).toBe("unchanged");
    expect(previewFourDayWeekChange({ ...base, secondsPerMile: 750 }).status).toBe("hold");
  });

  it.each<Partial<FourDayChangeInput>>([
    { feelsRecovered: false },
    { secondsPerMile: null },
    { secondsPerMile: NaN },
    { asOfDate: "2027-02-09" },
    { asOfDate: "bad date" },
    { week: { ...base.week, race: true } },
    { minuteLimits: [70, 60, 60, 139] },
    { minuteLimits: [70, 0, 60, 140] },
    { minuteLimits: [70, -1, 60, 140] },
    { comfortableEasyMiles: [Infinity, null, null] },
  ])("holds instead of applying a change when evidence or schedule precludes it", (change) => {
    expect(previewFourDayWeekChange({ ...base, ...change }).status).toBe("hold");
  });
});
