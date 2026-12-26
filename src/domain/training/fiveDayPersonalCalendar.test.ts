import { pickupReference, raceContext, savedPacing } from "./fiveDayPacing";
import { fiveDayHold, fiveDaySchedule } from "./fiveDayAdjustments";
import { describe, expect, it } from "vitest";
import { createDateOnly } from "./dates";
import { compareFiveDayRace, decideRace, decodeRace, fiveDayRaceOutings, isRaceAction, pendingPickups, reviewNumber,
  type RaceComparison, type ReviewFacts, type WeekReport } from "./fiveDayPersonalCalendar";
import { addDays } from "./rehearsalWeekCalendar";
import { milesToMeters } from "./units";

const date = (offset: number) => addDays(createDateOnly("2026-01-05"), offset);
const digest = "a".repeat(64);
const comparison: RaceComparison = { weekly: 30, easy: 6, long: 12, spacing: true, weeklyLongRun: true, raceAvailable: true,
  pace: 10, raceDate: date(146), limits: {}, unavailable: [] };
const facts: ReviewFacts = {
  start: date(0), available: ["tuesday", "wednesday", "thursday", "saturday", "sunday"], longDay: "sunday",
  pace: 10, weeklyMeters: milesToMeters(30), longestMeters: milesToMeters(16), targets: [], completed: 5,
  actualMiles: 32, optionalMiles: 2, blocked: null, digest,
};
const accept = { kind: "accept", comparison, comfortable: true, digest } as const;
const plan = decideRace({ facts, plan: null }, accept, date(6));
const week = { ...facts, start: date(7) };
const report: WeekReport = { kind: "report", week: 1, feel: "comfortable", repeatable: true, digest };
const pending = decideRace({ facts: week, plan }, report, date(13));
const choice = { kind: "choice", pickups: true, digest } as const;

describe("the signed-in five-day marathon calendar", () => {
  it("checks a familiar Sunday separately from a one-off long run and optional miles", () => {
    const compare = (change: Partial<RaceComparison>) => compareFiveDayRace(facts, { ...comparison, ...change }, date(6)).reasons;
    expect(compare({ long: 9 })).toEqual([expect.stringContaining("gap of 3 miles")]);
    expect(compare({ raceDate: date(145) })).toEqual([expect.stringContaining("Sunday races")]);
    expect(compare({ raceDate: date(153) })).toEqual([expect.stringContaining("more base")]);
    expect(compare({ raceDate: date(139) })).toEqual([expect.stringContaining("before your earliest")]);
    expect(compare({ limits: { thursday: 70 } })).toEqual([expect.stringContaining("Week 15")]);
    expect(compare({ pace: null, limits: { sunday: 210 } })).toEqual([expect.stringContaining("elapsed pace")]);
    expect(compare({ unavailable: [date(146)] })).toEqual([expect.stringContaining("marathon")]);
    expect(compare({ spacing: false, raceAvailable: false, weeklyLongRun: false })).toHaveLength(3);
    expect(compareFiveDayRace({ ...facts, longDay: "saturday", available: [] }, comparison, date(6)).reasons).toHaveLength(100);
    expect(() => decideRace({ facts, plan: null }, accept, date(5))).toThrow(/Finish/);
    expect(() => decideRace({ facts, plan: null }, accept, date(9))).toThrow(/earliest/);
  });

  it("keeps all 100 workouts unchanged when the runner stays easy or the invitation expires", () => {
    const allEasy = decideRace({ facts: week, plan: pending }, { ...choice, pickups: false }, date(14));
    expect(fiveDayRaceOutings(decodeRace(allEasy))).toEqual(fiveDayRaceOutings(plan));
    expect(fiveDayRaceOutings(allEasy)).toHaveLength(100);
    expect(fiveDayRaceOutings(allEasy).at(-1)).toMatchObject({ date: date(146), purpose: "race", targetDistance: 42195 });
    expect(reviewNumber(allEasy, date(14))).toBe(2);
    expect(reviewNumber(pending, date(15))).toBe(2);
    expect(() => decideRace({ facts: week, plan: pending }, choice, date(15))).toThrow(/no longer fits/);
  });

  it("withholds faster work after hard running, concerns, incomplete recovery or changed evidence", () => {
    for (const patch of [{ feel: "hard" }, { feel: "concern" }, { repeatable: false }] as const) {
      const reported = decideRace({ facts: week, plan }, { ...report, ...patch }, date(13));
      expect(pendingPickups(reported, date(13))).toBe(false);
      expect(() => decideRace({ facts: week, plan: reported }, choice, date(13))).toThrow();
    }
    for (const updated of [{ ...week, blocked: "Check your matches" }, { ...week, digest: "b".repeat(64) }]) {
      expect(() => decideRace({ facts: updated, plan: pending }, { ...choice, digest: updated.digest }, date(13))).toThrow();
    }
    expect(() => decideRace({ facts: week, plan }, report, date(12))).toThrow();
    expect(() => decideRace({ facts: week, plan: pending }, report, date(13))).toThrow();
    expect(isRaceAction({ ...choice, week: 2 })).toBe(false);
    expect(isRaceAction({ ...accept, comparison: { ...comparison, limits: { thursday: -1 } } })).toBe(false);
    expect(() => decodeRace({ ...pending, revision: 99 })).toThrow();
  });
});

