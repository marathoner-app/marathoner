import { describe, expect, it } from "vitest";
import { createDateOnly } from "./dates";
import {
  decodeSavedLearnToRun,
  evaluateLearnToRun,
  isLearnToRunAction,
  isLearnToRunBaseHandoffWeeks,
  learnToRunBaseHandoff,
  learnToRunHandoffIsCurrent,
  learnToRunOpeningDose,
  type LearnToRunAction,
  type LearnToRunFeedback,
  type LearnToRunStart,
  type SavedLearnToRun,
} from "./learnToRun";
import { evaluateFirstBaseWeek } from "./firstBaseWeek";
import { decodeBaseWeekCheck, evaluateBaseWeekCheck } from "./baseWeekCheck";
import { createDurationSeconds } from "./units";

const start: LearnToRunStart = {
  days: ["saturday", "monday", "wednesday"],
  startingPoint: "no_recent_runs",
  comfortableWalking: true,
  safety: "clear",
  rhythm: null,
};
const allComfortable: LearnToRunFeedback = {
  completion: "all",
  feeling: "comfortable",
  repeatable: true,
  safety: "clear",
};
const monday = createDateOnly("2026-12-07");
const difficult = { ...allComfortable, feeling: "difficult" } as const;

function check(
  feedback: LearnToRunFeedback = allComfortable,
  choice: "repeat" | "easier" = "repeat",
): LearnToRunAction {
  return { kind: "check", feedback, choice };
}

function preview(past: SavedLearnToRun | null, action: LearnToRunAction, today = monday) {
  const result = evaluateLearnToRun(past, action, today);
  if (result.kind !== "preview") throw new Error(result.reason);
  return result.plan;
}

function opening(input = start, today = monday) {
  return preview(null, { kind: "start", input }, today);
}

describe("the learn-to-run opening", () => {
  it("can explicitly activate a saved dated week through its last outing without adding training history", () => {
    const saved = opening();
    const activate = { kind: "activate" } as const;
    const lastDate = saved.week.workouts[2].date;
    expect(isLearnToRunAction(activate)).toBe(true);
    expect(preview(saved, activate, lastDate)).toEqual({ ...saved, revision: saved.revision + 1 });
    expect(evaluateLearnToRun(null, activate, monday).kind).toBe("hold");
    expect(evaluateLearnToRun(saved, activate, createDateOnly("2026-12-14")).kind).toBe("hold");
  });

  it("dates three real outings in the next seven days, including today and across a year boundary", () => {
    const p = opening(start, createDateOnly("2026-12-30"));
    expect(p.week.workouts).toEqual([
      { day: "wednesday", date: "2026-12-30" },
      { day: "saturday", date: "2027-01-02" },
      { day: "monday", date: "2027-01-04" },
    ]);
    expect(p.week).toMatchObject({
      runSeconds: 60,
      walkSeconds: 120,
      repetitions: 4,
      totalSeconds: 22 * 60,
    });
    expect(p.history).toEqual([]);
    expect(p.baseCheckAvailable).toBe(false);
    expect(decodeSavedLearnToRun(JSON.parse(JSON.stringify(p)))).toEqual(p);
  });

  it("preserves a familiar rhythm, agreeing the number of complete cycles before the runner accepts", () => {
    const p = opening({
      ...start,
      startingPoint: "occasional_start",
      rhythm: { runSeconds: 180, walkSeconds: 60 },
    });
    expect(p.week).toMatchObject({
      runSeconds: 180,
      walkSeconds: 60,
      repetitions: 1,
      totalSeconds: 14 * 60,
    });
    expect(learnToRunOpeningDose({ runSeconds: 30, walkSeconds: 270 })).toMatchObject({
      repetitions: 2,
      totalSeconds: 20 * 60,
    });
    expect(learnToRunOpeningDose({ runSeconds: 240, walkSeconds: 480 })).toMatchObject({
      repetitions: 1,
      totalSeconds: 22 * 60,
    });
    expect(learnToRunOpeningDose({ runSeconds: 241, walkSeconds: 45 })).toBeNull();
    expect(learnToRunOpeningDose({ runSeconds: 240, walkSeconds: 481 })).toBeNull();
    expect(
      evaluateLearnToRun(
        null,
        { kind: "start", input: { ...start, rhythm: { runSeconds: 241, walkSeconds: 45 } } },
        monday,
      ),
    ).toMatchObject({ kind: "hold", reason: /one full cycle/i });
  });

  it("does not silently replace days or infer the runner's history, walking comfort, or symptom answers", () => {
    for (const edit of [
      { days: ["sunday", "monday", "thursday"] },
      { days: ["monday", "monday", "saturday"] },
      { days: [] },
      { days: ["monday", "tuesday", "thursday"] },
      { days: ["monday", "wednesday"] },
      { startingPoint: "regular" },
      { startingPoint: "unknown" },
      { comfortableWalking: null },
      { comfortableWalking: false },
      { safety: "unknown" },
      { safety: "concern", comfortableWalking: null },
    ] satisfies Partial<LearnToRunStart>[]) {
      expect(
        evaluateLearnToRun(null, { kind: "start", input: { ...start, ...edit } }, monday).kind,
      ).toBe("hold");
    }
    expect(evaluateLearnToRun(opening(), { kind: "start", input: start }, monday)).toMatchObject({
      kind: "hold",
    });
  });
});

