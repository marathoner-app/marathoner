import { describe, expect, it } from "vitest";
import { fourDayCalendars, trainingMiles } from "./fourDayCalendar";

const calendars = fourDayCalendars("2027-05-23");

describe("four-day marathon calendars", () => {
  it.each(["", "2027-02-30", "2027-05-22", "2027-05-23T00:00:00Z"])(
    "returns no calendars for an invalid or non-Sunday race date %s",
    (date) => expect(fourDayCalendars(date)).toEqual([]),
  );

  it("dates all eight twenty-week calendars relative to race Sunday", () => {
    expect(calendars).toHaveLength(8);
    expect(new Set(calendars.map(({ opening, split }) => opening + split)).size).toBe(8);
    for (const { weeks } of calendars) {
      expect(weeks).toHaveLength(20);
      expect(weeks[0].dates).toEqual(["2027-01-05", "2027-01-07", "2027-01-09", "2027-01-10"]);
      expect(weeks[19].dates).toEqual(["2027-05-18", "2027-05-20", "2027-05-22", "2027-05-23"]);
      expect(weeks.filter((week) => week.race)).toEqual([weeks[19]]);
      expect(weeks[19].miles[3]).toBe(26.2);
      expect(trainingMiles(weeks[19])).toBe(9);
      expect(weeks.map((week) => week.number)).toEqual(Array.from({ length: 20 }, (_, i) => i + 1));
    }
  });

  it("dates the same authored weeks across year and daylight-saving boundaries", () => {
    const { weeks } = fourDayCalendars("2028-02-06")[0];
    expect(weeks[0].dates).toEqual(["2027-09-21", "2027-09-23", "2027-09-25", "2027-09-26"]);
    expect(weeks[19].dates[3]).toBe("2028-02-06");
    expect(weeks.map((week) => week.miles)).toEqual(calendars[0].weeks.map((week) => week.miles));
  });

  it.each([
    { opening: "30/10", peakTotal: 39, longestWeekday: [7, 10], cappedSundays: 7 },
    { opening: "30/12", peakTotal: 39, longestWeekday: [7, 10], cappedSundays: 8 },
    { opening: "35/14", peakTotal: 41, longestWeekday: [8, 10], cappedSundays: 11 },
    { opening: "40/16", peakTotal: 44, longestWeekday: [9, 11], cappedSundays: 13 },
  ])("preserves the workouts, training totals and calendar commitments of $opening",
    ({ opening, peakTotal, longestWeekday, cappedSundays }) => {
      const [similar, longer] = calendars.filter((calendar) => calendar.opening === opening);
      expect(similar.split).toBe("similar");
      expect(longer.split).toBe("longerThursday");
      expect(similar.weeks.map(trainingMiles)).toEqual(longer.weeks.map(trainingMiles));
      expect(similar.weeks.map((week) => week.miles[3])).toEqual(longer.weeks.map((week) => week.miles[3]));
      for (const { weeks, split } of [similar, longer]) {
        expect(trainingMiles(weeks[0]) + "/" + weeks[0].miles[3]).toBe(opening);
        const totals = weeks.map(trainingMiles);
        expect(Math.max(...totals)).toBe(peakTotal);
        expect(totals.indexOf(peakTotal) + 1).toBe(15);
        const trainingWeeks = weeks.filter((week) => !week.race);
        expect(trainingWeeks.filter((week) => week.miles[3] === 20)).toEqual([weeks[16]]);
        expect(weeks[16].dates[3]).toBe("2027-05-02");
        expect(Math.max(...trainingWeeks.flatMap(({ miles }) => [miles[0], miles[1]])))
          .toBe(longestWeekday[split === "similar" ? 0 : 1]);
        expect(trainingWeeks.filter((week) => week.miles[3] * 12.5 > 180)).toHaveLength(cappedSundays);
      }
    },
  );
});
