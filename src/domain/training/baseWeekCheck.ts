import { canonicalJson } from "../materialCommands/contract.js";
import { isDateOnly, type DateOnly } from "./dates.js";
import type { FirstBaseWeek, FirstBaseWeekInput } from "./firstBaseWeek.js";
import { addDays } from "./rehearsalWeekCalendar.js";
import type { SavedReturnWeek } from "./returnWeek.js";

export const BASE_WEEK_CHECK_VERSION = "base-week-check@1";
export type BaseWeekOpening = Pick<FirstBaseWeek, "mode" | "workouts">;

const outcomes = ["comfortable", "difficult", "partial", "travel_miss", "missed", "unknown"] as const;
type Outcome = typeof outcomes[number];

export interface BaseWeekCheckAction {
  readonly results: readonly { readonly date: DateOnly; readonly outcome: Outcome }[];
  readonly safety: FirstBaseWeekInput["safety"];
  /** The runner's assessment of the targets in the option being previewed. */
  readonly repeatable: boolean | null;
  readonly choice: "repeat" | "build" | "ease";
}

export interface SavedBaseWeekCheck {
  readonly version: typeof BASE_WEEK_CHECK_VERSION;
  readonly reviewDate: DateOnly;
  readonly action: BaseWeekCheckAction;
  readonly week: BaseWeekOpening & { readonly totalMinutes: number };
}

type CheckDecision =
  | { readonly kind: "preview"; readonly check: SavedBaseWeekCheck }
  | { readonly kind: "hold"; readonly reason: string };

function hold(reason: string): CheckDecision {
  return { kind: "hold", reason };
}

function fields(value: unknown, keys: readonly string[]): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value) &&
    Object.keys(value).length === keys.length && keys.every((key) => Object.prototype.hasOwnProperty.call(value, key));
}

export function isBaseWeekCheckAction(value: unknown): value is BaseWeekCheckAction {
  if (!fields(value, ["results", "safety", "repeatable", "choice"])) return false;
  return Array.isArray(value.results) && value.results.length === 3 &&
    Array.from<unknown>(value.results).every((item) =>
      fields(item, ["date", "outcome"]) && isDateOnly(item.date) &&
      outcomes.some((outcome) => outcome === item.outcome)) &&
    (value.safety === "clear" || value.safety === "concern" || value.safety === "unknown") &&
    (value.repeatable === null || typeof value.repeatable === "boolean") &&
    (value.choice === "repeat" || value.choice === "build" || value.choice === "ease");
}

/** The accepted return block restores three comfortable 20-minute runs before the base week. */
export function returnBaseOpening(saved: Pick<SavedReturnWeek, "mode" | "week">): BaseWeekOpening {
  if (saved.week.kind !== "base") throw new Error("Accept a first base week before checking in.");
  return {
    mode: saved.mode,
    workouts: saved.week.workouts.map(({ date, day, minutes }) => ({
      date, day, minutes, usualMinutes: 20, longer: minutes === 22,
    })),
  };
}

export function evaluateBaseWeekCheck(
  opening: BaseWeekOpening,
  action: BaseWeekCheckAction,
  today: DateOnly,
  familiarLongerMinutes?: number,
): CheckDecision {
  if (!isDateOnly(today) || !isBaseWeekCheckAction(action)) {
    return hold("Review the three dates, outcomes and check-in answers.");
  }
  if (action.safety === "concern") {
    return hold("Pause running and follow up on the symptoms you reported before planning another week.");
  }
  if (action.safety === "unknown") {
    return hold("Check for pain or unusual symptoms before planning another outing.");
  }

  // Both entry points supply a decoded, chronologically ordered first base week.
  const { workouts } = opening;
  if (today < workouts[2].date) return hold("Check in on or after the last scheduled outing.");
  if (workouts[2].date > "9999-12-24") return hold("These dates leave too little room for another week.");
  if (today > addDays(workouts[0].date, 7)) {
    return hold("The following week has already started. Review your more recent outings in Runner Setup.");
  }
  const byDate = new Map(action.results.map(({ date, outcome }) => [date, outcome]));
  if (workouts.some((run) => !byDate.has(run.date))) {
    return hold("Report one outcome for each date in your saved base week.");
  }
  if (action.results.some(({ outcome }) => outcome === "unknown")) {
    return hold("Confirm what happened on each date. You can report a run you completed without a watch.");
  }

  const longer = workouts.find((run) => run.longer)!;
  const easierMinutes = familiarLongerMinutes ?? longer.usualMinutes;
  const longerOutcome = byDate.get(longer.date);
  const usualOutcomes = workouts.filter((run) => !run.longer).map((run) => byDate.get(run.date));
  const usualComfortable = usualOutcomes.every((outcome) => outcome === "comfortable");
  const oneUsualTravelMiss = usualOutcomes.includes("travel_miss") && usualOutcomes.includes("comfortable");
  if (!usualComfortable && !(oneUsualTravelMiss && longerOutcome === "comfortable")) {
    return hold("Review how your usual easy outings went in Runner Setup before choosing another base week.");
  }

  if (longerOutcome === "difficult" || longerOutcome === "travel_miss") {
    // At the original, familiar duration, travel alone can support resuming that same routine.
    const atFamiliarDuration = familiarLongerMinutes !== undefined && easierMinutes === longer.minutes;
    if (atFamiliarDuration && longerOutcome === "difficult") {
      return hold("Your familiar outing felt unusually hard. Review your usual routine before choosing another week.");
    }
    const supportedChoice = atFamiliarDuration ? "repeat" : "ease";
    if (action.choice !== supportedChoice) {
      return hold(`Return to the familiar ${easierMinutes} minutes on your chosen longer day if that feels manageable.`);
    }
  } else if (longerOutcome !== "comfortable") {
    return hold("Review how much of your longer outing felt manageable before choosing the next week.");
  }

  if (action.choice === "build" && !usualComfortable) {
    return hold("Keep the next week familiar. Report three comfortable outings before adding time.");
  }
  if (action.repeatable !== true) {
    return hold("Confirm that the easy durations you chose feel manageable before previewing this week.");
  }

  let longerMinutes = longer.minutes;
  if (action.choice === "ease") longerMinutes = easierMinutes;
  if (action.choice === "build") longerMinutes += 2;
  if (longerMinutes > 1_440) return hold("The longer outing already fills the available day.");

  const dated = workouts.map((run) => ({
    ...run, date: addDays(run.date, 7), minutes: run.longer ? longerMinutes : run.minutes,
  }));
  return {
    kind: "preview",
    check: {
      version: BASE_WEEK_CHECK_VERSION,
      reviewDate: today,
      action,
      week: {
        mode: opening.mode,
        workouts: dated,
        totalMinutes: dated.reduce((sum, run) => sum + run.minutes, 0),
      },
    },
  };
}

export function decodeBaseWeekCheck(opening: BaseWeekOpening, value: unknown): SavedBaseWeekCheck {
  if (!fields(value, ["version", "reviewDate", "action", "week"]) ||
    value.version !== BASE_WEEK_CHECK_VERSION || !isDateOnly(value.reviewDate) ||
    !isBaseWeekCheckAction(value.action)) {
    throw new Error("The saved base-week check-in or its version needs review.");
  }
  const decision = evaluateBaseWeekCheck(opening, value.action, value.reviewDate);
  if (decision.kind !== "preview" || canonicalJson(value.week) !== canonicalJson(decision.check.week)) {
    throw new Error("The saved week differs from the proposal supported by the check-in.");
  }
  return decision.check;
}
