import { describe, expect, it } from "vitest";
import { createDateOnly } from "./dates";
import { addDays } from "./rehearsalWeekCalendar";
import type { BaseWeekCheckAction, BaseWeekOpening } from "./baseWeekCheck";
import { latestOpeningPair, summarizeOpeningWeek } from "./threeDayOpeningEvidence";

function reported(monday: string, longMinutes: number, ordinaryMinutes = 30, longOutcome: BaseWeekCheckAction["results"][number]["outcome"] = "comfortable", lighter: number | null = 30) {
  const start = createDateOnly(monday);
  const week: BaseWeekOpening = {
    mode: { kind: "run_walk", runSeconds: 180, walkSeconds: 60 },
    workouts: [
      { date: start, day: "monday", minutes: ordinaryMinutes, usualMinutes: 20, longer: false },
      { date: addDays(start, 2), day: "wednesday", minutes: longMinutes, usualMinutes: 20, longer: true },
      { date: addDays(start, 5), day: "saturday", minutes: 30, usualMinutes: 20, longer: false },
    ],
  };
  const results = week.workouts.map((run) => ({ date: run.date, outcome: run.longer ? longOutcome : "comfortable" as const }));
  return summarizeOpeningWeek(week, results, lighter);
}

describe("evidence of the three-day marathon opening", () => {
  it("recognizes the whole pair only after every outing is reported comfortable on the runner’s own days", () => {
    const weeks = [reported("2026-12-07", 60), reported("2026-12-14", 30), reported("2026-12-21", 62), reported("2026-12-28", 30)];
    expect(latestOpeningPair(weeks.slice(0, 1))).toBeNull();
    expect(latestOpeningPair(weeks.slice(0, 3))?.longer).toBe(weeks[0]);
    expect(latestOpeningPair(weeks)?.lighter).toBe(weeks[3]);
    expect(latestOpeningPair([...weeks, reported("2027-01-04", 60, 30, "travel_miss")])?.lighter).toBe(weeks[3]);
  });

  it("keeps a date gap, travel, an unconfirmed shorter duration, or an ordinary day under 30 from completing a pair", () => {
    const longer = reported("2026-12-07", 60);
    for (const other of [
      reported("2026-12-21", 30), reported("2026-12-14", 30, 30, "travel_miss"),
      reported("2026-12-14", 30, 30, "comfortable", null), reported("2026-12-14", 30, 20),
      reported("2026-12-14", 40),
    ]) expect(latestOpeningPair([longer, other])).toBeNull();
    expect(reported("2026-12-07", 60, 30, "unknown")).toMatchObject({ matches: null, comfortableCount: 2 });
  });

  it("uses a runner’s stated shorter outing and credits minutes above the easy opening demand", () => {
    expect(latestOpeningPair([
      reported("2026-12-07", 60, 34, "comfortable", 42),
      reported("2026-12-14", 42, 34, "comfortable", 42),
    ])?.lighter.minutes).toBe(42);
  });
});
