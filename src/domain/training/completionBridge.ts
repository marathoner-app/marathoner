import {
  baseWeekEvidenceHold, previewBaseWeek, type BaseWeekCheckAction, type BaseWeekOpening,
  type BridgeChoice, type SavedBaseWeekCheck,
} from "./baseWeekCheck.js";
import type { DateOnly } from "./dates.js";
import type { Weekday } from "./types.js";

export const SECOND_DAY_TARGET_MINUTES = 30;
export const COMPLETION_LONG_MINUTES = 60;

export interface BridgeDayHistory {
  readonly day: Weekday;
  readonly lastComfortableMinutes: number | null;
  readonly easierMinutes: number;
  readonly suggestEasierWeek: boolean;
}

export interface BridgeLongCycle {
  readonly phase: "long" | "familiar";
  readonly familiarMinutes: number;
  readonly lastComfortableLongMinutes: number;
  readonly lastLongOutcome: "changed_rhythm" | "comfortable" | "difficult" | "travel_miss" | null;
}

export interface CompletionBridge {
  readonly longCycle: BridgeLongCycle | null;
  readonly easyDay: Weekday;
  readonly longerDay: Weekday;
  readonly days: readonly BridgeDayHistory[];
  /** Three new, comfortably completed increases across both growing days. */
  readonly suggestEasierWeek: boolean;
}

/** A scheduled 30-minute outing can be compared. Advancing still requires its dated comfortable report. */
export function completionBridge(
  week: BaseWeekOpening,
  selectedDay: Weekday | null,
  history: readonly BridgeDayHistory[],
  suggestEasierWeek: boolean,
  longCycle: BridgeLongCycle | null,
): CompletionBridge | null {
  const ordinary = week.workouts.filter((run) => !run.longer);
  // Keep the original qualifying weekday stable when the other outing also reaches its target.
  const anchor = ordinary.find((run) => run.day === selectedDay && run.minutes >= SECOND_DAY_TARGET_MINUTES)
    ?? ordinary.find((run) => run.usualMinutes >= SECOND_DAY_TARGET_MINUTES && run.minutes >= SECOND_DAY_TARGET_MINUTES);
  if (!anchor) return null;
  const easy = ordinary.find((run) => run.day !== anchor.day)!;
  return { easyDay: easy.day, longerDay: week.workouts.find((run) => run.longer)!.day, days: history, suggestEasierWeek, longCycle };
}

function bridgeDay(bridge: CompletionBridge, choice: BridgeChoice) {
  return choice === "build_bridge_easy" || choice === "ease_bridge_easy" ? bridge.easyDay : bridge.longerDay;
}

