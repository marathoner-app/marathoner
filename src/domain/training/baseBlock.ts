import {
  baseWeekEvidenceHold, evaluateBaseWeekCheck, isBaseWeekCheckAction, isBridgeChoice, isSecondDayChoice, previewBaseWeek,
  type BaseWeekCheckAction, type BaseWeekOpening, type SavedBaseWeekCheck,
} from "./baseWeekCheck.js";
import {
  completionBridge, evaluateBridgeCheck, nextBridgeLongCycle, SECOND_DAY_TARGET_MINUTES,
  type BridgeLongCycle, type CompletionBridge,
} from "./completionBridge.js";
import { isDateOnly, type DateOnly } from "./dates.js";
import type { Weekday } from "./types.js";

export { COMPLETION_LONG_MINUTES, SECOND_DAY_TARGET_MINUTES } from "./completionBridge.js";
export const BASE_BLOCK_VERSION = "base-block@1";
export const BASE_SECOND_DAY_VERSION = "base-block@2";
export const BASE_COMPLETION_BRIDGE_VERSION = "base-block@3";
const increasesBeforeRecovery = 3;
const minutesBeforeBalanceReview = 10;

/** Accepted decisions after the original v1 follow-up. The approved workouts can be reconstructed. */
export interface BaseBlockReview {
  readonly version: typeof BASE_BLOCK_VERSION | typeof BASE_SECOND_DAY_VERSION | typeof BASE_COMPLETION_BRIDGE_VERSION;
  readonly reviewDate: DateOnly;
  readonly action: BaseWeekCheckAction;
}

export interface BaseBlockState {
  readonly reviews: readonly BaseBlockReview[];
  readonly completionBridge: CompletionBridge | null;
  readonly reportedChecks: readonly { reviewedWeek: BaseWeekOpening; check: SavedBaseWeekCheck }[];
  readonly reviewedWeek: BaseWeekOpening;
  readonly lastCheck: SavedBaseWeekCheck;
  readonly week: SavedBaseWeekCheck["week"];
  readonly easierMinutes: number;
  readonly previousComfortablePeak: number;
  readonly suggestEasierWeek: boolean;
  readonly reviewOtherDays: boolean;
  readonly secondDay: Weekday | null;
  readonly secondDayTargetMinutes: typeof SECOND_DAY_TARGET_MINUTES | null;
  readonly easierSecondMinutes: number | null;
  readonly previousComfortableSecondPeak: number | null;
  readonly suggestEasierSecondWeek: boolean;
}

function reviewEntry(value: unknown): value is BaseBlockReview {
  if (!value || typeof value !== "object" || Array.isArray(value) || Object.keys(value).length !== 3) return false;
  return "version" in value && (value.version === BASE_BLOCK_VERSION || value.version === BASE_SECOND_DAY_VERSION || value.version === BASE_COMPLETION_BRIDGE_VERSION) &&
    "reviewDate" in value && isDateOnly(value.reviewDate) && "action" in value && isBaseWeekCheckAction(value.action);
}

/** A new choice opts into its rule version. Later holds replay under that same version. */
export function baseBlockReview(state: BaseBlockState, action: BaseWeekCheckAction, reviewDate: DateOnly): BaseBlockReview {
  if (isBridgeChoice(action.choice) || state.reviews.at(-1)?.version === BASE_COMPLETION_BRIDGE_VERSION) {
    return { version: BASE_COMPLETION_BRIDGE_VERSION, action, reviewDate };
  }
  const secondDayRules = isSecondDayChoice(action.choice) || state.reviews.at(-1)?.version === BASE_SECOND_DAY_VERSION;
  return { version: secondDayRules ? BASE_SECOND_DAY_VERSION : BASE_BLOCK_VERSION, action, reviewDate };
}

function chosenOuting(week: BaseWeekOpening) {
  return week.workouts.find((run) => run.longer)!;
}

function reviewSecondDay(
  state: BaseBlockState, action: BaseWeekCheckAction, today: DateOnly,
): ReturnType<typeof evaluateBaseWeekCheck> {
  const issue = baseWeekEvidenceHold(state.week, action, today);
  if (issue) return { kind: "hold", reason: issue };

  const choosingDay = action.choice === "build_second";
  const day = choosingDay ? action.secondDay : state.secondDay;
  const outing = state.week.workouts.find((run) => run.day === day && !run.longer);
  if (!outing || (choosingDay && (!state.reviewOtherDays || state.secondDay))) {
    return { kind: "hold", reason: "Choose one ordinary outing once your longer day has gained ten comfortable minutes." };
  }
  let minutes: number;
  if (action.choice === "ease_second") {
    const canEase = action.results.every(({ date, outcome }) => outcome === "comfortable" ||
      (date === outing.date && (outcome === "difficult" || outcome === "travel_miss")));
    if (!canEase) return { kind: "hold", reason: "Review how each of your three outings went before changing that day." };
    if (state.easierSecondMinutes === null || outing.minutes <= state.easierSecondMinutes) {
      return { kind: "hold", reason: "This outing is already at its familiar duration. Review your usual routine if it feels difficult." };
    }
    minutes = state.easierSecondMinutes;
  } else {
    if (action.results.some(({ outcome }) => outcome !== "comfortable")) {
      return { kind: "hold", reason: "Report three comfortable outings before extending an ordinary day." };
    }
    minutes = outing.minutes + 2;
    if (action.choice === "build_second_toward_30") {
      if (outing.minutes >= SECOND_DAY_TARGET_MINUTES) {
        return { kind: "hold", reason: "This outing already covers the 30-minute easy workout. You can keep this week." };
      }
      if (state.suggestEasierSecondWeek) {
        return { kind: "hold", reason: "Take a lighter week or repeat this weekday’s duration, then check how it felt before adding more time." };
      }
      minutes = Math.min(minutes, SECOND_DAY_TARGET_MINUTES);
    }
  }
  if (action.repeatable !== true) {
    return { kind: "hold", reason: "Confirm that the three easy durations in this option feel manageable." };
  }
  return previewBaseWeek(state.week, action, today, outing.day, minutes);
}

