import { isDateOnly, type DateOnly } from "./dates.js";
import { isFirstBaseRunningMode, type FirstBaseWeekInput } from "./firstBaseWeek.js";
import { isFourDayFitInput } from "./fourDayAccountPlan.js";
import type { FourDayFitInput } from "./fourDayFit.js";
import { recordedRhythm } from "./fourDayHistory.js";
import { calendarDays, patternIssue, rhythmEstablished, type FourDayFacts, type HistoryAnswer } from "./fourDayPersonal.js";
import { evaluateThreeDayCalendar, isFamiliarLongMinutes, THREE_DAY_CALENDAR_VERSION, type ThreeDayCalendarInput } from "./threeDayCalendar.js";
import type { SavedThreeDayCalendar } from "./threeDayCalendarAccount.js";
import { isFollowingWeek } from "./threeDayOpeningEvidence.js";
import { threeDayStartHold } from "./threeDayPersonalCalendar.js";

export interface FourToThreeStart {
  kind: "finish";
  digest: string;
  sourceRevision: number;
  fit: FourDayFitInput;
  history: HistoryAnswer[];
  unavailable: DateOnly[];
  raceDate: DateOnly;
  growingDay: "tuesday" | "thursday";
  cutoffMinutes: number | null;
  mode: FirstBaseWeekInput["mode"];
  longerDate: DateOnly;
  familiarLongMinutes: number;
  confirmed: boolean;
}

export function isFourToThreeStart(value: unknown): value is FourToThreeStart {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const v = value as Record<string, unknown>;
  return Object.keys(v).length === 13 && v.kind === "finish" && isFourDayFitInput(v.fit) &&
    typeof v.digest === "string" && /^[a-f0-9]{64}$/.test(v.digest) &&
    typeof v.sourceRevision === "number" && Number.isSafeInteger(v.sourceRevision) && v.sourceRevision >= 0 &&
    Array.isArray(v.history) && recordedRhythm(v.history) &&
    Array.isArray(v.unavailable) && v.unavailable.length <= 140 && Array.from(v.unavailable).every(isDateOnly) &&
    isDateOnly(v.raceDate) && (v.growingDay === "tuesday" || v.growingDay === "thursday") &&
    (v.cutoffMinutes === null || (typeof v.cutoffMinutes === "number" && Number.isInteger(v.cutoffMinutes) &&
      v.cutoffMinutes > 0 && v.cutoffMinutes <= 1440)) &&
    isFirstBaseRunningMode(v.mode) && isDateOnly(v.longerDate) && isFamiliarLongMinutes(v.familiarLongMinutes) &&
    v.confirmed === true;
}

// The runner confirms both weeks, including the two ordinary outings, in the
// chosen mode. Calendar availability and weekly miles cannot confirm a pair.
export function candidatePairs(facts: FourDayFacts, history: HistoryAnswer[]) {
  return facts.history.flatMap(({ date }, i) => {
    const next = facts.history[i + 1];
    if (!next || history[i] !== "usual" || !["usual", "recovery"].includes(history[i + 1])) return [];
    return isFollowingWeek(date, next.date) && next.date <= facts.today
      ? [{ longer: facts.history[i], lighter: next }] : [];
  });
}

export function compareFourToThree(facts: FourDayFacts, choice: FourToThreeStart) {
  const { fit, history, growingDay, raceDate, familiarLongMinutes, cutoffMinutes } = choice;
  const limits: ThreeDayCalendarInput["dayLimitsMinutes"] = {};
  calendarDays.forEach((day, i) => {
    const limit = fit.dayLimitsMinutes[i];
    if (day !== "saturday" && limit !== null) limits[day] = limit;
  });
  const input: ThreeDayCalendarInput = {
    earliestStartDate: fit.earliestStartDate > facts.today ? fit.earliestStartDate : facts.today,
    raceDate, longDay: "sunday", growingDay, fixedDay: growingDay === "tuesday" ? "thursday" : "tuesday",
    dayLimitsMinutes: limits, familiarLongMinutes, cutoffMinutes,
  };
  const calendar = evaluateThreeDayCalendar(input);
  const reasons = calendar.conflicts.map(conflict => conflict.message);
  const issue = facts.hold ?? patternIssue(facts);
  if (issue) reasons.push(issue);
  if (!rhythmEstablished(history) || !fit.weeklyRhythmConfirmed || fit.usualMiles.some(miles => miles <= 0)) {
    reasons.push("Review your four usual outings and recent Sundays first.");
  }
  if (new Date(raceDate + "T00:00:00Z").getUTCDay() !== 0) reasons.push("This comparison needs a Sunday race.");
  for (const week of calendar.weeks) {
    for (const run of week.workouts) {
      if (choice.unavailable.includes(run.date)) reasons.push("Week " + week.week + " falls on your unavailable date " + run.date + ".");
    }
  }
  const last = facts.history.at(-1);
  if (last && calendar.status === "fits") {
    const hold = threeDayStartHold(last.date, input, facts.today);
    if (hold) reasons.push(hold);
  }
  const pair = candidatePairs(facts, history).find(p => p.longer.date === choice.longerDate);
  const plan: SavedThreeDayCalendar | null = pair && !reasons.length && calendar.status === "fits" &&
    isFourToThreeStart(choice) && facts.digest === choice.digest ? {
      version: THREE_DAY_CALENDAR_VERSION, source: "fourDayRoutine", sourceRevision: choice.sourceRevision,
      revision: 1, input, mode: choice.mode, acceptedOn: facts.today,
      longerDate: pair.longer.date, lighterDate: pair.lighter.date,
    } : null;
  return { calendar, plan, reasons };
}
