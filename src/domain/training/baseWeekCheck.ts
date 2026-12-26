import { isFamiliarLongMinutes } from "./threeDayCalendar.js";
import { canonicalJson } from "../materialCommands/contract.js";
import { isDateOnly, type DateOnly } from "./dates.js";
import type { FirstBaseWeek, FirstBaseWeekInput } from "./firstBaseWeek.js";
import { addDays, isWeekday } from "./rehearsalWeekCalendar.js";
import type { SavedReturnWeek } from "./returnWeek.js";
import type { Weekday } from "./types.js";

export const BASE_WEEK_CHECK_VERSION = "base-week-check@1";
export type BaseWeekOpening = Pick<FirstBaseWeek, "mode" | "workouts">;

const outcomes = ["changed_rhythm", "comfortable", "difficult", "partial", "travel_miss", "missed", "unknown"] as const;
type Outcome = typeof outcomes[number];

export interface BaseWeekCheckAction {
  readonly results: readonly { readonly date: DateOnly; readonly outcome: Outcome }[];
  readonly safety: FirstBaseWeekInput["safety"];
  /** The runner's assessment of the targets in the option being previewed. */
  readonly repeatable: boolean | null;
  readonly choice: "resume" | "repeat" | "build" | "ease" | "build_second" | "ease_second" | "build_second_toward_30" | BridgeChoice;
  /** Only an initial extension of an ordinary outing requires a weekday choice. */
  readonly secondDay?: Weekday;
  readonly familiarMinutes?: number;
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

const bridgeChoices = ["start_bridge_familiar", "build_bridge_easy", "build_bridge_long", "ease_bridge_easy", "ease_bridge_long", "return_bridge_familiar", "repeat_bridge_long"] as const;
export type BridgeChoice = typeof bridgeChoices[number];

export function isBridgeChoice(choice: unknown): choice is BridgeChoice {
  return bridgeChoices.some((candidate) => candidate === choice);
}

export function isSecondDayChoice(choice: unknown) {
  return choice === "build_second" || choice === "build_second_toward_30" || choice === "ease_second";
}

export function isBaseWeekCheckAction(value: unknown): value is BaseWeekCheckAction {
  const keys = ["results", "safety", "repeatable", "choice"];
  if (value && typeof value === "object" && "choice" in value && value.choice === "build_second") keys.push("secondDay");
  if (value && typeof value === "object" && "choice" in value && value.choice === "start_bridge_familiar") {
    keys.push("familiarMinutes");
    if (!("familiarMinutes" in value) || !isFamiliarLongMinutes(value.familiarMinutes)) return false;
  }
  if (!fields(value, keys)) return false;
  return Array.isArray(value.results) && value.results.length === 3 &&
    Array.from<unknown>(value.results).every((item) =>
      fields(item, ["date", "outcome"]) && isDateOnly(item.date) &&
      outcomes.some((outcome) => outcome === item.outcome)) &&
    (value.safety === "clear" || value.safety === "concern" || value.safety === "unknown") &&
    (value.repeatable === null || typeof value.repeatable === "boolean") &&
    (value.choice === "resume" || value.choice === "repeat" || value.choice === "build" || value.choice === "ease" || isBridgeChoice(value.choice) ||
      (isSecondDayChoice(value.choice) && (value.choice !== "build_second" || isWeekday(value.secondDay))));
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

export function missedBaseCheckWindow(week: BaseWeekOpening, today: DateOnly) {
  return Date.parse(today) - Date.parse(week.workouts[0].date) > 7 * 86_400_000;
}

// Return blocks may start midweek. Keep the original offset from the first outing
// even when an approved restart leaves a gap between dated blocks.
export function baseCalendarStart(start: DateOnly, original: BaseWeekOpening, current: BaseWeekOpening) {
  const elapsed = Date.parse(current.workouts[0].date) - Date.parse(original.workouts[0].date);
  return addDays(start, elapsed / 86_400_000);
}

export function baseWeekEvidenceHold(
  opening: BaseWeekOpening,
  action: BaseWeekCheckAction,
  today: DateOnly,
): string | null {
  if (!isDateOnly(today) || !isBaseWeekCheckAction(action)) {
    return "Review the three dates, outcomes and check-in answers.";
  }
  if (action.safety === "concern") {
    return "Pause running and follow up on the symptoms you reported before planning another week.";
  }
  if (action.safety === "unknown") {
    return "Check for pain or unusual symptoms before planning another outing.";
  }

  // Both entry points supply a decoded, chronologically ordered first base week.
  const { workouts } = opening;
  if (today < workouts[2].date) return "Check in on or after the last scheduled outing.";
  if (workouts[2].date > "9999-12-24") return "These dates leave too little room for another week.";
  if (missedBaseCheckWindow(opening, today) !== (action.choice === "resume")) {
    return "Review the next available dates before scheduling another base week.";
  }
  if (action.results.some(row => row.outcome === "changed_rhythm")) {
    if (opening.mode.kind !== "run_walk") return "Review the outcomes for your continuous runs.";
    if (action.choice !== "repeat" && action.choice !== "return_bridge_familiar" && action.choice !== "resume") {
      return "Your full outings count. Repeat your usual intervals comfortably before adding time.";
    }
  }
  const byDate = new Map(action.results.map(({ date, outcome }) => [date, outcome]));
  if (workouts.some((run) => !byDate.has(run.date))) {
    return "Report one outcome for each date in your saved base week.";
  }
  if (action.results.some(({ outcome }) => outcome === "unknown")) {
    return "Confirm what happened on each date. You can report a run you completed without a watch.";
  }
  return null;
}

export function evaluateBaseWeekCheck(
  opening: BaseWeekOpening,
  action: BaseWeekCheckAction,
  today: DateOnly,
  familiarLongerMinutes?: number,
): CheckDecision {
  const issue = baseWeekEvidenceHold(opening, action, today);
  if (issue) return hold(issue);
  if (action.choice === "resume") {
    const comfortable = action.results.filter(row => row.outcome === "comfortable" || row.outcome === "changed_rhythm");
    const travel = action.results.filter(row => row.outcome === "travel_miss");
    if (comfortable.length < 2 || comfortable.length + travel.length !== 3 || !action.repeatable) {
      return hold("Check your recent training and recovery before repeating these outings.");
    }
    if (today > "9999-12-18") return hold("These dates leave too little room for another week.");
    const longer = opening.workouts.find(run => run.longer)!;
    const missed = opening.workouts.find(run => run.date === travel[0]?.date);
    // A missed extension isn't evidence for repeating that higher target.
    const nextMinutes = familiarLongerMinutes ?? (missed?.longer ? longer.usualMinutes : longer.minutes);
    return previewBaseWeek(opening, action, today, longer.day, Math.min(longer.minutes, nextMinutes));
  }
  if (isSecondDayChoice(action.choice) || isBridgeChoice(action.choice)) {
    return hold("Review your base-building progress before changing a second day.");
  }
  const { workouts } = opening;
  if (action.choice === "repeat" && action.repeatable &&
      action.results.some(row => row.outcome === "changed_rhythm") &&
      action.results.every(row => row.outcome === "comfortable" || row.outcome === "changed_rhythm")) {
    const longer = workouts.find(run => run.longer)!;
    return previewBaseWeek(opening, action, today, longer.day, longer.minutes);
  }
  const byDate = new Map(action.results.map(({ date, outcome }) => [date, outcome]));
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
  return previewBaseWeek(opening, action, today, longer.day, longerMinutes);
}

export function previewBaseWeek(
  opening: BaseWeekOpening, action: BaseWeekCheckAction, today: DateOnly, day: Weekday, minutes: number,
): CheckDecision {
  if (minutes > 1_440) return hold("The chosen outing already fills the available day.");
  const offset = action.choice === "resume"
    ? 7 * Math.ceil((Date.parse(today) - Date.parse(opening.workouts[0].date)) / (7 * 86_400_000))
    : 7;
  const dated = opening.workouts.map((run) => ({
    ...run, date: addDays(run.date, offset), minutes: run.day === day ? minutes : run.minutes,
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