describe("checking an accepted learn-to-run week", () => {
  const first = opening();
  const finalDay = first.week.workouts[2].date;

  it("waits for the last outing, repeats the accepted dose after one comfortable week, and needs explicit approval each time", () => {
    expect(evaluateLearnToRun(first, check(), createDateOnly("2026-12-11")).kind).toBe("hold");
    const next = preview(first, check(), finalDay);
    expect(next).toMatchObject({
      revision: 2,
      history: ["comfortable"],
      baseCheckAvailable: false,
    });
    expect(next.week.workouts.map(({ date }) => date)).toEqual([
      "2026-12-14",
      "2026-12-16",
      "2026-12-19",
    ]);
    expect(next.week.totalSeconds).toBe(first.week.totalSeconds);
    expect(first.week.start).toBe(monday);
    expect(evaluateLearnToRun(next, check(), finalDay).kind).toBe("hold");
    expect(evaluateLearnToRun(first, check(allComfortable, "easier"), finalDay).kind).toBe("hold");
  });

  it("counts both comfortable weeks around a confirmed travel miss, and offers a separate base review", () => {
    const second = preview(first, check(), finalDay);
    const third = preview(
      second,
      check({ ...allComfortable, completion: "travel_miss" }),
      second.week.workouts[2].date,
    );
    const fourth = preview(third, check(), third.week.workouts[2].date);
    expect(fourth).toMatchObject({
      history: ["comfortable", "travel_miss", "comfortable"],
      baseCheckAvailable: true,
    });
    expect(fourth.week).toMatchObject({ repetitions: 4, totalSeconds: 1320 });
    expect(decodeSavedLearnToRun(fourth)).toEqual(fourth);
    const afterTravel = preview(
      fourth,
      check({ ...allComfortable, completion: "travel_miss" }),
      fourth.week.workouts[2].date,
    );
    expect(afterTravel.baseCheckAvailable).toBe(false);
  });

  it("clears the old streak after a lapse and puts every new outing on its actual upcoming date", () => {
    const second = preview(first, check(), finalDay);
    const late = createDateOnly("2027-02-21");
    const restart = preview(second, check(), late);
    expect(restart.week.start).toBe(late);
    expect(restart.history).toEqual([]);
    expect(restart.baseCheckAvailable).toBe(false);
    expect(restart.week.workouts[0].date).toBe("2027-02-22");
  });

  it("preserves history when the review happens just before the following week's first scheduled outing", () => {
    const sunday = createDateOnly("2026-12-06");
    const p = opening(start, sunday);
    const next = preview(p, check(), createDateOnly("2026-12-14"));
    expect(next.week.workouts[0].date).toBe("2026-12-14");
    expect(next.history).toEqual(["comfortable"]);
    expect(learnToRunBaseHandoff(next).weeks).toEqual([
      { start: "2026-12-06", end: "2026-12-12", outcome: "comfortable_full" },
    ]);
    expect(decodeSavedLearnToRun(next)).toEqual(next);
  });

  it("offers fewer complete cycles after difficulty, including when the runner completed every outing", () => {
    const second = preview(first, check(), finalDay);
    const repeated = preview(second, check(difficult), second.week.workouts[2].date);
    expect(repeated.week.repetitions).toBe(4);
    expect(repeated.baseCheckAvailable).toBe(false);
    const easier = preview(second, check(difficult, "easier"), second.week.workouts[2].date);
    expect(easier.week).toMatchObject({
      runSeconds: 60,
      walkSeconds: 120,
      repetitions: 3,
      totalSeconds: 19 * 60,
    });
    expect(easier.baseCheckAvailable).toBe(false);
    expect(decodeSavedLearnToRun(easier)).toEqual(easier);
    const yetEasier = preview(
      easier,
      check({ ...allComfortable, repeatable: false }, "easier"),
      easier.week.workouts[2].date,
    );
    expect(yetEasier.week.repetitions).toBe(2);
    expect(
      evaluateLearnToRun(
        easier,
        check({ ...allComfortable, repeatable: false }),
        easier.week.workouts[2].date,
      ).kind,
    ).toBe("hold");
    const one = preview(yetEasier, check(difficult, "easier"), yetEasier.week.workouts[2].date);
    expect(one.week.repetitions).toBe(1);
    expect(
      evaluateLearnToRun(one, check(difficult, "easier"), one.week.workouts[2].date).kind,
    ).toBe("hold");
    expect(evaluateLearnToRun(one, check(difficult), one.week.workouts[2].date).kind).toBe("hold");
  });

  it("offers a repeat after a comfortable partial week without counting it or bridging the surrounding full weeks", () => {
    const second = preview(first, check(), finalDay);
    const partial = { ...allComfortable, completion: "incomplete" } as const;
    const third = preview(second, check(partial), second.week.workouts[2].date);
    expect(third.week.totalSeconds).toBe(first.week.totalSeconds);
    expect(third.week.repetitions).toBe(first.week.repetitions);
    expect(third.history).toEqual(["comfortable", "other"]);
    const fourth = preview(third, check(), third.week.workouts[2].date);
    expect(fourth.history).toEqual(["comfortable", "other", "comfortable"]);
    expect(fourth.baseCheckAvailable).toBe(false);
  });

  it("can ease a week when the runner reports cutting outings short because they were difficult", () => {
    const tried = { ...difficult, completion: "incomplete", repeatable: false } as const;
    const easier = preview(first, check(tried, "easier"), finalDay);
    expect(easier.week).toMatchObject({ repetitions: 3, totalSeconds: 19 * 60 });
    expect(easier.history).toEqual(["other"]);
    expect(
      evaluateLearnToRun(first, check({ ...tried, completion: "unknown" }, "easier"), finalDay)
        .kind,
    ).toBe("hold");
  });

  it("previews fresh dates only on an explicit restart after the last day and a new walking and symptom check", () => {
    const restart = {
      kind: "restart",
      completion: "none",
      comfortableWalking: true,
      safety: "clear",
    } as const;
    const sunday = createDateOnly("2026-12-13");
    for (const when of [monday, finalDay])
      expect(evaluateLearnToRun(first, restart, when).kind).toBe("hold");
    for (const update of [
      { comfortableWalking: null },
      { comfortableWalking: false },
      { safety: "unknown" },
      { safety: "concern" },
    ] as const) {
      expect(evaluateLearnToRun(first, { ...restart, ...update }, sunday).kind).toBe("hold");
    }
    expect(evaluateLearnToRun(null, restart, sunday).kind).toBe("hold");
    expect(isLearnToRunAction({ ...restart, completion: "unknown" })).toBe(false);
    expect(isLearnToRunAction({ ...restart, alreadyRan: true })).toBe(false);
    const next = preview(first, restart, sunday);
    expect(next.week.workouts.map(({ date }) => date)).toEqual([
      "2026-12-14",
      "2026-12-16",
      "2026-12-19",
    ]);
    expect(next).toMatchObject({ revision: 2, history: [], baseCheckAvailable: false });
    expect(decodeSavedLearnToRun(next)).toEqual(next);
  });

  it("keeps an eased rhythm and resets readiness evidence when all three outings were missed", () => {
    const easier = preview(first, check(difficult, "easier"), finalDay);
    const repeated = preview(easier, check(), easier.week.workouts[2].date);
    const ready = preview(repeated, check(), repeated.week.workouts[2].date);
    expect(ready.baseCheckAvailable).toBe(true);
    const restart = {
      kind: "restart",
      completion: "none",
      comfortableWalking: true,
      safety: "clear",
    } as const;
    const next = preview(ready, restart, createDateOnly("2027-01-12"));
    expect(next).toMatchObject({
      history: [],
      baseCheckAvailable: false,
      week: {
        start: "2027-01-12",
        repetitions: 3,
        runSeconds: 60,
        walkSeconds: 120,
        totalSeconds: 19 * 60,
      },
    });
    expect(next.week.workouts.map(({ date }) => date)).toEqual([
      "2027-01-13",
      "2027-01-16",
      "2027-01-18",
    ]);
    expect(ready.baseCheckAvailable).toBe(true);
    expect(decodeSavedLearnToRun(next)).toEqual(next);
  });

  it("holds on uncertainty or concerning symptoms and does not use mere completion as evidence of readiness", () => {
    const cases: Partial<LearnToRunFeedback>[] = [
      { feeling: "unknown" },
      { completion: "incomplete", repeatable: null },
      { repeatable: null },
      { completion: "unknown" },
      { completion: "none" },
      { safety: "unknown" },
      { safety: "concern" },
    ];
    for (const update of cases) {
      const feedback = { ...allComfortable, ...update };
      expect(evaluateLearnToRun(first, check(feedback), finalDay).kind).toBe("hold");
      expect(evaluateLearnToRun(first, check(feedback, "easier"), finalDay).kind).toBe("hold");
    }
    expect(
      evaluateLearnToRun(first, check({ ...difficult, safety: "concern" }), monday),
    ).toMatchObject({ kind: "hold", reason: /pause running/i });
  });
});

