import { describe, expect, it } from "vitest";
import { createDateOnly } from "./dates";
import { addDays, weekdays } from "./rehearsalWeekCalendar";
import {
  decodeSevenDayPlan, isSevenDayChoice, maintenanceFit, maintenanceOutings, maintenanceStart, sevenDayVersion,
  type SevenDayChoice, type SevenDayReview,
} from "./sevenDayMaintenance";

const start = createDateOnly("2026-12-14");
const digest = "a".repeat(64);
const review: SevenDayReview = {
  start, digest, available: [...weekdays], completed: [], actualMiles: 0, hold: null, plan: null, longest: 16,
};
const choice: SevenDayChoice = { digest, start, confirmed: true, recovery: "comfortable", pace: null, limits: {}, missedForTravel: false };

describe("seven-day maintenance", () => {
  it("starts on a full Monday and keeps the familiar Sunday even after a longer outing", () => {
    expect(maintenanceStart(start)).toBe(start);
    for (let i = 1; i <= 7; i++) expect(maintenanceStart(addDays(start, i), start)).toBe(addDays(start, 7));
    expect(maintenanceStart(addDays(start, 8), start)).toBe(addDays(start, 14));
    const outings = maintenanceOutings(start);
    expect(outings.map(o => o.miles)).toEqual([3, 4, 3, 4, 3, 4, 9]);
    expect(outings.at(-1)).toEqual({ day: "sunday", date: "2026-12-20", miles: 9 });
    expect(maintenanceFit(review, choice).ready).toBe(true);
  });
  it("needs actual availability, a pace for firm limits, confirmation and recovery", () => {
    for (const changes of [{ confirmed: false }, { recovery: null }, { recovery: "hard" as const },
      { digest: "b".repeat(64) }, { start: addDays(start, 7) }, { missedForTravel: true }]) {
      expect(maintenanceFit(review, { ...choice, ...changes }).ready).toBe(false);
    }
    expect(maintenanceFit({ ...review, available: weekdays.slice(1) }, choice).conflicts[0]).toContain("Sunday");
    const limited = { ...choice, limits: { tuesday: 44 } };
    expect(maintenanceFit(review, limited).conflicts[0]).toContain("pace");
    expect(maintenanceFit(review, { ...limited, pace: 11 }).ready).toBe(true);
    expect(maintenanceFit(review, { ...limited, pace: 12 }).conflicts[0]).toContain("48 minutes");
  });
  it("distinguishes one travel miss from multiple misses and difficult recovery", () => {
    const plan = decodeSevenDayPlan({ version: sevenDayVersion, revision: 1, accepted: choice });
    const week = { ...review, plan, start: addDays(start, 7), completed: weekdays.slice(1), actualMiles: 21 };
    const repeat = { ...choice, start: week.start, missedForTravel: true };
    expect(maintenanceFit(week, repeat)).toMatchObject({ missed: ["sunday"], ready: true });
    expect(maintenanceFit(week, { ...repeat, recovery: "hard" }).ready).toBe(false);
    expect(maintenanceFit({ ...week, completed: weekdays.slice(2) }, repeat).ready).toBe(false);
    expect(maintenanceFit({ ...week, hold: "Review Track" }, repeat).ready).toBe(false);
  });
  it("rejects altered distances, invalid limits and malformed saved weeks", () => {
    for (const patch of [{ miles: [16] }, { limits: [] }, { limits: { sunday: -1 } }, { limits: { someday: 5 } },
      { limits: { tuesday: 45.2 } }, { pace: Infinity }, { digest: "" }]) {
      expect(isSevenDayChoice({ ...choice, ...patch })).toBe(false);
    }
    expect(() => decodeSevenDayPlan({ version: sevenDayVersion, revision: 1, accepted: { ...choice, recovery: null } })).toThrow();
  });
});