describe("accepted five-day adjustments", () => {
  const move = { kind: "date", digest, change: { kind: "move", date: date(10), to: date(11), confirmed: true } } as const;
  const skip = (n: number) => ({ kind: "date", digest, change: { kind: "skip", date: date(n) } } as const);

  it("keeps the original slot on Friday and protects blocked days, spacing, pickups and the race", () => {
    const moved = decideRace({ facts: week, plan }, move, date(8));
    const runs = fiveDayRaceOutings(decodeRace(moved));
    expect(runs[2]).toMatchObject({ originalDate: date(10), date: date(11), targetDistance: milesToMeters(6) });
    expect(runs.slice(3)).toEqual(fiveDayRaceOutings(plan).slice(3));
    expect(() => decideRace({ facts: week, plan: moved }, skip(10), date(8))).toThrow();
    expect(() => decideRace({ facts: week, plan }, move, date(10))).toThrow();
    expect(isRaceAction({ ...move, change: { ...move.change, confirmed: false } })).toBe(false);
    for (const n of [8, 9, 12, 129, 143]) {
      expect(() => decideRace({ facts: week, plan }, { ...move, change: { ...move.change, date: date(n), to: date(n + 1) } }, date(7))).toThrow();
    }
    for (const patch of [{ unavailable: [date(11)] }, { limits: { friday: 59 } }, { limits: { friday: 60 }, pace: null }]) {
      const restricted = { ...plan, accepted: { ...accept, comparison: { ...comparison, ...patch } } };
      expect(() => decideRace({ facts: week, plan: restricted }, move, date(7))).toThrow();
    }
    const pickups = decideRace({ facts: week, plan: pending }, choice, date(14));
    expect(() => decideRace({ facts: week, plan: pickups }, skip(15), date(14))).toThrow();
    for (const n of [13, 141, 146]) expect(() => decideRace({ facts: week, plan }, skip(n), date(7))).toThrow();
  });

  it("preserves planned skips without using a shortened week to unlock pickups", () => {
    for (const n of [9, 15]) {
      const skipped = decideRace({ facts: week, plan }, skip(n), date(7));
      const reviewed = decideRace({ facts: week, plan: skipped }, report, date(13));
      expect(pendingPickups(decodeRace(reviewed), date(14))).toBe(false);
      expect(() => decideRace({ facts: week, plan: reviewed }, choice, date(14))).toThrow();
      expect(fiveDayRaceOutings(reviewed).find(run => run.date === date(n))?.skipped).toBe(true);
      expect(() => decodeRace({ ...skipped, dateChanges: [skip(13).change] })).toThrow();
    }
  });

  it("requires the weekly answer, recent efforts and approval of the exact distances before Tuesday", () => {
    const recent = { ...facts, start: date(14), difficultDates: [date(17), date(20)] };
    const hold: WeekReport = { ...report, week: 2, feel: "hard", repeatable: false, hold: { version: 1, miles: [4, 2, 6, 6, 12] } };
    expect(isRaceAction(hold)).toBe(true);
    expect(isRaceAction({ ...hold, hold: { version: 2, miles: hold.hold!.miles } })).toBe(false);
    for (const difficultDates of [[], [date(17)]]) {
      expect(() => decideRace({ facts: { ...recent, difficultDates }, plan: pending }, hold, date(20))).toThrow();
    }
    const review = { facts: recent, plan: pending };
    expect(() => decideRace(review, { ...hold, feel: "comfortable" }, date(20))).toThrow();
    expect(() => decideRace(review, hold, date(22))).toThrow();
    const altered = { ...hold, hold: { version: 1 as const, miles: [4, 2, 7, 6, 12] } };
    expect(() => decideRace(review, altered, date(20))).toThrow();
    const unchanged = decideRace(review, { ...report, week: 2, feel: "hard" }, date(20));
    expect(fiveDayRaceOutings(unchanged)).toEqual(fiveDayRaceOutings(plan));
    const held = decideRace(review, hold, date(21));
    expect(() => decodeRace({ ...held, reports: [report, altered] })).toThrow();
    const skipped = decideRace({ facts: recent, plan: held }, skip(23), date(21));
    const saved = fiveDayRaceOutings(decodeRace(skipped));
    expect(saved[11]).toMatchObject({ skipped: true, targetDistance: milesToMeters(2) });
    expect(saved[14].targetDistance).toBe(milesToMeters(12));
    expect(saved.slice(15)).toEqual(fiveDayRaceOutings(plan).slice(15));
  });
});