describe("the handoff from dated run/walk weeks into a first base week", () => {
  const friday = createDateOnly("2026-11-27");
  const days = ["friday", "sunday", "tuesday"] as const;
  const review = createDateOnly("2026-12-11");
  const first = opening({ ...start, days }, friday);
  const repeated = preview(first, check(), createDateOnly("2026-12-04"));
  const eligible = preview(repeated, check(), review);
  const nextMonday = createDateOnly("2026-12-14");

  function base(saved: SavedLearnToRun) {
    const { weeks, outings, mode } = learnToRunBaseHandoff(decodeSavedLearnToRun(saved));
    return evaluateFirstBaseWeek({
      weeks: weeks.map(week => week.outcome), outings, mode, longerDay: "sunday", ready: true, repeatable: true, safety: "clear",
    }, nextMonday);
  }

  it("carries both Friday–Thursday check-ins, the familiar interval block and the days that were prescribed", () => {
    const source = learnToRunBaseHandoff(eligible);
    expect(source.weeks).toEqual([
      { start: "2026-11-27", end: "2026-12-03", outcome: "comfortable_full" },
      { start: "2026-12-04", end: "2026-12-10", outcome: "comfortable_full" },
    ]);
    expect(isLearnToRunBaseHandoffWeeks(source.weeks)).toBe(true);
    expect(source.outings).toEqual(days.map(day => ({ day, minutes: 12 })));
    expect(source.mode).toEqual({ kind: "run_walk", runSeconds: 60, walkSeconds: 120 });
    expect(base(repeated)).toMatchObject({ kind: "hold", reason: "recent_history", qualifyingWeeks: 1 });
    expect(base(eligible)).toMatchObject({ kind: "preview", qualifyingWeeks: 2, week: {
      totalMinutes: 38, workouts: [
        { day: "tuesday", minutes: 12 }, { day: "friday", minutes: 12 }, { day: "sunday", minutes: 14 },
      ],
    } });
  });

  it("preserves the exact number of active seconds for custom intervals", () => {
    const custom = opening({ ...start, days, rhythm: { runSeconds: 47, walkSeconds: 41 } }, friday);
    const repeat = preview(custom, check(), createDateOnly("2026-12-04"));
    const result = base(preview(repeat, check(), review));
    expect(result.kind).toBe("preview");
    if (result.kind === "preview") {
      expect(result.week.workouts.map(outing => Math.round(outing.minutes * 60))).toEqual([352, 352, 472]);
      const lastOuting = result.week.workouts[2].date;
      const next = evaluateBaseWeekCheck(result.week, {
        choice: "build",
        results: result.week.workouts.map(({ date }) => ({ date, outcome: "comfortable" })),
        safety: "clear", repeatable: true,
      }, lastOuting);
      expect(next.kind).toBe("preview");
      if (next.kind === "preview") {
        const saved = decodeBaseWeekCheck(result.week, JSON.parse(JSON.stringify(next.check)));
        const seconds = saved.week.workouts.map(run => createDurationSeconds(Math.round(run.minutes * 60) + 600));
        expect(seconds).toEqual([952, 952, 1192]);
      }
    }
  });

  it("uses the last checked outing immediately and requires a fresh check after the current prescription", () => {
    expect(learnToRunHandoffIsCurrent(eligible, createDateOnly("2026-12-07"))).toBe(false);
    expect(learnToRunHandoffIsCurrent(eligible, createDateOnly("2026-12-08"))).toBe(true);
    expect(learnToRunHandoffIsCurrent(eligible, createDateOnly("2026-12-17"))).toBe(true);
    expect(learnToRunHandoffIsCurrent(eligible, createDateOnly("2026-12-18"))).toBe(false);
    expect(learnToRunHandoffIsCurrent(eligible, createDateOnly("2027-02-01"))).toBe(false);
  });

  it("preserves credited outcomes from an old save and starts recording exact dates at the next check", () => {
    const legacy = { ...repeated, version: "learn-to-run@1" };
    delete legacy.historyWeekStarts;
    const saved = decodeSavedLearnToRun(legacy);
    const next = preview(saved, check(), review);
    expect(base(next)).toMatchObject({ kind: "preview", qualifyingWeeks: 2 });
    expect(learnToRunBaseHandoff(next).weeks).toEqual([
      { start: null, end: null, outcome: "comfortable_full" },
      { start: "2026-12-04", end: "2026-12-10", outcome: "comfortable_full" },
    ]);
  });

  it("rejects duplicate, shifted or malformed credited windows on reload", () => {
    for (const historyWeekStarts of [[], ["2026-11-27", null], ["2026-11-27", "2026-12-03"],
      ["2026-11-20", "2026-12-04"], ["2026-11-27", "not a date"]]) {
      expect(() => decodeSavedLearnToRun({ ...eligible, historyWeekStarts })).toThrow();
    }
    expect(isLearnToRunBaseHandoffWeeks([{ start: friday, end: "2026-12-10", outcome: "comfortable_full" }])).toBe(false);
  });
});

