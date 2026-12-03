import { describe, expect, it } from "vitest";
import { buildFiveDayOpening } from "./fiveDayOpening";

describe("five-day opening rehearsal", () => {
  it("splits an ordinary six, protecting the runner's 30-mile week and usual Sunday", () => {
    const { usualTotalMiles, longRunDay, options } = buildFiveDayOpening("four-day");
    expect(usualTotalMiles).toBe(30);
    expect(longRunDay).toBe("sunday");
    expect(options).toHaveLength(1);
    const [opening] = options;
    expect(opening).toMatchObject({ id: "split", totalMiles: 30, conflicts: [] });
    expect(opening.days.filter((row) => row.deltaMiles !== 0)).toMatchObject([
      { day: "tuesday", usualMiles: 6, miles: 4, deltaMiles: -2, kind: "easy" },
      { day: "wednesday", usualMiles: 0, miles: 2, deltaMiles: 2, kind: "easy" },
    ]);
    expect(opening.days.find((row) => row.day === longRunDay)).toMatchObject({
      kind: "long", usualMiles: 12, miles: 12, effort: "easy",
    });
  });

  it("leaves the five retained runs alone by default and itemizes every change for 30 miles", () => {
    const { usualTotalMiles, options } = buildFiveDayOpening("seven-day");
    expect(usualTotalMiles).toBe(30);
    expect(options.map(({ id, totalMiles, conflicts }) => [id, totalMiles, conflicts])).toEqual([
      ["retain", 24, []], ["redistribute", 30, []],
    ]);
    const [retained, redistributed] = options;
    expect(retained.days.filter((row) => row.miles > 0).map((row) => row.deltaMiles)).toEqual([0, 0, 0, 0, 0]);
    expect(retained.days.map((row) => row.usualMiles)).toEqual([3, 4, 3, 4, 3, 4, 9]);
    expect(redistributed.days.map((row) => row.miles)).toEqual([0, 6, 4, 6, 0, 5, 9]);
    expect(redistributed.days.map((row) => row.deltaMiles)).toEqual([-3, 2, 1, 2, -3, 1, 0]);
    expect(retained.days[6]).toEqual(redistributed.days[6]);
  });

  it.each(["four-day", "seven-day"] as const)("keeps all five required days easy in %s", (scenario) => {
    for (const { days } of buildFiveDayOpening(scenario).options) {
      expect(days.filter(({ effort }) => effort === "easy")).toHaveLength(5);
      expect(days.filter(({ kind, effort, miles }) => kind === "off" && effort === null && miles === 0)).toHaveLength(2);
    }
  });

  it("distinguishes four miles at the Thursday limit from six that exceed it", () => {
    const [retained, redistributed] = buildFiveDayOpening("seven-day", {
      dayLimitsMinutes: { thursday: 40 },
    }).options;
    expect(retained.conflicts).toEqual([]);
    expect(redistributed.conflicts).toEqual([
      "Thursday needs about 60 minutes at your recent elapsed pace. Your limit is 40 minutes.",
    ]);
    expect(buildFiveDayOpening("seven-day", { dayLimitsMinutes: { thursday: 60 } })
      .options[1].conflicts).toEqual([]);
  });

  it("requires a comparable elapsed pace before claiming an outing fits a firm time limit", () => {
    for (const elapsedMinutesPerMile of [null, 0, Infinity, NaN]) {
      const { options } = buildFiveDayOpening("seven-day", {
        elapsedMinutesPerMile, dayLimitsMinutes: { thursday: 45 },
      });
      for (const option of options) {
        expect(option.conflicts).toEqual(["A recent elapsed pace is needed to check Thursday's 45-minute limit."]);
        expect(option.days.find((row) => row.day === "thursday")?.estimatedMinutes).toBeNull();
      }
    }
    expect(buildFiveDayOpening("four-day", { elapsedMinutesPerMile: null }).options[0].conflicts).toEqual([]);
  });

  it("preserves the source schedule when a day is unavailable and ignores limits on days off", () => {
    const [split] = buildFiveDayOpening("four-day", {
      unavailableDays: ["wednesday", "friday"], dayLimitsMinutes: { friday: 0 },
    }).options;
    expect(split.conflicts).toEqual(["Wednesday is unavailable for the planned 2 miles."]);
    expect(split.days.map((row) => row.usualMiles)).toEqual([0, 6, 0, 6, 0, 6, 12]);
    expect(buildFiveDayOpening("four-day").options[0].conflicts).toEqual([]);
  });

  it("checks how much the runner can repeat without treating their highest recent week as a requirement", () => {
    const limits = { repeatableEasyMiles: 4, repeatableWeeklyMiles: 28, repeatableLongRunMiles: 9 };
    const [retained, redistributed] = buildFiveDayOpening("seven-day", limits).options;
    expect(retained.conflicts).toEqual([]);
    expect(redistributed.conflicts).toHaveLength(4);
    expect(redistributed.conflicts[0]).toContain("30-mile week");
    expect(redistributed.conflicts.slice(1).join(" ")).toMatch(/Tuesday.*Thursday.*Saturday/);
    expect(buildFiveDayOpening("four-day", { repeatableLongRunMiles: 10 }).options[0].conflicts)
      .toEqual(["Sunday calls for 12 miles. Your repeatable long run is 10 miles."]);
  });

  it("leaves both options for comparison when consecutive days still need confirmation", () => {
    const { options } = buildFiveDayOpening("seven-day", { spacingConfirmed: false });
    expect(options).toHaveLength(2);
    for (const { conflicts } of options) {
      expect(conflicts).toEqual(["Confirm that these consecutive running days leave enough recovery for you."]);
    }
  });
});