it("keeps recovery, peak, taper and race weeks intact and compares against the last approved targets", () => {
  for (const n of [1, 3, 7, 11, 15, 16, 17, 18, 19]) expect(fiveDayHold(plan, n)).toBeNull();
  const preview = fiveDayHold(plan, 2)!;
  expect(preview.changes).toEqual([
    { date: date(23), before: 3, after: 2 }, { date: date(27), before: 13, after: 12 },
  ]);
  const held = { ...plan, reports: [report, { ...report, week: 2, hold: preview.decision }] };
  expect(fiveDaySchedule(held)[2].total).toBe(30);
  expect(fiveDaySchedule(held)[3].total).toBe(26);
});

describe("reviewing the first four pickups", () => {
  const withPickups = decideRace({ plan: pending, facts: week }, choice, date(13));
  const verified: ReviewFacts = { ...facts, start: date(14), pickupEvidence: "verified",
    targets: fiveDaySchedule(withPickups)[1].runs.map(({ day, miles }) => ({ day, miles })) };
  const review = { plan: withPickups, facts: verified };
  const pickup = { version: 1, feel: "controlled", repeatable: true } as const;
  const second: WeekReport = { ...report, week: 2, pickup };
  const approve: WeekReport = { ...second, pickup: { ...pickup, approved: 5 } };
  const easier: WeekReport = { ...second, pickup: { ...pickup, feel: "hard", repeatable: false, approved: 2 } };

  it("saves a report without changing any workout when effort is unknown, partial, skipped or declined", () => {
    for (const feedback of [undefined, pickup, { ...pickup, repeatable: null },
      { ...pickup, feel: "partial", repeatable: null }, { ...pickup, feel: "easy", repeatable: null }] as const) {
      const saved = decideRace(review, { ...report, week: 2, ...(feedback && { pickup: feedback }) }, date(20));
      const restored = decodeRace(JSON.parse(JSON.stringify(saved)));
      expect(restored.reports[1].pickup).toEqual(feedback);
      expect(fiveDayRaceOutings(restored)).toEqual(fiveDayRaceOutings(withPickups));
    }
  });

  it.each([approve, easier, { ...easier, pickup: { ...pickup, repeatable: false, approved: 2 as const } }])(
    "uses only the approved version inside four miles and protects it from travel edits", action => {
      const next = decodeRace(decideRace(review, action, date(21)));
      const weeks = fiveDaySchedule(next);
      expect(weeks[2].total).toBe(30);
      expect(weeks[2].runs.map(r => r.miles)).toEqual([4, 2, 6, 6, 12]);
      expect(weeks.slice(3)).toEqual(fiveDaySchedule(withPickups).slice(3));
      expect(fiveDayRaceOutings(next)[10]).toMatchObject({ purpose: "intervals",
        notes: expect.stringContaining(action.pickup!.approved + " × 20 seconds") });
      expect(() => decideRace({ plan: next, facts: verified },
        { kind: "date", digest, change: { kind: "skip", date: date(22) } }, date(21))).toThrow();
    });

  it("requires verified links, both answers, a future Tuesday and the exact preview", () => {
    for (const patch of [{ pickupEvidence: undefined }, { completed: 4 }, { blocked: "pain" },
      { pickupEvidence: "hard_tuesday" }, { start: date(7) }] as const) {
      expect(() => decideRace({ ...review, facts: { ...verified, ...patch } }, approve, date(20))).toThrow();
    }
    for (const patch of [{ feel: "concern" }, { feel: "hard" }, { repeatable: false },
      { pickup: { ...pickup, approved: 2 } }, { pickup: { ...pickup, repeatable: null, approved: 5 } }] as const) {
      expect(() => decideRace(review, { ...approve, ...patch }, date(20))).toThrow();
    }
    expect(() => decideRace(review, approve, date(22))).toThrow();
    expect(() => decideRace({ ...review, plan: { ...withPickups, pickups: false } }, second, date(20))).toThrow();
    expect(isRaceAction({ ...approve, pickup: { ...pickup, approved: 8 } })).toBe(false);
    expect(isRaceAction({ ...approve, pickup: { ...pickup, version: 2 } })).toBe(false);
    expect(isRaceAction({ ...approve, hold: fiveDayHold(withPickups, 2)!.decision })).toBe(false);
    const saved = decideRace(review, approve, date(20));
    expect(() => decodeRace({ ...saved, reports: [report, { ...approve, repeatable: false }] })).toThrow();
    for (const offset of [19, 23]) {
      const changed = decideRace(review, { kind: "date", digest, change: { kind: "skip", date: date(offset) } }, date(14));
      expect(() => decideRace({ ...review, plan: changed }, approve, date(20))).toThrow();
    }
  });
});

