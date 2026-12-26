import { expect, it } from "vitest";
import { createDateOnly } from "./dates";
import { decodeUsualWeek, isRoutineChoice, routineOutings, routineProblem, routineStart, type RoutineReview } from "./usualWeek";

const start = createDateOnly("2026-12-07");
const runs = [{ day: "sunday" as const, meters: 4828 }];
const previous = { start, runs, revision: 1 };
const review: RoutineReview = { start, count: 1, weekly: 4828, longest: 4828, available: ["saturday", "sunday"],
  unit: "mile", hold: null, digest: "a".repeat(64), previous: null };

it("preserves a single weekly run after missing a check-in without backdating", () => {
  const next = routineStart(createDateOnly("2026-12-23"), previous);
  expect(routineOutings({ start: next, runs })).toEqual([{ date: "2026-12-27", kind: "run", meters: 4828 }]);
  expect(routineStart(start, previous)).toBe("2026-12-14");
  expect(routineStart(createDateOnly("2026-12-23"), { ...previous, runs: [{ day: "monday", meters: 500 }] })).toBe("2026-12-28");
});

it("requires confirmation and validates the day, volume and saved repeat", () => {
  const choice = { start, runs, digest: review.digest, comfortable: false, confirmed: true };
  expect(isRoutineChoice(choice)).toBe(true);
  expect(isRoutineChoice({ ...choice, confirmed: false })).toBe(false);
  expect(isRoutineChoice({ ...choice, runs: runs.concat(runs) })).toBe(false);
  expect(() => decodeUsualWeek({ ...previous, revision: 0 })).toThrow();
  expect(routineProblem(review, runs)).toBeNull();
  expect(routineProblem({ ...review, hold: "Pause" }, runs)).toBe("Pause");
  expect(routineProblem({ ...review, previous }, [{ day: "saturday", meters: 4828 }])).toMatch(/original/);
  expect(routineProblem(review, [{ day: "monday", meters: 3000 }])).toMatch(/distance/);
  expect(routineProblem(review, [{ day: "sunday", meters: 4829 }])).toMatch(/longest/);
  expect(routineProblem({ ...review, weekly: 4000 }, runs)).toMatch(/total/);
});
