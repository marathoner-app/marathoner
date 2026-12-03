import {
  baseWeekEvidenceHold, evaluateBaseWeekCheck, isBaseWeekCheckAction, isSecondDayChoice, previewBaseWeek,
  type BaseWeekCheckAction, type BaseWeekOpening, type SavedBaseWeekCheck,
} from "./baseWeekCheck.js";
import { isDateOnly, type DateOnly } from "./dates.js";
import type { Weekday } from "./types.js";

export const BASE_BLOCK_VERSION = "base-block@1";
export const BASE_SECOND_DAY_VERSION = "base-block@2";
export const SECOND_DAY_TARGET_MINUTES = 30;
const increasesBeforeRecovery = 3;
const minutesBeforeBalanceReview = 10;

/** Accepted decisions after the original v1 follow-up. The approved workouts can be reconstructed. */
export interface BaseBlockReview {
  readonly version: typeof BASE_BLOCK_VERSION | typeof BASE_SECOND_DAY_VERSION;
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
  readonly secondDay: Weekday | null;
  readonly secondDayTargetMinutes: typeof SECOND_DAY_TARGET_MINUTES | null;
  readonly easierSecondMinutes: number | null;
  readonly previousComfortableSecondPeak: number | null;
  readonly suggestEasierSecondWeek: boolean;
}

function reviewEntry(value: unknown): value is BaseBlockReview {
  if (!value || typeof value !== "object" || Array.isArray(value) || Object.keys(value).length !== 3) return false;
  return "version" in value && (value.version === BASE_BLOCK_VERSION || value.version === BASE_SECOND_DAY_VERSION) &&
    "reviewDate" in value && isDateOnly(value.reviewDate) && "action" in value && isBaseWeekCheckAction(value.action);
}

/** Adopt the second-day rules at the first new choice and keep that version on subsequent reports. */
export function baseBlockReview(state: BaseBlockState, action: BaseWeekCheckAction, reviewDate: DateOnly): BaseBlockReview {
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
  return function record(previous: number, next: number, completedComfortably: boolean) {
    if (completedComfortably) {
      comfortable.add(previous);
      if (previous > peak) {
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
    return { easier, peak, suggestEasier: gainsIfComfortable >= increasesBeforeRecovery };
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
  function advance(reviewedWeek: BaseWeekOpening, check: SavedBaseWeekCheck): BaseBlockState {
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
    return {
      reviews, reviewedWeek, lastCheck: check, week: check.week,
      easierMinutes: longHistory.easier, previousComfortablePeak: longHistory.peak,
      suggestEasierWeek: longHistory.suggestEasier, reviewOtherDays: longer.minutes >= baseline + minutesBeforeBalanceReview,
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
    reviews.push(value);
    state = advance(state.week, decision.check);
  }
  return state;
}
