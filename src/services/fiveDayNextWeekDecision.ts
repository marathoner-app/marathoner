import {
  fiveDayDecisionPace, isFiveDayNextWeekAnswers, isFiveDayNextWeekPreview,
  type FiveDayNextWeekAnswers, type FiveDayNextWeekChoice, type FiveDayNextWeekPreview,
} from "../domain/training/fiveDayNextWeek.js";
import { decodeFiveDayWeekEvidence, type FiveDayWeekEvidence } from "../domain/training/fiveDayWeekEvidence.js";

type ReviewedEvidence = FiveDayWeekEvidence & { readonly revision: number };

export interface SavedFiveDayNextWeek {
  readonly revision: number;
  readonly evidence: ReviewedEvidence;
  readonly answers: FiveDayNextWeekAnswers;
  readonly choice: FiveDayNextWeekChoice;
  readonly week: FiveDayNextWeekPreview;
}

export interface FiveDayNextWeekApproval {
  readonly reviewedDigest: string;
  readonly answers: FiveDayNextWeekAnswers;
  readonly choice: FiveDayNextWeekChoice;
}

function isChoice(value: unknown): value is FiveDayNextWeekChoice {
  return value === "repeat" || value === "increase";
}

export function isFiveDayNextWeekApproval(value: unknown): value is FiveDayNextWeekApproval {
  return value !== null && typeof value === "object" && Object.keys(value).length === 3
    && "reviewedDigest" in value && typeof value.reviewedDigest === "string" && /^[0-9a-f]{64}$/.test(value.reviewedDigest)
    && "answers" in value && isFiveDayNextWeekAnswers(value.answers) && "choice" in value && isChoice(value.choice);
}

export function decodeSavedFiveDayNextWeek(value: unknown): SavedFiveDayNextWeek {
  if (!value || typeof value !== "object" || !("revision" in value) || typeof value.revision !== "number" || !Number.isSafeInteger(value.revision) || value.revision < 1
    || !("evidence" in value) || !value.evidence || typeof value.evidence !== "object"
    || !("revision" in value.evidence) || typeof value.evidence.revision !== "number"
    || !Number.isSafeInteger(value.evidence.revision) || value.evidence.revision < 0
    || !("answers" in value) || !isFiveDayNextWeekAnswers(value.answers)
    || !("choice" in value) || !isChoice(value.choice)
    || !("week" in value) || !isFiveDayNextWeekPreview(value.week)) {
    throw new Error("The saved next week could not be read.");
  }
  const { revision, ...facts } = value.evidence;
  const evidence = { ...decodeFiveDayWeekEvidence(facts), revision };
  // Restore the approved v1 calendar rather than running future adaptation rules on historical evidence.
  const { week, choice, answers } = value;
  if ((value.revision > 1 && week.version !== "five-day-next-week@2") ||
    week.days.some(row => row.previousMiles !== (evidence.days.find(d => d.day === row.day)?.plannedMiles ?? 0)) ||
    week.sourceWeekStart !== evidence.weekStart || week.choice !== choice || week.previousTotalMiles !== evidence.plannedWeekMiles ||
    (evidence.elapsedMinutesPerMile === undefined && answers.elapsedMinutesForFourMiles !== undefined) ||
    week.optionalDays?.monday !== answers.optionalDays?.monday || week.optionalDays?.friday !== answers.optionalDays?.friday ||
    week.elapsedMinutesPerMile !== fiveDayDecisionPace(evidence, answers) ||
    (choice === "increase" && !week.days.some(day => day.miles > day.previousMiles && day.day === answers.growDay))) {
    throw new Error("The saved dates or distances differ from the approved week.");
  }
  return { revision: value.revision, evidence, answers: value.answers, choice: value.choice, week: value.week };
}
