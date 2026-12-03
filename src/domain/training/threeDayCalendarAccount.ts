import type { BaseBlockState } from "./baseBlock.js";
import { isDateOnly, type DateOnly } from "./dates.js";
import { firstBaseWeekStart, isFirstBaseRunningMode, type FirstBaseWeekInput } from "./firstBaseWeek.js";
import { addDays, weekdays } from "./rehearsalWeekCalendar.js";
import {
  evaluateThreeDayCalendar, isThreeDayCalendarInput, THREE_DAY_CALENDAR_VERSION, type ThreeDayCalendarInput,
} from "./threeDayCalendar.js";
import { latestOpeningPair, summarizeOpeningWeek } from "./threeDayOpeningEvidence.js";

export type ThreeDaySource = "firstBaseWeek" | "returnWeek";

export interface SavedThreeDayCalendar {
  readonly revision: 1;
  readonly version: typeof THREE_DAY_CALENDAR_VERSION;
  readonly acceptedOn: DateOnly;
  readonly source: ThreeDaySource;
  readonly sourceRevision: number;
  readonly longerDate: DateOnly;
  readonly lighterDate: DateOnly;
  readonly mode: FirstBaseWeekInput["mode"];
  readonly input: ThreeDayCalendarInput;
}

export function earliestThreeDayCalendarStart(block: BaseBlockState, today: DateOnly) {
  const afterBase = firstBaseWeekStart(addDays(block.week.workouts[2].date, 1));
  return today > afterBase ? today : afterBase;
}

export function decodeSavedThreeDayCalendar(value: unknown): SavedThreeDayCalendar {
  if (!value || typeof value !== "object") throw new Error("The saved race calendar is unreadable.");
  const record = value as Record<string, unknown>;
  if (Object.keys(record).length !== 9 || record.revision !== 1 || record.version !== THREE_DAY_CALENDAR_VERSION ||
      !isDateOnly(record.acceptedOn) || (record.source !== "firstBaseWeek" && record.source !== "returnWeek") ||
      typeof record.sourceRevision !== "number" || !Number.isSafeInteger(record.sourceRevision) || record.sourceRevision < 1 ||
      !isDateOnly(record.longerDate) || !isDateOnly(record.lighterDate) ||
      Date.parse(record.lighterDate) - Date.parse(record.longerDate) !== 7 * 86_400_000 ||
      record.lighterDate > record.acceptedOn || !isFirstBaseRunningMode(record.mode) ||
      !isThreeDayCalendarInput(record.input) || record.input.earliestStartDate < record.acceptedOn ||
      weekdays[new Date(record.longerDate).getUTCDay()] !== record.input.longDay ||
      evaluateThreeDayCalendar(record.input).status !== "fits") {
    throw new Error("The saved race calendar needs review.");
  }
  return { revision: 1, version: THREE_DAY_CALENDAR_VERSION, acceptedOn: record.acceptedOn,
    source: record.source, sourceRevision: record.sourceRevision, longerDate: record.longerDate,
    lighterDate: record.lighterDate, mode: record.mode, input: record.input };
}

function openingEvidence(block: BaseBlockState, familiarMinutes: number) {
  const weeks = block.reportedChecks.map(({ reviewedWeek, check }) =>
    summarizeOpeningWeek(reviewedWeek, check.action.results, familiarMinutes));
  return { pair: latestOpeningPair(weeks), latest: weeks.at(-1) };
}

export function threeDayAcceptanceHold(block: BaseBlockState, familiarMinutes: number, today: DateOnly): string | null {
  const { pair, latest } = openingEvidence(block, familiarMinutes);
  if (!pair || pair.lighter.date > today) return "Save a comfortable longer week and its following lighter week before accepting.";
  const action = block.lastCheck.action;
  const travelOnly = latest?.comfortableCount === 2 && action.results.some(report => report.outcome === "travel_miss");
  if (block.lastCheck.reviewDate > today || action.safety !== "clear" || action.repeatable !== true ||
      (latest?.comfortableCount !== 3 && !travelOnly)) {
    return "Your earlier opening pair is still recorded. Check in on comfort and recovery before accepting.";
  }
  const endOfBaseWeek = firstBaseWeekStart(addDays(block.week.workouts[2].date, 1));
  if (today >= endOfBaseWeek) return "Your displayed base week has passed. Check in on your current training before accepting.";
  return null;
}

/** Use only confirmed, saved check-ins. Unsaved form responses can inform comparison but cannot establish readiness here. */
export function acceptThreeDayCalendar(
  input: ThreeDayCalendarInput, source: ThreeDaySource, sourceRevision: number, block: BaseBlockState, today: DateOnly,
): SavedThreeDayCalendar {
  const bridge = block.completionBridge;
  if (!bridge || bridge.longerDay !== input.longDay ||
      ![input.fixedDay, input.growingDay].every(day => block.week.workouts.some(run => !run.longer && run.day === day)) ||
      (bridge.longCycle && input.familiarLongMinutes !== bridge.longCycle.familiarMinutes)) {
    throw new Error("Review the calendar with your saved three weekdays and familiar lighter outing.");
  }
  if (input.earliestStartDate !== earliestThreeDayCalendarStart(block, today)) {
    throw new Error("The available starting date changed. Reopen the race calendar.");
  }
  if (evaluateThreeDayCalendar(input).status !== "fits") {
    throw new Error("Choose a race date and check the full schedule against your available time before accepting.");
  }
  const hold = threeDayAcceptanceHold(block, input.familiarLongMinutes, today);
  if (hold) throw new Error(hold);
  const { pair } = openingEvidence(block, input.familiarLongMinutes);
  if (!pair) throw new Error("The saved opening pair could not be confirmed.");
  return { revision: 1, version: THREE_DAY_CALENDAR_VERSION, input, source, sourceRevision, acceptedOn: today,
    longerDate: pair.longer.date, lighterDate: pair.lighter.date, mode: block.week.mode };
}
