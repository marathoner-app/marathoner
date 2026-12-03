import {
  BASE_BLOCK_VERSION, evaluateBaseBlockCheck, replayBaseBlock, type BaseBlockReview,
} from "./baseBlock.js";
import {
  decodeBaseWeekCheck, evaluateBaseWeekCheck, type BaseWeekCheckAction,
  type BaseWeekOpening, type SavedBaseWeekCheck,
} from "./baseWeekCheck.js";
import type { DateOnly } from "./dates.js";

export interface SavedBaseProgress {
  readonly followUp?: SavedBaseWeekCheck;
  readonly baseReviews?: readonly BaseBlockReview[];
}

export function savedBaseBlock(opening: BaseWeekOpening, saved: SavedBaseProgress) {
  return saved.followUp ? replayBaseBlock(opening, saved.followUp, saved.baseReviews) : undefined;
}

/** The opening schedule and first accepted follow-up remain readable in their original format. */
export function reviewBaseProgress(
  opening: BaseWeekOpening, saved: SavedBaseProgress, check: BaseWeekCheckAction, today: DateOnly,
): { kind: "preview"; progress: SavedBaseProgress } | { kind: "hold"; reason: string } {
  if (!saved.followUp) {
    const decision = evaluateBaseWeekCheck(opening, check, today);
    return decision.kind === "hold" ? decision : { kind: "preview", progress: { followUp: decision.check } };
  }
  const state = replayBaseBlock(opening, saved.followUp, saved.baseReviews);
  const decision = evaluateBaseBlockCheck(state, check, today);
  if (decision.kind === "hold") return decision;
  return {
    kind: "preview",
    progress: {
      followUp: saved.followUp,
      baseReviews: [...state.reviews, { version: BASE_BLOCK_VERSION, reviewDate: today, action: check }],
    },
  };
}

export function decodeBaseProgress(opening: BaseWeekOpening, record: Record<string, unknown>): SavedBaseProgress {
  if (!("followUp" in record)) {
    if ("baseReviews" in record) throw new Error("The base week history is missing its first check-in.");
    return {};
  }
  const followUp = decodeBaseWeekCheck(opening, record.followUp);
  if (!("baseReviews" in record)) return { followUp };
  if (!Array.isArray(record.baseReviews) || !record.baseReviews.length) {
    throw new Error("The saved base week history needs review.");
  }
  const state = replayBaseBlock(opening, followUp, record.baseReviews);
  return { followUp, baseReviews: state.reviews };
}
