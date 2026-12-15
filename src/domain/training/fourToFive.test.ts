import { describe, expect, it } from "vitest";
import { createDateOnly } from "./dates";
import { isFourToFiveStart, isRaceAction, type FourToFiveStart } from "./fiveDayPersonalCalendar";
import { calendarDays, personalComparison, type FourDayFacts } from "./fourDayPersonal";
import { compareFourToFive } from "./fourToFive";

const today = createDateOnly("2027-01-04");
const facts: FourDayFacts = {
  today, available: [...calendarDays, "wednesday"], longDay: "sunday",
  weekly: 30, longest: 12, race: null, history: [], hold: null, digest: "b".repeat(64),
};
const split: FourToFiveStart = {
  kind: "split", digest: facts.digest, sourceRevision: 0, earliestStartDate: today,
  history: ["usual", "travel", "usual", "usual"], usualMiles: [6, 6, 6, 12],
  comparison: {
    weekly: 30, easy: 6, long: 12, spacing: true, weeklyLongRun: true,
    raceDate: createDateOnly("2027-05-23"), raceAvailable: true, pace: 10, limits: {}, unavailable: [],
  },
};

describe("a fifth day from the familiar four-day week", () => {
  it("offers both authored openings and checks the whole calendar before approval", () => {
    const { calendar, ready } = compareFourToFive(facts, split);
    expect(ready).toBe(true);
    expect(calendar?.weeks).toHaveLength(20);
    expect(calendar?.longestWeekday).toMatchObject({ week: 15, miles: 8 });
    expect(calendar?.weeks.slice(0, 2).map(w => w.workouts.map(run => run.miles)))
      .toEqual([[4, 2, 6, 6, 12], [4, 2, 6, 6, 12]]);
    const wednesday = createDateOnly("2027-01-06");
    const four = personalComparison(facts, {
      usualMiles: split.usualMiles, repeatableWeeklyMiles: 30, repeatableEasyRunMiles: 6, repeatableLongRunMiles: 12,
      weeklyRhythmConfirmed: true, spacingConfirmed: true, earliestStartDate: today,
      dayLimitsMinutes: [null, null, null, null],
    }, split.comparison.raceDate, split.history, [wednesday]);
    expect(four.recommended[0].calendar.opening).toBe("30/12");
    const compare = (changes: Partial<FourToFiveStart["comparison"]>) =>
      compareFourToFive(facts, { ...split, comparison: { ...split.comparison, ...changes } });
    expect(compare({ unavailable: [wednesday] }).reasons[0]).toContain(wednesday);
    expect(compare({ unavailable: [split.comparison.raceDate] }).reasons[0]).toContain("marathon");
    expect(compare({ limits: { wednesday: 30 } }).reasons[0]).toContain("Week 10");
    expect(compare({ limits: { thursday: 70 } }).reasons[0]).toContain("Week 15");
    expect(compare({ limits: { wednesday: 40 }, pace: null }).reasons[0]).toContain("pace");
    expect(compare({ spacing: false }).ready).toBe(false);
    expect(compare({ raceAvailable: false }).ready).toBe(false);
  });

  it("keeps the chosen long day, familiar distances and weekly rhythm as separate decisions", () => {
    const reason = (change: Partial<FourDayFacts>) => compareFourToFive({ ...facts, ...change }, split).reasons[0];
    expect(reason({ available: calendarDays })).toContain("Wednesday");
    expect(reason({ longDay: "saturday" })).toContain("another pattern");
    expect(reason({ weekly: 27 })).toContain("saved");
    expect(reason({ hold: "Pause" })).toBe("Pause");
    expect(reason({ today: createDateOnly("2027-01-06") })).toContain("20 weeks");
    expect(compareFourToFive(facts, { ...split, usualMiles: [6, 6, 5, 13] }).reasons[0]).toContain("own distances");
    expect(compareFourToFive(facts, { ...split, history: ["usual", "building", "usual", "building"] }).reasons[0])
      .toContain("weekly long run");
  });

  it("rejects malformed decisions and keeps the ordinary five-day approval separate", () => {
    expect(isFourToFiveStart(split)).toBe(true);
    expect(isRaceAction(split)).toBe(false);
    expect(isFourToFiveStart({ ...split, sourceRevision: -1 })).toBe(false);
    expect(isFourToFiveStart({ ...split, usualMiles: [6, 6, 12] })).toBe(false);
    expect(isFourToFiveStart({ ...split, history: [] })).toBe(false);
    expect(isFourToFiveStart({ ...split, pickups: true })).toBe(false);
  });
});