export function evaluateBaseBlockCheck(
  state: BaseBlockState,
  action: BaseWeekCheckAction,
  today: DateOnly,
): ReturnType<typeof evaluateBaseWeekCheck> {
  if (action?.choice === "resume") {
    const issue = baseWeekEvidenceHold(state.week, action, today);
    if (issue) return { kind: "hold", reason: issue };
    const missedDate = action.results.find(run => run.outcome === "travel_miss")?.date;
    const workouts = state.week.workouts.map(run => {
      if (run.date !== missedDate || run.longer) return run;
      const prior = state.completionBridge?.days.find(day => day.day === run.day)?.lastComfortableMinutes ??
        (run.day === state.secondDay ? state.easierSecondMinutes : null);
      return { ...run, minutes: Math.min(run.minutes, prior ?? run.usualMinutes) };
    });
    const familiar = state.completionBridge?.longCycle?.familiarMinutes ??
      (chosenOuting(state.week).date === missedDate ? state.easierMinutes : undefined);
    return evaluateBaseWeekCheck({ ...state.week, workouts }, action, today, familiar);
  }
  if (isBridgeChoice(action?.choice)) return evaluateBridgeCheck(state.week, state.completionBridge, action, action.choice, today);
  if (state.reviews.at(-1)?.version === BASE_COMPLETION_BRIDGE_VERSION) {
    if (action?.choice === "repeat") return evaluateBridgeCheck(state.week, state.completionBridge, action, "repeat", today);
    return { kind: "hold", reason: "Choose a base week that works toward your three-day opening." };
  }
  if (isSecondDayChoice(action?.choice)) {
    return reviewSecondDay(state, action, today);
  }
  const decision = evaluateBaseWeekCheck(state.week, action, today, state.easierMinutes);
  if (decision.kind === "hold") return decision;
  const second = state.week.workouts.find((run) => run.day === state.secondDay);
  if (second && state.easierSecondMinutes !== null &&
    action.results.some(({ date, outcome }) => date === second.date && outcome === "travel_miss") &&
    (action.choice !== "repeat" || second.minutes > state.easierSecondMinutes)) {
    return { kind: "hold", reason: `Resume your familiar ${state.easierSecondMinutes} minutes on ${second.day} after the missed outing.` };
  }
  if (action.choice === "build" && state.reviewOtherDays) {
    return { kind: "hold", reason: "Keep your longer day steady while you review which of your other outings has room to grow." };
  }
  if (action.choice === "build" && state.suggestEasierWeek) {
    return { kind: "hold", reason: "Choose a lighter week or repeat your current duration, then check how it felt before adding more time." };
  }
  if (action.choice === "ease" && chosenOuting(state.week).minutes === state.easierMinutes) {
    return { kind: "hold", reason: "You are already at your familiar duration. You can repeat this week or review your usual routine." };
  }
  return decision;
}

/** Keep each day's new peaks and lighter weeks independent of changes on the other days. */
function durationHistory(baseline: number) {
  const comfortable = new Set([baseline]);
  let peak = baseline;
  let increases = 0;
  let lastComfortableMinutes: number | null = null;
  return function record(previous: number, next: number, completedComfortably: boolean) {
    const newPeak = completedComfortably && previous > peak;
    if (completedComfortably) {
      lastComfortableMinutes = previous;
      comfortable.add(previous);
      if (newPeak) {
        increases++;
        peak = previous;
      }
    }
    if (next < previous || (next === previous && increases >= increasesBeforeRecovery)) increases = 0;
    let easier = baseline;
    for (const minutes of comfortable) {
      if (minutes < next && minutes > easier) easier = minutes;
    }
    // The form shows this suggestion only after the runner confirms the current target felt comfortable.
    const gainsIfComfortable = increases + Number(next > peak);
    return { easier, peak, lastComfortableMinutes, newPeak, suggestEasier: gainsIfComfortable >= increasesBeforeRecovery };
  };
}

