import { describe, expect, it } from "vitest";
import { checkMeasuredOuting, compareMeasuredOutings, cutoffPace, showElapsedPace, type MeasuredOuting } from "./threeDayCutoff";

const today = "2026-12-03";
const run = (date: string, miles = 12): MeasuredOuting => ({ date, miles, elapsedMinutes: 180, effort: "representative" });

describe("comparing actual elapsed pace with an event cutoff", () => {
  it("includes walk breaks and stops in the six-hour comparison", () => {
    expect(showElapsedPace(cutoffPace(360))).toBe("13:44");
    expect(showElapsedPace(899.65)).toBe("15:00");
    const result = compareMeasuredOutings(360, [run(today)], today);
    expect(result.rows[0].pace).toBe(900);
    expect(result.gap).toBeNull();
  });
  it("compares recent distinct dates at representative effort and uses total distance and time for the gap", () => {
    const pair = [run("2026-11-01"), { ...run("2026-11-21", 6), elapsedMinutes: 87 }];
    expect(compareMeasuredOutings(360, pair, today).gap).toBe(66);
    for (const rows of [[pair[0], pair[0]], [pair[0], {...pair[1], effort: "easy" as const}],
      [run("2026-10-07"), pair[0]], [...pair, run("2026-11-25", 14)]]) {
      expect(compareMeasuredOutings(360, rows, today).gap).toBeNull();
    }
    expect(compareMeasuredOutings(360, [...pair, {...run(today), effort:"easy"}], today).gap).toBe(66);
  });
  it("rejects impossible dates, future observations and invalid quantities", () => {
    for (const row of [run("2026-02-30"), run("2026-12-04"), run(today, 0), run(today, NaN), { ...run(today), elapsedMinutes: Infinity }]) {
      expect(checkMeasuredOuting(row, today)).toBeTruthy();
      expect(compareMeasuredOutings(360, [row], today).rows).toEqual([]);
    }
  });
});
