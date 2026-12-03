import { describe, expect, it } from "vitest";
import { buildFiveDayMarathonCalendar } from "./fiveDayMarathonCalendar";
import { buildFiveDayOpening } from "./fiveDayOpening";

const calendar = buildFiveDayMarathonCalendar()!;
const days = ["tuesday", "wednesday", "thursday", "saturday", "sunday"];
const weekdays = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];

describe("the original five-day, all-easy marathon calendar", () => {
  it("holds the four-to-five split and the familiar 30-mile total in the opening two weeks", () => {
    const split = buildFiveDayOpening("four-day").options[0].days.filter(run => run.miles > 0);
    for (const week of calendar.weeks.slice(0, 2)) {
      expect(week.workouts.map(({ day, miles }) => [day, miles])).toEqual(split.map(run => [run.day, run.miles]));
      expect(week.trainingMiles).toBe(30);
    }
    expect(calendar.startDate).toBe("2027-01-04");
    expect(calendar.weeks[0].workouts.map(run => run.date)).toEqual([
      "2027-01-05", "2027-01-06", "2027-01-07", "2027-01-09", "2027-01-10",
    ]);
  });

  it("totals the required training in every week and dates all five distinct outings", () => {
    expect(calendar.weeks.map(week => week.trainingMiles)).toEqual([
      30, 30, 32, 26, 32, 34, 35, 28, 35, 37, 38, 31, 38, 40, 42, 33, 41, 31, 24, 10,
    ]);
    const dates = new Set<string>();
    for (const [i, { week, workouts, trainingMiles }] of calendar.weeks.entries()) {
      expect(week).toBe(i + 1);
      expect(workouts.map(run => run.day)).toEqual(days);
      expect(workouts.filter(run => run.kind !== "race").reduce((sum, run) => sum + run.miles, 0)).toBe(trainingMiles);
      for (const run of workouts) {
        expect(run.week).toBe(week);
        expect(weekdays[new Date(run.date + "T00:00:00Z").getUTCDay()]).toBe(run.day);
        if (run.kind !== "race") {
          expect(run.effort).toBe("easy");
          expect(run.kind).toBe(run.day === calendar.longRunDay ? "long" : "easy");
        }
        expect(run.miles).toBeGreaterThan(0);
        dates.add(run.date);
      }
    }
    expect(dates.size).toBe(100);
  });

  it("keeps the weekday time demand, the busiest training week and the peak long run distinct", () => {
    expect(calendar.longestWeekday).toMatchObject({ week: 15, day: "thursday", date: "2027-04-15", miles: 8 });
    expect(calendar.busiestWeek).toMatchObject({ week: 15, trainingMiles: 42 });
    expect(calendar.peakLongRun).toMatchObject({ week: 17, day: "sunday", date: "2027-05-02", miles: 20 });
    expect(calendar.weeks.flatMap(week => week.workouts).filter(run => run.kind !== "race" && run.miles >= 20))
      .toEqual([calendar.peakLongRun]);
  });

  it("preserves a shorter long run in each recovery week and reduces training through race week", () => {
    const recoveries = calendar.weeks.filter(week => week.phase === "recovery");
    expect(recoveries.map(week => week.week)).toEqual([4, 8, 12, 16]);
    for (const week of recoveries) {
      const previous = calendar.weeks[week.week - 2];
      expect(week.trainingMiles).toBeLessThan(previous.trainingMiles);
      expect(week.workouts[4].kind).toBe("long");
      expect(week.workouts[4].miles).toBeLessThan(previous.workouts[4].miles);
    }
    expect(calendar.weeks.slice(17).map(week => [week.phase, week.trainingMiles])).toEqual([
      ["taper", 31], ["taper", 24], ["race", 10],
    ]);
    const raceWeek = calendar.weeks[19];
    expect(raceWeek.workouts.map(run => run.miles)).toEqual([3, 2, 3, 2, 26.2]);
    expect(raceWeek.workouts[4]).toMatchObject({ kind: "race", date: calendar.raceDate, effort: null });
  });

  it("anchors the same 20-week calendar to another Sunday without mutating the original", () => {
    const shifted = buildFiveDayMarathonCalendar("2028-03-05")!;
    expect(shifted.startDate).toBe("2027-10-18");
    expect(shifted.weeks[19].workouts.map(run => run.date)).toEqual([
      "2028-02-29", "2028-03-01", "2028-03-02", "2028-03-04", "2028-03-05",
    ]);
    expect(calendar.weeks[19].workouts[4].date).toBe("2027-05-23");
  });

  it.each(["", "2027-02-30", "2027-05-22"])("does not silently assign a different race date for %s", date => {
    expect(buildFiveDayMarathonCalendar(date)).toBeNull();
  });
});