describe("a later introduction to faster work", () => {
  const easy = decideRace({ facts: week, plan: pending }, { ...choice, pickups: false }, date(13));
  const at = (n: number) => {
    const previous = { ...easy, revision: n + 1, reports: Array.from({ length: n - 1 }, (_, i) => ({ ...report, week: i + 1 })) };
    const source = fiveDaySchedule(previous)[n - 1];
    const evidence: ReviewFacts = { ...facts, start: source.startDate, pickupEvidence: "verified",
      targets: source.runs.map(({ day, miles }) => ({ day, miles })) };
    const action: WeekReport = { ...report, week: n, intro: { version: 1 } };
    return { plan: previous, facts: evidence, action, today: date(7 * n + 6) };
  };

  it("offers an easy repeat only after the verified split, separate from introducing pickups", () => {
    const review = at(2);
    const split = { ...review.plan, accepted: { kind: "split" as const, comparison, digest,
      sourceRevision: 0, earliestStartDate: date(0), history: Array(4).fill("usual"), usualMiles: [6, 6, 6, 12] as const } };
    const decision = { ...report, week: 2, hold: fiveDayHold(split, 2)!.decision };
    const next = decideRace({ ...review, plan: split }, decision, review.today);
    const weeks = fiveDaySchedule(decodeRace(next));
    expect(weeks.slice(0, 4).map(w => w.total)).toEqual([30, 30, 30, 26]);
    expect(weeks[2].runs.every(r => !r.faster)).toBe(true);
    expect(() => decideRace({ ...review, plan: next }, decision, review.today)).toThrow();
    expect(() => decideRace(review, decision, review.today)).toThrow();
    for (const change of [{ completed: 4 }, { blocked: "pain" }, { pickupEvidence: undefined }]) {
      expect(() => decideRace({ plan: split, facts: { ...review.facts, ...change } }, decision, review.today)).toThrow();
    }
    for (const change of [{ repeatable: false }, { feel: "concern" as const }, { intro: { version: 1 as const } },
      { hold: { version: 1 as const, miles: [4, 3, 6, 6, 11] } }]) {
      expect(() => decideRace({ ...review, plan: split }, { ...decision, ...change }, review.today)).toThrow();
    }
  });

  it("offers only consecutive build weeks and never rewrites a lighter week, peak or taper", () => {
    for (let n = 2; n < 20; n++) {
      const review = at(n);
      const save = () => decideRace(review, review.action, review.today);
      if (![2, 5, 6, 9, 10, 13, 14].includes(n)) {
        expect(save).toThrow();
        continue;
      }
      const weeks = fiveDaySchedule(decodeRace(save()));
      expect(weeks[n].runs.map(r => r.miles)).toEqual(weeks[n - 1].runs.map(r => r.miles));
      expect(weeks[n].runs[0].pickups).toBe(4);
      expect(weeks.slice(n + 1)).toEqual(fiveDaySchedule(review.plan).slice(n + 1));
    }
  });

  it("handles a missed invitation, a five-mile Tuesday and a follow-up without returning to 30 miles", () => {
    const review = at(9);
    const saved = decideRace({ ...review, plan: { ...review.plan, pickups: null, revision: 9 } }, review.action, review.today);
    expect(fiveDayRaceOutings(decodeRace(saved))[45].notes).toContain("Inside your 5 miles");
    const next = { ...at(10), plan: saved };
    expect(() => decideRace(next, next.action, next.today)).toThrow();
    const follow = decideRace(next, { ...report, week: 10,
      pickup: { version: 1, feel: "controlled", repeatable: true, approved: 5 } }, next.today);
    const weeks = fiveDaySchedule(decodeRace(follow));
    expect(weeks[10].runs[0].pickups).toBe(5);
    expect(weeks[10].total).toBe(35);
    expect(weeks[11].phase).toBe("recovery");
  });

  it("rejects stale, skipped, unverified, hard, unsafe or malformed introductions", () => {
    const review = at(5);
    const { action, today } = review;
    for (const patch of [{ blocked: "pain" }, { completed: 4 }, { pickupEvidence: undefined },
      { pickupEvidence: "hard_tuesday" }, { start: date(14) }] as const) {
      expect(() => decideRace({ ...review, facts: { ...review.facts, ...patch } }, action, today)).toThrow();
    }
    for (const patch of [{ repeatable: false }, { feel: "hard" }, { feel: "concern" }] as const) {
      expect(() => decideRace(review, { ...action, ...patch }, today)).toThrow();
    }
    expect(() => decideRace(review, action, date(43))).toThrow();
    expect(() => decideRace({ ...review, plan: { ...review.plan, dateChanges: [{ kind: "skip", date: date(44) }] } }, action, today)).toThrow();
    expect(isRaceAction({ ...action, intro: { version: 2 } })).toBe(false);
    expect(isRaceAction({ ...action, pickup: { version: 1, feel: "easy", repeatable: null } })).toBe(false);
  });
});