describe("learn-to-run storage boundaries", () => {
  it("rejects extra fields, old formats, unsafe intervals, and sparse or non-weekday day values", () => {
    const valid = { kind: "start", input: start };
    expect(isLearnToRunAction(valid)).toBe(true);
    expect(isLearnToRunAction({ ...valid, id: 2 })).toBe(false);
    for (const update of [
      { rhythm: { runSeconds: 90, walkSeconds: 0 } },
      { days: Array(3) },
      { days: ["Tuesday"] },
      { safety: null },
      { recentRuns: 0 },
      { rhythm: { runSeconds: 1.2, walkSeconds: 15 } },
    ])
      expect(isLearnToRunAction({ kind: "start", input: { ...start, ...update } })).toBe(false);
    expect(isLearnToRunAction({ ...check(), choice: "advance" })).toBe(false);
  });

  it("decodes only reproducible workout dates and prescriptions, and bounded readiness evidence", () => {
    const p = opening();
    for (const patch of [
      { version: "future" },
      { revision: 0 },
      { history: ["comfortable"] },
      { baseCheckAvailable: true },
      { week: { ...p.week, totalSeconds: 100 } },
      { week: { ...p.week, repetitions: 3, totalSeconds: 1140 } },
      { week: { ...p.week, workouts: [...p.week.workouts].reverse() } },
      { history: Array(2), revision: 3 },
    ])
      expect(() => decodeSavedLearnToRun({ ...p, ...patch })).toThrow();
  });
});

it.each([null, { runSeconds: 90, walkSeconds: 60 }])("counts time separately from a changed rhythm with %j", rhythm => {
  let plan = opening({ ...start, rhythm });
  const { runSeconds, walkSeconds } = plan.week;
  const changed = check({ ...allComfortable, changedIntervals: [plan.week.workouts[0].date] });
  plan = preview(plan, changed, plan.week.workouts[2].date);
  expect(plan.history).toEqual(["other"]);
  expect(plan.week).toMatchObject({ runSeconds, walkSeconds });
  expect(evaluateLearnToRun(plan, changed, plan.week.workouts[2].date).kind).toBe("hold");
  plan = preview(plan, check(), plan.week.workouts[2].date);
  expect(plan.baseCheckAvailable).toBe(false);
  plan = preview(plan, check(), plan.week.workouts[2].date);
  expect(plan.baseCheckAvailable).toBe(true);
});
