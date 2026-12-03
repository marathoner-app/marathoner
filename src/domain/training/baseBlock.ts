import {
  evaluateBaseWeekCheck, isBaseWeekCheckAction,
  type BaseWeekCheckAction, type BaseWeekOpening, type SavedBaseWeekCheck,
} from "./baseWeekCheck.js";
import { isDateOnly, type DateOnly } from "./dates.js";

export const BASE_BLOCK_VERSION = "base-block@1";
const increasesBeforeRecovery = 3;
const minutesBeforeBalanceReview = 10;

/** Accepted decisions after the original v1 follow-up. The approved workouts can be reconstructed. */
export interface BaseBlockReview {
  readonly version: typeof BASE_BLOCK_VERSION;
  readonly reviewDate: DateOnly;
  readonly action: BaseWeekCheckAction;
}

export interface BaseBlockState {
  readonly reviews: readonly BaseBlockReview[];
  readonly reviewedWeek: BaseWeekOpening;
  readonly lastCheck: SavedBaseWeekCheck;
  readonly week: SavedBaseWeekCheck["week"];
  readonly easierMinutes: number;
  readonly previousComfortablePeak: number;
  readonly suggestEasierWeek: boolean;
  readonly reviewOtherDays: boolean;
}

function reviewEntry(value: unknown): value is BaseBlockReview {
  if (!value || typeof value !== "object" || Array.isArray(value) || Object.keys(value).length !== 3) return false;
  return "version" in value && value.version === BASE_BLOCK_VERSION &&
    "reviewDate" in value && isDateOnly(value.reviewDate) && "action" in value && isBaseWeekCheckAction(value.action);
}

function chosenOuting(week: BaseWeekOpening) {
  return week.workouts.find((run) => run.longer)!;
}

export function evaluateBaseBlockCheck(
  state: BaseBlockState,
  action: BaseWeekCheckAction,
  today: DateOnly,
): ReturnType<typeof evaluateBaseWeekCheck> {
  const decision = evaluateBaseWeekCheck(state.week, action, today, state.easierMinutes);
  if (decision.kind === "hold") return decision;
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

/** The opening and v1 follow-up have already been decoded by their existing account reader. */
export function replayBaseBlock(
  opening: BaseWeekOpening,
  followUp: SavedBaseWeekCheck,
  rawReviews?: unknown,
): BaseBlockState {
  if (rawReviews !== undefined && !Array.isArray(rawReviews)) throw new Error("The saved base reviews need checking.");
  const reviews: BaseBlockReview[] = [];
  const baseline = chosenOuting(opening).usualMinutes;
  const comfortable = new Set([baseline]);
  let previousComfortablePeak = baseline;
  let increases = 0;

  function advance(reviewedWeek: BaseWeekOpening, check: SavedBaseWeekCheck): BaseBlockState {
    const previous = chosenOuting(reviewedWeek);
    const nextMinutes = chosenOuting(check.week).minutes;
    if (check.action.results.some((run) => run.date === previous.date && run.outcome === "comfortable")) {
      comfortable.add(previous.minutes);
      if (previous.minutes > previousComfortablePeak) {
        increases++;
        previousComfortablePeak = previous.minutes;
      }
    }
    if (nextMinutes < previous.minutes || (nextMinutes === previous.minutes && increases >= increasesBeforeRecovery)) {
      increases = 0;
    }
    let easierMinutes = baseline;
    for (const duration of comfortable) {
      if (duration < nextMinutes && duration > easierMinutes) easierMinutes = duration;
    }
    // The current target counts only if the runner reports completing it; the evaluator separately
    // checks every dated outcome before offering a duration.
    const gainsIfComfortable = increases + Number(nextMinutes > previousComfortablePeak);
    const reviewOtherDays = nextMinutes >= baseline + minutesBeforeBalanceReview;
    return {
      reviews, reviewedWeek, lastCheck: check, week: check.week, easierMinutes, previousComfortablePeak,
      suggestEasierWeek: gainsIfComfortable >= increasesBeforeRecovery, reviewOtherDays,
    };
  }

  let state = advance(opening, followUp);
  for (const value of rawReviews ?? []) {
    if (!reviewEntry(value)) throw new Error("The saved base review or its version needs checking.");
    const decision = evaluateBaseBlockCheck(state, value.action, value.reviewDate);
    if (decision.kind === "hold") throw new Error(decision.reason);
    reviews.push(value);
    state = advance(state.week, decision.check);
  }
  return state;
}