describe("optional pace context", () => {
  const pacing = { version: 1, goal: "4:00", comparable: true, first: { date: date(-41), pace: "8:05" },
    second: { date: date(6), pace: "7:50" }, race: { date: date(0), pace: "9:12" } } as const;
  const first = decideRace({ plan, facts: week }, { ...report, pacing }, date(13));
  const faster = decideRace({ plan: first, facts: week }, choice, date(14));

  it("keeps the finish goal independent of the all-easy choice, effort report and race result", () => {
    const easy = decideRace({ plan: first, facts: week }, { ...choice, pickups: false }, date(14));
    expect(fiveDayRaceOutings(easy)).toEqual(fiveDayRaceOutings(plan));
    expect(savedPacing(decodeRace(easy).reports).goal).toBe("4:00");
    expect(raceContext(pacing, date(13))).toContain("9:12/mi");
    expect(raceContext(pacing, date(57))).toBe("");
    expect(pickupReference({ ...pacing, comparable: false }, date(15))).toBe("");
    expect(pickupReference({ ...pacing, second: { date: "", pace: "" }, comparable: false }, date(15))).toBe("");
  });

  it("uses the workout date for the eight-week boundary, freezing notes at approval", () => {
    const notes = fiveDayRaceOutings(faster)[5].notes;
    expect(notes).toContain("7:50–8:05/mi");
    expect(notes).toContain(date(-41));
    expect(notes).not.toMatch(/9:12|4:00/);
    expect(pickupReference(pacing, date(16))).toBe("");
    const later = decideRace({ plan: faster, facts: { ...facts, start: date(14) } },
      { ...report, week: 2, pacing: { ...pacing, comparable: false } }, date(20));
    expect(fiveDayRaceOutings(decodeRace(later))[5].notes).toBe(notes);
  });

  it("rejects duplicate sessions, future evidence and invented fields", () => {
    for (const patch of [{ second: pacing.first }, { future: true }, { goal: "4:70" }, { version: 2 },
      { first: { date: date(1), pace: "12:90" } }]) expect(isRaceAction({ ...report, pacing: { ...pacing, ...patch } })).toBe(false);
    expect(() => decideRace({ plan, facts: week }, { ...report, pacing: {
      ...pacing, race: { ...pacing.race, date: date(14) } } }, date(13))).toThrow();
  });
});

it("closes after all 19 reports without an ordinary week 20 review", () => {
  const reviewed = { ...plan, revision: 20, reports: Array.from({ length: 19 }, (_, i) => ({ ...report, week: i + 1 })) };
  const decision = { kind: "raceResult", raceDate: date(146), outcome: "finished", digest } as const;
  expect(isRaceAction(decision)).toBe(true);
  expect(isRaceAction({ ...decision, elapsedTime: 123 })).toBe(false);
  expect(isRaceAction({ ...decision, outcome: "fast" })).toBe(false);
  expect(isRaceAction({ ...report, week: 20 })).toBe(false);
  expect(() => decideRace({ facts, plan: reviewed }, decision, date(145))).toThrow(/race day/);
  const closed = decideRace({ facts, plan: reviewed }, decision, date(146));
  expect(decodeRace(closed)).toEqual({ ...reviewed, revision: 21, raceOutcome: "finished" });
  expect(() => decideRace({ facts, plan: closed }, decision, date(147))).toThrow(/closed/);
  expect(() => decodeRace({ ...closed, raceOutcome: "unknown" })).toThrow();
});