/** The opening and v1 follow-up have already been decoded by their existing account reader. */
export function replayBaseBlock(
  opening: BaseWeekOpening,
  followUp: SavedBaseWeekCheck,
  rawReviews?: unknown,
): BaseBlockState {
  if (rawReviews !== undefined && !Array.isArray(rawReviews)) throw new Error("The saved base reviews need checking.");
  const reviews: BaseBlockReview[] = [];
  const baseline = chosenOuting(opening).usualMinutes;
  const histories = new Map(opening.workouts.map((run) => [run.day, durationHistory(run.usualMinutes)]));
  let goalDay: Weekday | null = null;
  let bridgeAnchor: Weekday | null = null;
  let bridgeGains = 0;
  let pendingGainDay: Weekday | null = null;
  let longCycle: BridgeLongCycle | null = null;
  const reportedChecks: { reviewedWeek: BaseWeekOpening; check: SavedBaseWeekCheck }[] = [];
  function advance(reviewedWeek: BaseWeekOpening, check: SavedBaseWeekCheck): BaseBlockState {
    reportedChecks.push({ reviewedWeek, check });
    const progressByDay = new Map(check.week.workouts.map((next) => {
      const previous = reviewedWeek.workouts.find((run) => run.day === next.day)!;
      const completedComfortably = check.action.results.some((run) => run.date === previous.date && run.outcome === "comfortable");
      const record = histories.get(next.day)!;
      return [next.day, record(previous.minutes, next.minutes, completedComfortably)];
    }));
    const longer = chosenOuting(check.week);
    const longHistory = progressByDay.get(longer.day)!;
    const extended = check.week.workouts.find((run) => !run.longer && run.minutes > run.usualMinutes);
    if (check.action.choice === "build_second_toward_30" && extended) goalDay = extended.day;
    const secondDay = goalDay ?? extended?.day ?? null;
    const secondHistory = secondDay && progressByDay.get(secondDay);
    const bridgeHistory = check.week.workouts.map(({ day }) => {
      const record = progressByDay.get(day)!;
      return { day, lastComfortableMinutes: record.lastComfortableMinutes, easierMinutes: record.easier, suggestEasierWeek: record.suggestEasier };
    });
    if (reviews.at(-1)?.version === BASE_COMPLETION_BRIDGE_VERSION) {
      if (pendingGainDay && progressByDay.get(pendingGainDay)!.newPeak) bridgeGains++;
      const choice = check.action.choice;
      // The planned familiar slot is part of the normal alternating rhythm.
      // An elective hold or reduction provides the pause after three new peaks.
      if (choice === "repeat" || choice === "repeat_bridge_long" || choice === "ease_bridge_long" || choice === "ease_bridge_easy") {
        bridgeGains = 0;
      }
      pendingGainDay = null;
      if (choice === "build_bridge_easy" || choice === "build_bridge_long") {
        const grown = check.week.workouts.find((next) => next.minutes > progressByDay.get(next.day)!.peak);
        pendingGainDay = grown?.day ?? null;
      }
      longCycle = nextBridgeLongCycle(longCycle, reviewedWeek, check, reportedChecks.at(-2)?.check.action.choice);
    }
    const bridge = completionBridge(check.week, bridgeAnchor ?? secondDay, bridgeHistory,
      bridgeGains + Number(pendingGainDay !== null) >= increasesBeforeRecovery, longCycle);
    return {
      reviews, reviewedWeek, lastCheck: check, week: check.week, completionBridge: bridge, reportedChecks,
      easierMinutes: longHistory.easier, previousComfortablePeak: longHistory.peak,
      suggestEasierWeek: longHistory.suggestEasier,
      reviewOtherDays: Math.round((longer.minutes - baseline) * 60) >= minutesBeforeBalanceReview * 60,
      secondDay, secondDayTargetMinutes: goalDay ? SECOND_DAY_TARGET_MINUTES : null,
      easierSecondMinutes: secondHistory?.easier ?? null, previousComfortableSecondPeak: secondHistory?.peak ?? null,
      suggestEasierSecondWeek: secondHistory?.suggestEasier ?? false,
    };
  }

  let state = advance(opening, followUp);
  for (const value of rawReviews ?? []) {
    if (!reviewEntry(value)) throw new Error("The saved base review or its version needs checking.");
    if (value.version !== baseBlockReview(state, value.action, value.reviewDate).version) {
      throw new Error("The saved base review uses the wrong rule version for this week.");
    }
    const decision = evaluateBaseBlockCheck(state, value.action, value.reviewDate);
    if (decision.kind === "hold") throw new Error(decision.reason);
    if (isBridgeChoice(value.action.choice) && !bridgeAnchor && state.completionBridge) {
      // Preserve the qualifying day even when its companion reaches 30 on this first choice.
      bridgeAnchor = state.week.workouts.find((run) => !run.longer && run.day !== state.completionBridge!.easyDay)!.day;
    }
    reviews.push(value);
    state = advance(state.week, decision.check);
  }
  return state;
}
