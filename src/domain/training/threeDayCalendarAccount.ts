import type { BaseBlockState } from "./baseBlock.js";
import { isDateOnly, type DateOnly } from "./dates.js";
import { firstBaseWeekStart, isFirstBaseRunningMode, type FirstBaseWeekInput } from "./firstBaseWeek.js";
import { addDays, weekdays } from "./rehearsalWeekCalendar.js";
import {
  evaluateThreeDayCalendar, isThreeDayCalendarInput, THREE_DAY_CALENDAR_VERSION, type ThreeDayCalendarInput,
} from "./threeDayCalendar.js";
import { latestOpeningPair, summarizeOpeningWeek } from "./threeDayOpeningEvidence.js";
import {
  applyThreeDayTrainingAction, replayThreeDayTraining, type ThreeDayTrainingAction, type ThreeDayTrainingReview,
} from "./threeDayTrainingCheck.js";

export type ThreeDaySource = "firstBaseWeek" | "trainingFirstBaseWeek" | "returnWeek" | "trainingReturnWeek";

export function isThreeDaySource(value: unknown): value is ThreeDaySource {
  return value === "firstBaseWeek" || value === "trainingFirstBaseWeek" || value === "returnWeek" || value === "trainingReturnWeek";
}

export interface SavedThreeDayCalendar {
  readonly revision: number;
  readonly version: typeof THREE_DAY_CALENDAR_VERSION;
  readonly acceptedOn: DateOnly;
  readonly source: ThreeDaySource | "fourDayRoutine";
  readonly sourceRevision: number;
  readonly longerDate: DateOnly;
  readonly lighterDate: DateOnly;
  readonly mode: FirstBaseWeekInput["mode"];
  readonly input: ThreeDayCalendarInput;
  readonly trainingChecks?: readonly ThreeDayTrainingReview[];
}

function afterBaseWeek(block: BaseBlockState) {
  return firstBaseWeekStart(addDays(block.week.workouts[2].date, 1));
}

export function earliestThreeDayCalendarStart(block: BaseBlockState, today: DateOnly) {
  const afterBase = afterBaseWeek(block);
  return today > afterBase ? today : afterBase;
}

function checkRhythm(mode: SavedThreeDayCalendar["mode"], action: ThreeDayTrainingAction) {
  if (mode.kind !== "run_walk" && action.kind === "report" &&
      action.report.results.some(row => row.outcome === "changed_rhythm")) {
    throw new Error("Review your continuous running schedule.");
  }
}

export function decodeSavedThreeDayCalendar(value: unknown): SavedThreeDayCalendar {
  if (!value || typeof value !== "object") throw new Error("The saved race calendar is unreadable.");
  const record = value as Record<string, unknown>;
  const hasHistory = "trainingChecks" in record;
  if (Object.keys(record).length !== (hasHistory ? 10 : 9) || record.version !== THREE_DAY_CALENDAR_VERSION ||
      !isDateOnly(record.acceptedOn) || (record.source !== "fourDayRoutine" && !isThreeDaySource(record.source)) ||
      typeof record.sourceRevision !== "number" || !Number.isSafeInteger(record.sourceRevision) || record.sourceRevision < (record.source === "fourDayRoutine" ? 0 : 1) ||
      !isDateOnly(record.longerDate) || !isDateOnly(record.lighterDate) ||
      Date.parse(record.lighterDate) - Date.parse(record.longerDate) !== 7 * 86_400_000 ||
      record.lighterDate > record.acceptedOn || !isFirstBaseRunningMode(record.mode) ||
      !isThreeDayCalendarInput(record.input) || record.input.earliestStartDate < record.acceptedOn ||
      weekdays[new Date(record.longerDate).getUTCDay()] !== record.input.longDay ||
      evaluateThreeDayCalendar(record.input).status !== "fits") {
    throw new Error("The saved race calendar needs review.");
  }
  const acceptedOn = record.acceptedOn;
  let trainingChecks: readonly ThreeDayTrainingReview[] | undefined;
  if (hasHistory) {
    if (!Array.isArray(record.trainingChecks) || !record.trainingChecks.length ||
        record.revision !== record.trainingChecks.length + 1) {
      throw new Error("The saved race calendar check-ins need review.");
    }
    trainingChecks = replayThreeDayTraining(record.input, record.trainingChecks).reviews;
    for (const check of trainingChecks) checkRhythm(record.mode, check.action);
    if (trainingChecks.some(check => check.reviewDate < acceptedOn)) {
      throw new Error("The training check-in predates the accepted race calendar.");
    }
  } else if (record.revision !== 1) {
    throw new Error("The saved race calendar revision needs review.");
  }
  return { revision: (trainingChecks?.length ?? 0) + 1, version: THREE_DAY_CALENDAR_VERSION, acceptedOn: record.acceptedOn,
    source: record.source, sourceRevision: record.sourceRevision, longerDate: record.longerDate,
    lighterDate: record.lighterDate, mode: record.mode, input: record.input, ...(trainingChecks && { trainingChecks }) };
}

