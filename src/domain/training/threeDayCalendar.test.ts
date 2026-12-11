import { describe, expect, it } from "vitest";
import { evaluateThreeDayCalendar, isThreeDayCalendarInput, ordinaryLimitSwapWeeks, type ThreeDayCalendarInput } from "./threeDayCalendar";

const starting: ThreeDayCalendarInput = {
  earliestStartDate: "2026-12-28", raceDate: "2027-05-16",
  fixedDay: "tuesday", growingDay: "thursday", longDay: "sunday",
  familiarLongMinutes: 35, dayLimitsMinutes: {}, cutoffMinutes: null,
};
const check = (change: Partial<ThreeDayCalendarInput> = {}) =>
  evaluateThreeDayCalendar({ ...starting, ...change });

describe("original three-day marathon block", () => {
  it("dates all sixty required outings, preserves the opening pair, and separates training commitments from the race", () => {
    const result = check();
    expect(result).toMatchObject({ status: "fits", startDate: "2026-12-28", conflicts: [],
      busiestWeek: { week: 17, totalMinutes: 295 },
      peakLongRun: { date: "2027-04-25", minutes: 210, role: "long" },
      longestGrowingDay: { date: "2027-04-08", minutes: 55 },
      longestWeekday: { date: "2027-04-08", minutes: 55 } });
    expect(result.weeks).toHaveLength(20);
    const runs = result.weeks.flatMap(({ workouts }) => workouts);
    expect(new Set(runs.map(({ date }) => date)).size).toBe(60);
    expect(runs.filter(({ minutes }) => minutes === 210)).toHaveLength(1);
    expect(result.weeks[0]).toMatchObject({ week: 1, totalMinutes: 120, phase: "building", workouts: [
      { date: "2026-12-29", minutes: 30 }, { date: "2026-12-31", minutes: 30 },
      { date: "2027-01-03", minutes: 60 },
    ] });
    expect(result.weeks[1]).toMatchObject({ totalMinutes: 95, phase: "lighter", workouts: [
      { minutes: 30 }, { minutes: 30 }, { day: "sunday", minutes: 35 },
    ] });
    const buildingLong = result.weeks.filter(({ phase }) => phase === "building")
      .map(({ workouts }) => workouts.find(({ role }) => role === "long")?.minutes);
    expect(buildingLong).toEqual([60, 75, 95, 115, 135, 155, 175, 195, 210]);
    expect(result.weeks.slice(-3)).toMatchObject([
      { week: 18, phase: "taper", totalMinutes: 100 },
      { week: 19, phase: "taper", totalMinutes: 85 },
      { week: 20, phase: "race", totalMinutes: 35, workouts: [
        { minutes: 15 }, { minutes: 20 }, { date: starting.raceDate, minutes: null, role: "race" },
      ] },
    ]);
  });

  it("keeps whole-second precision for lighter outings, including taper and day-limit conflicts", () => {
    const familiarLongMinutes = 2152 / 60;
    const result = check({ familiarLongMinutes, dayLimitsMinutes: { sunday: 35 } });
    for (const week of [2, 4, 6, 8, 10, 12, 14, 16, 18, 19]) {
      expect(result.weeks[week - 1].workouts[2].minutes).toBe(familiarLongMinutes);
      expect(result.conflicts.find(conflict => conflict.week === week)?.message).toContain("35:52 minutes");
    }
    expect(result.peakLongRun?.minutes).toBe(210);
    expect(check({ familiarLongMinutes: 3599 / 60 }).status).toBe("fits");
    expect(check({ familiarLongMinutes: 35.001 }).status).toBe("invalid");
  });

  it("uses only existing longer outings as measured sessions when there is a course cutoff", () => {
    const noCutoff = check().weeks.flatMap(({ workouts }) => workouts);
    expect(noCutoff.some(({ measured }) => measured)).toBe(false);
    const runs = check({ cutoffMinutes: 360 }).weeks.flatMap(({ workouts }) => workouts);
    expect(runs.map(({ date, minutes }) => ({ date, minutes }))).toEqual(noCutoff.map(({ date, minutes }) => ({ date, minutes })));
    expect(runs.filter(({ measured }) => measured).map(({ week, date, role }) => [week, date, role]))
      .toEqual([[5, "2027-01-31", "long"], [9, "2027-02-28", "long"], [13, "2027-03-28", "long"], [17, "2027-04-25", "long"]]);
  });

  it("shows every actual weekday conflict even when the first week and the longer outing fit", () => {
    const result = check({ dayLimitsMinutes: { tuesday: 30, thursday: 50, sunday: 210 } });
    expect(result.status).toBe("conflict");
    expect(result.conflicts.map(({ kind, day, week }) => [kind, day, week]))
      .toEqual([["limit", "thursday", 15], ["limit", "thursday", 17]]);
    expect(result.conflicts[1].message).toContain("2027-04-22");
    expect(result.conflicts[1].message).toContain("55 minutes");
    expect(check({ dayLimitsMinutes: { thursday: 55, sunday: 210 } }).status).toBe("fits");
    expect(check({ dayLimitsMinutes: { tuesday: 0 } }).conflicts.filter(({ kind }) => kind === "limit")).toHaveLength(20);
    expect(check({ dayLimitsMinutes: { sunday: 180 } }).conflicts.map(({ week }) => week)).toEqual([15, 17]);
  });

  it("swaps only the two conflicting weeks, retaining other dates, workloads, and measured longer outings", () => {
    const original = { ...starting, dayLimitsMinutes: { thursday: 50 }, cutoffMinutes: 360 };
    const ordinarySwapWeeks = ordinaryLimitSwapWeeks(original);
    expect(ordinarySwapWeeks).toEqual([15, 17]);
    const proposed = check({ ...original, ordinarySwapWeeks });
    expect(proposed.status).toBe("fits");
    const previous = check(original);
    expect(proposed.weeks.filter((_, index) => !ordinarySwapWeeks.includes(index + 1)))
      .toEqual(previous.weeks.filter((_, index) => !ordinarySwapWeeks.includes(index + 1)));
    expect(proposed.weeks[16]).toMatchObject({ totalMinutes: 295, workouts: [
      { day: "tuesday", role: "growing", minutes: 55 }, { day: "thursday", role: "fixed", minutes: 30 },
      { day: "sunday", role: "long", minutes: 210, measured: true },
    ] });
    expect(proposed.longestGrowingDay).toMatchObject({ day: "thursday", minutes: 50 });
    expect(proposed.longestWeekday).toMatchObject({ day: "tuesday", minutes: 55 });
    expect(ordinaryLimitSwapWeeks({ ...original, ordinarySwapWeeks, dayLimitsMinutes: { tuesday: 50 } })).toEqual([]);
    const cannotFit = { ...original, dayLimitsMinutes: { tuesday: 50, thursday: 50, sunday: 180 } };
    expect(check({ ...cannotFit, ordinarySwapWeeks: ordinaryLimitSwapWeeks(cannotFit) }).status).toBe("conflict");
    expect(ordinaryLimitSwapWeeks({ ...original, dayLimitsMinutes: { sunday: 180 } })).toEqual([]);
  });

  it("swaps a race-week short outing without moving the race or scheduling a fourth outing", () => {
    const moved = check({ raceDate: "2027-05-20", ordinarySwapWeeks: [20] });
    expect(moved.status).toBe("fits");
    expect(moved.weeks[19].workouts).toMatchObject([
      { role: "fixed", day: "sunday", minutes: 15 },
      { role: "growing", day: "tuesday", minutes: 20 },
      { role: "race", day: "thursday", minutes: null },
    ]);
  });

  it("counts a runner's longer weekday when finding the Monday–Friday peak", () => {
    const result = check({ fixedDay: "monday", growingDay: "saturday", longDay: "wednesday", raceDate: "2027-05-19" });
    expect(result.status).toBe("fits");
    expect(result.longestWeekday).toMatchObject({ day: "wednesday", role: "long", minutes: 210 });
    expect(result.longestGrowingDay).toMatchObject({ day: "saturday", minutes: 55 });
  });

  it("replaces the longer outing with the event and keeps both short outings when the event falls on an ordinary day", () => {
    const result = check({ raceDate: "2027-05-20" }); // Usual Thursday growing day
    expect(result.status).toBe("fits");
    expect(result.weeks.at(-1)?.workouts).toMatchObject([
      { role: "growing", date: "2027-05-16", day: "sunday", minutes: 20 },
      { role: "fixed", date: "2027-05-18", day: "tuesday", minutes: 15 },
      { role: "race", date: "2027-05-20", day: "thursday", minutes: null },
    ]);
    expect(check({ raceDate: "2027-05-20", dayLimitsMinutes: { sunday: 15 } }).conflicts)
      .toContainEqual(expect.objectContaining({ kind: "limit", week: 20, day: "sunday" }));
  });

  it("keeps an alternate race weekday; exposes adjacent outings both across weeks and at the finish", () => {
    const moved = check({ raceDate: "2027-05-22" }); // Saturday (usual long day Sunday)
    expect(moved.status).toBe("fits");
    expect(moved.weeks.at(-1)?.workouts.at(-1)).toMatchObject({ role: "race", date: "2027-05-22" });
    const conflict = check({ raceDate: "2027-05-21" }); // Thursday workout then Friday race
    expect(conflict.conflicts).toContainEqual(expect.objectContaining({ kind: "spacing", week: 20, day: "friday" }));
    const acrossWeeks = check({ fixedDay: "monday" }); // Sunday followed by Monday
    expect(acrossWeeks.conflicts.some(({ kind, week, day }) => kind === "spacing" && week === 2 && day === "monday")).toBe(true);
  });

  it("shows the original full schedule for a too-soon race; never removes an opening workout to make it fit", () => {
    expect(check({ earliestStartDate: "2026-12-29" }).status).toBe("fits");
    const late = check({ earliestStartDate: "2026-12-30" });
    expect(late.status).toBe("conflict");
    expect(late.conflicts[0]).toMatchObject({ kind: "start", week: 1 });
    expect(late.conflicts[0].message).toContain("1 day short");
    expect(late.weeks).toEqual(check().weeks);
    const onlyTwoWeeks = check({ earliestStartDate: "2027-05-01" });
    expect(onlyTwoWeeks.status).toBe("conflict");
    expect(onlyTwoWeeks.conflicts[0].message).toContain("123 days short");
    expect(onlyTwoWeeks.weeks).toHaveLength(20);
    expect(onlyTwoWeeks.weeks.at(-1)?.workouts.at(-1)?.date).toBe(starting.raceDate);
  });

  it("shows a full undated comparison without reporting race fit or hiding a later time limit", () => {
    const result = check({ raceDate: null, earliestStartDate: "2026-12-31" });
    expect(result).toMatchObject({ status: "undated", startDate: "2027-01-04", conflicts: [] });
    expect(result.weeks.at(-1)?.workouts.at(-1)).toMatchObject({ role: "race", day: "sunday", minutes: null });
    expect(check({ raceDate: null, dayLimitsMinutes: { sunday: 120 } }).status).toBe("conflict");
  });

  it("validates exact, serializable inputs and never overflows at calendar boundaries", () => {
    expect(isThreeDayCalendarInput(starting)).toBe(true);
    for (const values of [{ fixedDay: "sunday" }, { growingDay: "mon" }, { raceDate: "2027-02-29" },
      { earliestStartDate: "today" }, { cutoffMinutes: 0 }, { familiarLongMinutes: 60 },
      { familiarLongMinutes: -1 }, { dayLimitsMinutes: { today: 40 } }, { dayLimitsMinutes: { thursday: 0.5 } },
      { dayLimitsMinutes: null }, { dayLimitsMinutes: new Date() }, { arbitrary: true },
      ...[undefined, null, {}, [1, 1], [0], [21], [1.5], ["7"]].map(ordinarySwapWeeks => ({ ordinarySwapWeeks }))]) {
      expect(isThreeDayCalendarInput({ ...starting, ...values })).toBe(false);
    }
    expect(check({ raceDate: "0100-01-01" }).status).toBe("invalid");
    expect(check({ earliestStartDate: "9999-12-20", raceDate: null }).status).toBe("invalid");
  });
});