export function evaluateBridgeCheck(
  week: BaseWeekOpening, bridge: CompletionBridge | null, action: BaseWeekCheckAction,
  choice: BridgeChoice | "repeat", today: DateOnly,
): ReturnType<typeof previewBaseWeek> {
  const issue = baseWeekEvidenceHold(week, action, today);
  if (issue) return { kind: "hold", reason: issue };
  if (!bridge) return { kind: "hold", reason: "Review your current easy outings before building toward the marathon opening." };
  if (action.repeatable !== true) return { kind: "hold", reason: "Confirm that this base week feels manageable before accepting it." };

  const day = choice === "repeat" ? bridge.longerDay : bridgeDay(bridge, choice);
  const outing = week.workouts.find((run) => run.day === day)!;
  const history = bridge.days.find((item) => item.day === day)!;
  const exceptions = action.results.filter((result) => result.outcome !== "comfortable");
  const cycle = bridge.longCycle;
  if (exceptions.length && exceptions.every(row => row.outcome === "changed_rhythm")) {
    if (cycle?.phase === "long") {
      if (choice !== "return_bridge_familiar") return { kind: "hold", reason: "Keep the familiar week after your longer outing." };
      return previewBaseWeek(week, action, today, day, cycle.familiarMinutes);
    }
    if (choice === "repeat") return previewBaseWeek(week, action, today, day, outing.minutes);
  }
  if (choice === "start_bridge_familiar") {
    if (cycle || exceptions.length || !action.familiarMinutes || week.workouts.some(run =>
      run.minutes < (run.longer ? COMPLETION_LONG_MINUTES : SECOND_DAY_TARGET_MINUTES))) {
      return { kind: "hold", reason: "Confirm both easy outings and a comfortable hour before choosing a lighter week." };
    }
    return previewBaseWeek(week, action, today, day, action.familiarMinutes);
  }
  if (choice === "return_bridge_familiar") {
    if (cycle?.phase !== "long") return { kind: "hold", reason: "Review your scheduled longer outing first." };
    if (exceptions.some(({ date, outcome }) => date !== outing.date || (outcome !== "travel_miss" && outcome !== "difficult"))) {
      return { kind: "hold", reason: "Review the affected outings before scheduling your familiar week." };
    }
    if (exceptions[0]?.outcome === "difficult" && outing.minutes <= cycle.familiarMinutes) {
      return { kind: "hold", reason: "Your familiar longer outing felt unusually hard. Review your usual routine." };
    }
    return previewBaseWeek(week, action, today, day, cycle.familiarMinutes);
  }
  // When the runner held the long slot at its familiar time to build the easy day,
  // returning to the familiar slot needs no long-day change. Only the easy day eases.
  const canEaseEasyAlone = choice === "ease_bridge_easy" && cycle?.phase === "long" &&
    week.workouts.find((run) => run.longer)!.minutes === cycle.familiarMinutes;
  if (cycle?.phase === "long" && !canEaseEasyAlone) {
    return { kind: "hold", reason: "Schedule the familiar shorter outing on your usual longer day next week." };
  }
  if (cycle?.phase === "familiar" && week.workouts[2].date > "9999-12-17") {
    return { kind: "hold", reason: "These dates leave too little room for a longer turn and its following familiar week." };
  }
  if (choice === "repeat_bridge_long") {
    if (!cycle || exceptions.length) return { kind: "hold", reason: "Check in after a comfortable familiar week before repeating a longer turn." };
    return previewBaseWeek(week, action, today, day, cycle.lastComfortableLongMinutes);
  }
  if (choice === "repeat") {
    if (exceptions.length) {
      const missed = week.workouts.find((run) => run.date === exceptions[0].date)!;
      const familiar = bridge.days.find((item) => item.day === missed.day)!;
      if (exceptions.length !== 1 || exceptions[0].outcome !== "travel_miss" ||
          missed.minutes > (familiar.lastComfortableMinutes ?? missed.usualMinutes)) {
        return { kind: "hold", reason: "Review a familiar duration for the affected outing before choosing another week." };
      }
    }
    return previewBaseWeek(week, action, today, day, outing.minutes);
  }
  if (choice === "ease_bridge_easy" || choice === "ease_bridge_long") {
    if (exceptions.some(({ date, outcome }) => date !== outing.date || (outcome !== "travel_miss" && outcome !== "difficult"))) {
      return { kind: "hold", reason: "Review how the other outings felt before changing this one." };
    }
    if (cycle && choice === "ease_bridge_long") {
      return { kind: "hold", reason: "Keep the upcoming longer turn at your familiar duration or repeat the last comfortable longer turn." };
    }
    if (history.easierMinutes >= outing.minutes) {
      return { kind: "hold", reason: "This outing is already at its familiar duration." };
    }
    return previewBaseWeek(week, action, today, day, history.easierMinutes);
  }
  if (exceptions.length) return { kind: "hold", reason: "Report three comfortable outings before adding easy minutes." };
  if (bridge.suggestEasierWeek) return { kind: "hold", reason: "Choose a lighter week or hold your current week before adding more time." };
  if (outing.longer && week.workouts[2].date > "9999-12-17") {
    return { kind: "hold", reason: "These dates leave too little room for a longer turn and its following familiar week." };
  }
  if (outing.longer && cycle && cycle.lastLongOutcome !== "comfortable") {
    return { kind: "hold", reason: "Repeat the previous comfortable longer outing before extending it." };
  }
  const currentMinutes = outing.longer && cycle ? cycle.lastComfortableLongMinutes : outing.minutes;
  const target = outing.longer ? COMPLETION_LONG_MINUTES : SECOND_DAY_TARGET_MINUTES;
  if (currentMinutes >= target) return { kind: "hold", reason: "Your scheduled outing already covers this opening duration." };
  return previewBaseWeek(week, action, today, day, Math.min(target, currentMinutes + 2));
}

/** Keep the runner's longer and familiar slots alternating on their actual weekday. */
export function nextBridgeLongCycle(
  cycle: BridgeLongCycle | null, reviewed: BaseWeekOpening, check: SavedBaseWeekCheck,
  scheduledChoice: BaseWeekCheckAction["choice"] | undefined,
): BridgeLongCycle | null {
  const longer = reviewed.workouts.find((run) => run.longer)!;
  if (check.action.choice === "start_bridge_familiar") {
    return { phase: "familiar", familiarMinutes: check.action.familiarMinutes!,
      lastComfortableLongMinutes: COMPLETION_LONG_MINUTES, lastLongOutcome: "comfortable" };
  }
  if (check.action.choice === "resume") {
    return cycle ? { ...cycle, phase: "familiar", lastLongOutcome: null } : null;
  }
  if (!cycle) {
    if (check.action.choice !== "build_bridge_long") return null;
    return { phase: "long", familiarMinutes: longer.minutes, lastComfortableLongMinutes: longer.minutes, lastLongOutcome: null };
  }
  if (cycle.phase === "familiar") return { ...cycle, phase: "long" };
  // A replayed long-slot decision already passed the all-dates check.
  const outcome = check.action.results.find((run) => run.date === longer.date)!.outcome;
  if (outcome !== "changed_rhythm" && outcome !== "comfortable" && outcome !== "travel_miss" && outcome !== "difficult") {
    throw new Error("The longer outing's outcome needs review.");
  }
  // Holding the long slot at its familiar time to focus on an easy day does not
  // verify a missed longer workout, or erase a longer run completed earlier.
  const scheduledLongWorkout = scheduledChoice === "build_bridge_long" || scheduledChoice === "repeat_bridge_long";
  if (!scheduledLongWorkout && outcome === "comfortable") return { ...cycle, phase: "familiar" };
  return { ...cycle, phase: "familiar", lastLongOutcome: outcome,
    lastComfortableLongMinutes: outcome === "comfortable" ? longer.minutes : cycle.lastComfortableLongMinutes };
}