/** One comfortable pair establishes familiarity. A later travel miss alone does not erase it. */
function reviewOpening(block: BaseBlockState, familiarMinutes: number, today: DateOnly) {
  const weeks = block.reportedChecks.map(({ reviewedWeek, check }) =>
    summarizeOpeningWeek(reviewedWeek, check.action.results, familiarMinutes));
  const pair = latestOpeningPair(weeks);
  const latest = weeks.at(-1);
  if (!pair || pair.lighter.date > today) {
    return { hold: "Save a comfortable longer week and its following lighter week before accepting." };
  }
  const action = block.lastCheck.action;
  const travelOnly = latest?.comfortableCount === 2 && action.results.some(report => report.outcome === "travel_miss");
  if (block.lastCheck.reviewDate > today || action.safety !== "clear" || action.repeatable !== true ||
      (latest?.comfortableCount !== 3 && !travelOnly)) {
    return { hold: "Your earlier opening pair is still recorded. Check in on comfort and recovery before accepting." };
  }
  if (today >= afterBaseWeek(block)) {
    return { hold: "Your displayed base week has passed. Check in on your current training before accepting." };
  }
  return { pair };
}

export function threeDayAcceptanceHold(block: BaseBlockState, familiarMinutes: number, today: DateOnly): string | null {
  return reviewOpening(block, familiarMinutes, today).hold ?? null;
}

/** Use only confirmed, saved check-ins. Unsaved form responses can inform comparison but cannot establish readiness here. */
export function acceptThreeDayCalendar(
  input: ThreeDayCalendarInput, source: ThreeDaySource, sourceRevision: number, block: BaseBlockState, today: DateOnly,
): SavedThreeDayCalendar {
  const bridge = block.completionBridge;
  if (!bridge || bridge.longerDay !== input.longDay ||
      ![input.fixedDay, input.growingDay].every(day => block.week.workouts.some(run => !run.longer && run.day === day)) ||
      (bridge.longCycle && Math.round(input.familiarLongMinutes * 60) !== Math.round(bridge.longCycle.familiarMinutes * 60))) {
    throw new Error("Review the calendar with your saved three weekdays and familiar lighter outing.");
  }
  if (input.earliestStartDate !== earliestThreeDayCalendarStart(block, today)) {
    throw new Error("The available starting date changed. Reopen the race calendar.");
  }
  if (evaluateThreeDayCalendar(input).status !== "fits") {
    throw new Error("Choose a race date and check the full schedule against your available time before accepting.");
  }
  const { pair, hold } = reviewOpening(block, input.familiarLongMinutes, today);
  if (!pair) throw new Error(hold);
  return { revision: 1, version: THREE_DAY_CALENDAR_VERSION, input, source, sourceRevision, acceptedOn: today,
    longerDate: pair.longer.date, lighterDate: pair.lighter.date, mode: block.week.mode };
}

/** The original acceptance stays immutable. Each dated check or approved change advances one revision. */
export function applyThreeDayCalendarCheck(saved: SavedThreeDayCalendar, action: ThreeDayTrainingAction, today: DateOnly): SavedThreeDayCalendar {
  if (today < saved.acceptedOn) throw new Error("The check-in cannot predate the calendar acceptance.");
  checkRhythm(saved.mode, action);
  const trainingChecks = applyThreeDayTrainingAction(saved.input, saved.trainingChecks ?? [], action, today);
  return { ...saved, revision: saved.revision + 1, trainingChecks };
}
