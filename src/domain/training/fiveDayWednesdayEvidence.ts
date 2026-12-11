import { isDateOnly, type DateOnly } from "./dates.js";
import type { SavedFiveDayAccountWeek } from "./fiveDayAccountWeek.js";
import {
  applyFiveDayWeekEvidence, finiteMiles, isOutingFeedbackEvidence, isRecordedOuting, summarizeFiveDayWeekEvidence,
  type FiveDayOutingEvidence, type FiveDayOutingMutation, type FiveDayOutingReport, type FiveDayWeekEvidence,
} from "./fiveDayWeekEvidence.js";
import { addDays } from "./rehearsalWeekCalendar.js";
import type { CompletedRun } from "./types.js";

// Keep the response and mutation format used by the original Wednesday review.
export {
  decodeFiveDayOutingReport as decodeFiveDayWednesdayReport,
  isFiveDayOutingMutation as isFiveDayWednesdayMutation,
} from "./fiveDayWeekEvidence.js";
export type FiveDayWednesdayMutation = FiveDayOutingMutation;
export type FiveDayWednesdayReport = FiveDayOutingReport;

export type FiveDayWednesdayEvidence =
  Pick<FiveDayWeekEvidence, "weekStart" | "plannedWeekMiles" | "actualMiles" | "optionalMiles" | "optionalRuns"> &
  Pick<FiveDayOutingEvidence, "candidates" | "creditedRunId" | "effort" | "recovery" | "status" | "needsReview" | "creditedFromTrack"> &
  { readonly wednesdayDate: DateOnly; readonly plannedWednesdayMiles: number; readonly plannedSundayMiles: number };

function approvedWednesday(plan: SavedFiveDayAccountWeek) {
  if (!plan.accepted) throw new Error("Approve the five-day practice week before checking Wednesday.");
  return addDays(plan.accepted.reviewedWeekStart, 2);
}

export function summarizeFiveDayWednesdayEvidence(
  plan: SavedFiveDayAccountWeek, runs: readonly CompletedRun[], report: FiveDayWednesdayReport | null,
): FiveDayWednesdayEvidence {
  const wednesdayDate = approvedWednesday(plan);
  const week = summarizeFiveDayWeekEvidence(plan, runs, report ? { [wednesdayDate]: report } : {});
  return wednesdayEvidenceFromWeek(week);
}

export function wednesdayEvidenceFromWeek(week: FiveDayWeekEvidence): FiveDayWednesdayEvidence {
  const wednesday = week.days.find(day => day.day === "wednesday")!;
  const sunday = week.days.find(day => day.day === "sunday")!;
  return {
    weekStart: week.weekStart, wednesdayDate: wednesday.date, plannedWednesdayMiles: wednesday.plannedMiles, plannedSundayMiles: sunday.plannedMiles,
    plannedWeekMiles: week.plannedWeekMiles, actualMiles: week.actualMiles, optionalMiles: week.optionalMiles, optionalRuns: week.optionalRuns,
    candidates: wednesday.candidates, creditedRunId: wednesday.creditedRunId, needsReview: wednesday.needsReview,
    ...(wednesday.creditedFromTrack ? { creditedFromTrack: true } : {}),
    effort: wednesday.effort, recovery: wednesday.recovery, status: wednesday.status,
  };
}

export function applyFiveDayWednesdayEvidence(
  plan: SavedFiveDayAccountWeek, runs: readonly CompletedRun[], current: FiveDayWednesdayReport | null,
  mutation: FiveDayWednesdayMutation,
): FiveDayWednesdayReport | null {
  const date = approvedWednesday(plan);
  const reports = applyFiveDayWeekEvidence(plan, runs, current ? { [date]: current } : {}, { ...mutation, date });
  return reports[date] ?? null;
}

function isEvidence(value: unknown): value is FiveDayWednesdayEvidence {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const record = value as Record<string, unknown>;
  if (!isDateOnly(record.weekStart) || !isDateOnly(record.wednesdayDate)
    || record.wednesdayDate !== addDays(record.weekStart, 2)
    || (record.plannedWeekMiles !== 24 && record.plannedWeekMiles !== 25)
    || record.plannedWednesdayMiles !== record.plannedWeekMiles - 21 || record.plannedSundayMiles !== 9
    || !finiteMiles(record.actualMiles) || !finiteMiles(record.optionalMiles) || record.optionalMiles > record.actualMiles
    || !Array.isArray(record.optionalRuns) || !record.optionalRuns.every(isRecordedOuting)) return false;
  return isOutingFeedbackEvidence(record, record.wednesdayDate);
}

export function decodeFiveDayWednesdayEvidence(value: unknown): FiveDayWednesdayEvidence {
  if (!isEvidence(value)) throw new Error("The Wednesday activity evidence could not be read.");
  return value;
}
