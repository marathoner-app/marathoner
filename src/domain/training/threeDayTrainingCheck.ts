import { applyThreeDayDate, type ThreeDayDateAction } from "./threeDayDateChange.js";
import { isFourDayDateChange } from "./fourDayDateChange.js";
import { isDateOnly, type DateOnly } from "./dates.js";
import { compareThreeDayRemainingCalendar } from "./threeDayRemainingCalendar.js";
import {
  evaluateThreeDayCalendar, threeDayCommitments, type ThreeDayCalendarInput, type ThreeDayCalendarResult,
  type ThreeDayCalendarWeek, type ThreeDayCalendarWorkout,
} from "./threeDayCalendar.js";

const FIRST_CHECK_VERSION = "three-day-training-check@1";
export const THREE_DAY_CHECK_VERSION = "three-day-training-check@2";
const outcomes = ["finished", "changed_rhythm", "comfortable", "difficult", "partial", "travel_miss", "missed", "planned_skip", "unknown"] as const;
export type ThreeDayTrainingOutcome = typeof outcomes[number];
export interface ThreeDayTrainingReport {
  readonly week: number;
  readonly results: readonly { readonly date: DateOnly; readonly outcome: ThreeDayTrainingOutcome }[];
  readonly safety: "clear" | "concern" | "unknown";
  readonly recovered?: boolean;
}
export type ThreeDayTrainingAction =
  | ThreeDayDateAction
  | { readonly kind: "report"; readonly report: ThreeDayTrainingReport }
  | { readonly kind: "repeat" | "resume" | "remaining"; readonly week: number; readonly targetDate: DateOnly; readonly minutes: number };
export interface ThreeDayTrainingReview {
  readonly version: typeof THREE_DAY_CHECK_VERSION | typeof FIRST_CHECK_VERSION;
  readonly reviewDate: DateOnly;
  readonly action: ThreeDayTrainingAction;
}
export function isThreeDayTrainingVersion(value: unknown): value is ThreeDayTrainingReview["version"] {
  return value === FIRST_CHECK_VERSION || value === THREE_DAY_CHECK_VERSION;
}
export interface ThreeDayTrainingState {
  readonly reviews: readonly ThreeDayTrainingReview[];
  readonly reports: readonly ThreeDayTrainingReport[];
  readonly calendar: ThreeDayCalendarResult;
}
export interface ThreeDayTrainingPreview {
  readonly canSave: boolean;
  readonly completed: number;
  readonly unknown: number;
  readonly reason: string;
  readonly familiar: ThreeDayCalendarWorkout | null;
  readonly proposal: { readonly week: number; readonly date: DateOnly; readonly beforeMinutes: number;
    readonly minutes: number; readonly priorDate: DateOnly } | null;
  readonly resumption: { readonly week: number; readonly date: DateOnly; readonly beforeMinutes: number;
    readonly repeatMinutes: number; readonly stepMinutes: number; readonly repeatDate: DateOnly; readonly stepDate: DateOnly } | null;
}

function fields(value: unknown, names: readonly string[]): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value) &&
    Object.keys(value).length === names.length && names.every(name => Object.prototype.hasOwnProperty.call(value, name));
}
function trainingWeek(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 1 && value < 20;
}
function isReport(value: unknown): value is ThreeDayTrainingReport {
  const keys = ["week", "results", "safety"];
  if (value && typeof value === "object" && "recovered" in value) keys.push("recovered");
  return fields(value, keys) && (trainingWeek(value.week) || value.week === 20) &&
    (value.safety === "clear" || value.safety === "concern" || value.safety === "unknown") &&
    (!("recovered" in value) || typeof value.recovered === "boolean") &&
    Array.isArray(value.results) && value.results.length === 3 &&
    Array.from<unknown>(value.results).every(item => fields(item, ["date", "outcome"]) &&
      isDateOnly(item.date) && outcomes.some(outcome => outcome === item.outcome));
}
export function isThreeDayTrainingAction(value: unknown): value is ThreeDayTrainingAction {
  return (fields(value, ["kind", "version", "change"]) && value.kind === "date" && value.version === 1 && isFourDayDateChange(value.change)) ||
    (fields(value, ["kind", "report"]) && value.kind === "report" && isReport(value.report)) ||
    (fields(value, ["kind", "week", "targetDate", "minutes"]) &&
      (value.kind === "repeat" || value.kind === "resume" || value.kind === "remaining") && trainingWeek(value.week) &&
      isDateOnly(value.targetDate) && typeof value.minutes === "number" && Number.isSafeInteger(value.minutes) && value.minutes > 0);
}

const resultOn = (report: ThreeDayTrainingReport, run: ThreeDayCalendarWorkout) =>
  report.results.find(row => row.date === run.date)?.outcome;
const longRun = (week?: ThreeDayCalendarWeek) => week?.workouts.find(run => run.role === "long");
const reportOn = (state: ThreeDayTrainingState, week: number) => state.reports.find(report => report.week === week);

const adjustmentOn = (state: ThreeDayTrainingState, date?: DateOnly) =>
  state.reviews.map(review => review.action).find(action => "targetDate" in action && action.targetDate === date);
const allComfortable = (report?: ThreeDayTrainingReport) =>
  report?.safety === "clear" && report.results.every(row => row.outcome === "comfortable");

export function needsThreeDayRecoveryCheck(state: ThreeDayTrainingState, week: number, legacy = false) {
  const previous = reportOn(state, week - 1);
  const previousChange = adjustmentOn(state, longRun(state.calendar.weeks[week - 2])?.date);
  return state.calendar.weeks[week - 1]?.phase === "lighter" && previous?.safety === "clear" &&
    (previous.results.some(row => row.outcome === "difficult") || (allComfortable(previous) &&
      (previousChange?.kind === "repeat" || previousChange?.kind === "resume" || (!legacy && previousChange?.kind === "remaining"))));
}

function reportProblem(state: ThreeDayTrainingState, report: ThreeDayTrainingReport, today: DateOnly, legacy: boolean) {
  if (!isDateOnly(today) || !isReport(report)) return "Review the week, three dated outcomes and safety answer.";
  const week = state.calendar.weeks[report.week - 1];
  if (!week || !week.workouts.every(run => Boolean(resultOn(report, run)))) {
    return "Report one outcome for each of the three accepted workout dates.";
  }
  const race = week.workouts.find(run => run.role === "race");
  if (week.workouts.some(run => run !== race && resultOn(report, run) === "finished")) {
    return "Only the marathon can be marked finished.";
  }
  if (race && (today < race.date || !["finished", "partial", "missed"].includes(resultOn(report, race)!))) {
    return "After the event, record a finish, a partial race or a missed start.";
  }
  if (week.workouts.some(run => Boolean(run.skipped) !== (resultOn(report, run) === "planned_skip"))) {
    return "Only an approved skip can be left out of the required outings.";
  }
  if (today < week.startDate || report.results.some(row => row.date > today && row.outcome !== "unknown" && row.outcome !== "planned_skip")) {
    return "A future workout cannot count as a completed or missed outing.";
  }
  if (report.safety !== "concern" && today < week.workouts[2].date) {
    return `Review this week on or after the final outing on ${week.workouts[2].date}.`;
  }
  if (report.recovered !== undefined && !needsThreeDayRecoveryCheck(state, report.week, legacy)) {
    return "Use the recovery question in the lighter week after a difficult outing or a comfortably completed change to a longer outing.";
  }
  if (report.safety === "unknown" && report.results.every(row => row.outcome === "unknown")) {
    return "Add an outing outcome or a safety response. Unreported outings stay unknown.";
  }
  return null;
}

function sameReport(first: ThreeDayTrainingReport | undefined, second: ThreeDayTrainingReport) {
  return first?.week === second.week && first.safety === second.safety && first.recovered === second.recovered &&
    second.results.every(row => first.results.some(other => other.date === row.date && other.outcome === row.outcome));
}

/** Only a runner who confirms completing the full target has established that duration.
 * The base pair and the minutes merely scheduled in an unreported week cannot establish it here. */
function lastComfortableLong(state: ThreeDayTrainingState, beforeWeek: number) {
  for (let n = beforeWeek - 1; n >= 1; n--) {
    const week = state.calendar.weeks[n - 1];
    const run = longRun(week);
    const report = reportOn(state, n);
    if (week.phase === "building" && run && report?.safety === "clear" && resultOn(report, run) === "comfortable") return run;
  }
  return null;
}

// A planned skip supplies no evidence of effort. With a difficult longer
// outing, another hard completion still warrants reviewing recovery.
function supportsRecovery(week: ThreeDayCalendarWeek, report: ThreeDayTrainingReport) {
  const difficultLong = resultOn(report, longRun(week)!) === "difficult";
  const ordinary = week.workouts.filter(run => run.role !== "long" && !run.skipped);
  return ordinary.length > 0 && ordinary.every(run => resultOn(report, run) === "comfortable" ||
    (difficultLong && resultOn(report, run) === "difficult"));
}

/** A repeat revisits a proven duration. Only the first lighter-week review
 * after that repeat can offer the originally missed or difficult step again. */
function resumptionAfterRepeat(state: ThreeDayTrainingState, report: ThreeDayTrainingReport, today: DateOnly): ThreeDayTrainingPreview["resumption"] {
  const week = state.calendar.weeks[report.week - 1];
  const repeatWeek = state.calendar.weeks[report.week - 2];
  const repeated = longRun(repeatWeek);
  const repeat = adjustmentOn(state, repeated?.date);
  if (week.phase !== "lighter" || repeat?.kind !== "repeat" || !repeated?.minutes || repeatWeek.phase !== "building" ||
      !allComfortable(reportOn(state, repeatWeek.week)) || !allComfortable(report) || report.recovered !== true) return null;
  const sourceWeek = state.calendar.weeks[repeatWeek.week - 3];
  const prior = longRun(sourceWeek);
  const source = reportOn(state, sourceWeek.week);
  if (!prior?.minutes || source?.safety !== "clear" || !supportsRecovery(sourceWeek, source)) return null;
  // Travel offered the repeat directly. A difficult outing required a separate
  // recovery check on the intervening lighter week. Corrections still count.
  if (repeat.week === sourceWeek.week) {
    if (resultOn(source, prior) !== "travel_miss") return null;
    const lighter = reportOn(state, sourceWeek.week + 1);
    if (lighter && !allComfortable(lighter)) return null;
  } else {
    const lighter = reportOn(state, sourceWeek.week + 1);
    if (repeat.week !== sourceWeek.week + 1 || resultOn(source, prior) !== "difficult" ||
        !allComfortable(lighter) || lighter?.recovered !== true) return null;
  }
  const next = state.calendar.weeks[report.week];
  const target = longRun(next);
  if (next?.phase !== "building" || !target?.minutes || target.date <= today || adjustmentOn(state, target.date) ||
      reportOn(state, next.week)?.safety === "concern" || prior.minutes <= repeated.minutes || prior.minutes >= target.minutes) return null;
  return { week: next.week, date: target.date, beforeMinutes: target.minutes, repeatMinutes: repeated.minutes,
    stepMinutes: prior.minutes, repeatDate: repeated.date, stepDate: prior.date };
}

function evaluateReport(state: ThreeDayTrainingState, report: ThreeDayTrainingReport, today: DateOnly,
  legacy = false): ThreeDayTrainingPreview {
  const problem = reportProblem(state, report, today, legacy);
  const week = state.calendar.weeks[report.week - 1];
  const dated = isReport(report) && week ? week.workouts.map(run => {
    const rows = report.results.filter(row => row.date === run.date);
    return run.date <= today && rows.length === 1 ? rows[0].outcome : "unknown";
  }) : ["unknown", "unknown", "unknown"];
  const completed = dated.filter(outcome => outcome === "comfortable" || outcome === "difficult" ||
    outcome === "changed_rhythm" || outcome === "finished").length;
  const unknown = dated.filter(outcome => outcome === "unknown").length;
  const initial = { canSave: !problem && !sameReport(reportOn(state, report.week), report), completed, unknown,
    familiar: null, proposal: null, resumption: null };
  if (problem) return { ...initial, canSave: false, reason: problem };
  if (report.safety === "concern") return { ...initial, reason: "Pause running and follow up on the pain or unusual symptoms you reported before planning another outing." };
  if (report.safety !== "clear") return { ...initial, reason: "Confirm the safety check before considering a calendar change." };
  if (week.phase === "race") {
    const outcome = resultOn(report, week.workouts.find(run => run.role === "race")!);
    const message = outcome === "finished" ? "Marathon finished. Walk breaks count in full." :
      outcome === "partial" ? "Partial race recorded. The distance you covered counts." : "Missed start recorded. No make-up running.";
    return { ...initial, reason: message + " This closes the training block. No new plan starts." };
  }
  const run = longRun(week)!;
  const following = state.calendar.weeks[report.week];
  const familiar = following?.phase === "lighter" ? longRun(following) ?? null : null;
  const base = { ...initial, familiar };
  if (unknown) return { ...base, reason: "Some outings are unreported. You can fill them in later. Your calendar stays in place." };
  if (report.results.some(row => row.outcome === "difficult")) {
    return { ...base, reason: familiar
      ? `You completed the difficult outing. Keep the calendar unchanged and check how your recovery feels after the lighter outing on ${familiar.date}.`
      : "You completed the difficult outing. Review how you are recovering before increasing training." };
  }
  if (report.results.some(row => row.outcome === "changed_rhythm")) {
    return { ...base, reason: "The full outing counts. Keep your run/walk intervals and check how they feel before adding time." };
  }
  const ordinaryComfortable = supportsRecovery(week, report);
  const travel = week.phase === "building" && ordinaryComfortable && resultOn(report, run) === "travel_miss";
  const previous = state.calendar.weeks[report.week - 2];
  const previousLong = longRun(previous);
  const priorReport = reportOn(state, report.week - 1);
  const recovering = needsThreeDayRecoveryCheck(state, report.week, legacy);
  const previousChange = week.phase === "lighter" ? adjustmentOn(state, previousLong?.date) : undefined;
  if ((previousChange?.kind === "resume" || (!legacy && previousChange?.kind === "remaining")) && allComfortable(priorReport)) {
    if (!allComfortable(report) || report.recovered !== true) return { ...base, reason:
      "Training Check has not reassessed the later longer outings. Review the three lighter-week outings and confirm how you feel after them." };
    return { ...base, reason: "You completed the changed longer outing and its lighter week comfortably and feel back to usual. Reporting recovery alone does not change an outing." };
  }
  // Once a runner has begun this sequence, a travel miss or an old printed
  // target cannot start a second adjustment path around the paired check-ins.
  const resumed = state.reviews.find(({ action }) => action.kind === "resume")?.action;
  if (!legacy && resumed?.kind === "resume" && run.date >= resumed.targetDate) {
    if (week.phase === "taper" || state.calendar.weeks.some(w => w.phase === "taper" && w.startDate <= today)) return { ...base, reason: "There are no more building dates. Keep taper in place without adding missed minutes." };
    return { ...base, reason: completed === 3
      ? "All three prescribed outings count. Training Check has not reassessed later printed targets from this report alone. Review the remaining calendar for the next dated choice."
      : "Record what you ran and how it felt. Leave missed minutes off the schedule. Review your options for the remaining build before using the original targets." };
  }
  if (previousChange?.kind === "repeat" && allComfortable(priorReport)) {
    const next = state.calendar.weeks[report.week];
    const target = longRun(next);
    if (next?.phase === "building" && target) {
      if (target.date <= today) return { ...base, reason: `The next longer outing on ${target.date} is no longer in the future. Keep this as training history.` };
      if (reportOn(state, next.week)?.safety === "concern") return { ...base,
        reason: `You reported a safety concern in week ${next.week}. Pause running and follow up before changing the outing on ${target.date}.` };
      if (adjustmentOn(state, target.date)) return { ...base, reason: `You already approved a change for ${target.date}. The rest of the calendar remains in place.` };
    }
    if (!allComfortable(report)) return { ...base,
      reason: "You completed the repeat comfortably. Before considering another longer target, review the three lighter-week outings and how you feel now." };
    const resumption = resumptionAfterRepeat(state, report, today);
    if (resumption) return { ...base, resumption, reason: "All three outings in each week felt comfortable and you feel back to usual. You may retry the earlier prescribed duration or stay with the repeat you completed comfortably. Only the next longer outing would change." };
    if (report.recovered !== true) return { ...base, reason: "All three prescribed outings count. Training Check has not reassessed later longer outings. Confirm how you feel after the lighter week before considering a change." };
  }
  if (recovering && (report.recovered !== true || completed !== 3)) return { ...base,
    reason: "The earlier outing felt unusually difficult. Confirm that the lighter week felt comfortable and you feel back to usual before considering a change." };
  const recovered = recovering && previousLong && priorReport && resultOn(priorReport, previousLong) === "difficult" &&
    supportsRecovery(previous, priorReport);
  if (!travel && !recovered) {
    const repeatedDate = week.phase === "lighter" ? previousLong?.date : run.date;
    if (completed === 3 && adjustmentOn(state, repeatedDate)) {
      const nextBuilding = state.calendar.weeks.slice(report.week).find(w => w.phase === "building");
      return { ...base, reason: "All three prescribed outings count. " + (nextBuilding
        ? "Later longer outings still show their original targets. Training Check has not reassessed those targets after this change."
        : "No new longer target is being proposed. The taper and race date stay in place.") };
    }
    return { ...base, reason: completed === 3 ? "All three prescribed outings count. Keep the accepted calendar."
      : "Your reported outings are recorded individually. Keep the calendar with no make-up minutes." };
  }

  const sourceWeek = travel ? report.week : report.week - 1;
  const destination = state.calendar.weeks[sourceWeek + 1];
  const target = longRun(destination);
  if (!target || destination?.phase !== "building") return { ...base,
    reason: "There is no further building-week longer outing to change. Leave the taper and race where they are." };
  if (target.date <= today) return { ...base, reason: `The next longer date, ${target.date}, is no longer in the future. Keep this as training history.` };
  // A runner can flag pain before the final outing. Revisiting a prior report
  // must never authorize an old suggestion after a more recent concern.
  const targetReport = reportOn(state, destination.week);
  if (targetReport?.safety === "concern") return { ...base,
    reason: `You reported a safety concern in week ${destination.week}. Pause running and follow up before changing the outing on ${target.date}.` };
  // A late or corrected travel report must respect a newer lighter-week check-in.
  const later = reportOn(state, sourceWeek + 1);
  if (travel && later && (later.safety !== "clear" || later.results.some(row => row.outcome !== "comfortable"))) {
    return { ...base, reason: "The following lighter week needs a recovery review before considering a change." };
  }
  const prior = lastComfortableLong(state, sourceWeek);
  if (!prior || prior.minutes === null) return { ...base,
    reason: "No earlier building-week longer outing has been reported completed comfortably. There is no confirmed duration to repeat." };
  if (target.minutes === null || prior.minutes >= target.minutes) return { ...base,
    reason: `The longer outing on ${target.date} already asks for no more than your confirmed ${prior.minutes} minutes. No change is needed.` };
  if (adjustmentOn(state, target.date)) {
    return { ...base, reason: `You already approved a change for ${target.date}. That dated change is saved.` };
  }
  const hardDates = priorReport?.results.filter(row => row.outcome === "difficult").map(row => row.date) ?? [];
  return { ...base, reason: travel
    ? `Travel cost you the longer outing on ${run.date}. Your other required outings felt normal. Keep the familiar week. You may repeat your last comfortable longer outing on ${target.date}.`
    : `After the difficult outing${hardDates.length === 1 ? "" : "s"} on ${hardDates.join(" and ")}, you reported a comfortable lighter week and feeling back to usual. You may repeat your last comfortable longer outing on ${target.date}.`,
    proposal: { week: destination.week, date: target.date, beforeMinutes: target.minutes, minutes: prior.minutes, priorDate: prior.date } };
}

/** Reconstruct the available choice from saved evidence at the time of approval.
 * A remaining-calendar comparison can authorize only its first longer date. */
function validatedChange(state: ThreeDayTrainingState, input: ThreeDayCalendarInput,
  action: Extract<ThreeDayTrainingAction, { targetDate: DateOnly }>, reviewDate: DateOnly, legacy: boolean) {
  const report = reportOn(state, action.week);
  if (!report) throw new Error("Save the weekly report before accepting a change.");
  if (action.kind === "remaining") {
    const comparison = compareThreeDayRemainingCalendar(input, state, reviewDate, legacy);
    if (comparison.status !== "ready" || comparison.baseWeek.week !== action.week) return null;
    // In the original rehearsal this choice could follow only the first resumption.
    if (legacy && adjustmentOn(state, comparison.confirmed.date)?.kind !== "resume") return null;
    const next = comparison.slots[0];
    if (!next || (action.minutes !== comparison.confirmed.minutes && action.minutes !== next.stepMinutes)) return null;
    return { week: next.week, date: next.date, beforeMinutes: next.originalMinutes };
  }
  const { proposal, resumption } = evaluateReport(state, report, reviewDate, legacy);
  return action.kind === "repeat" && proposal?.minutes === action.minutes ? proposal :
    action.kind === "resume" && resumption && (action.minutes === resumption.repeatMinutes || action.minutes === resumption.stepMinutes) ? resumption : null;
}

function apply(state: ThreeDayTrainingState, input: ThreeDayCalendarInput, review: ThreeDayTrainingReview): ThreeDayTrainingState {
  const { action, reviewDate } = review;
  if (reportOn(state, 20) && (action.kind !== "report" || action.report.week !== 20)) {
    throw new Error("This training block is closed.");
  }
  const previous = state.reviews.at(-1);
  const legacy = review.version === FIRST_CHECK_VERSION;
  if (!isDateOnly(reviewDate) || (previous?.reviewDate ?? "") > reviewDate ||
      (legacy && previous?.version === THREE_DAY_CHECK_VERSION) || !isThreeDayTrainingAction(action)) {
    throw new Error("The dated Training Check does not match the saved history.");
  }
  const reviews = [...state.reviews, review];
  if (action.kind === "date") {
    if (legacy) throw new Error("Unsupported date change.");
    return { ...state, reviews, calendar: applyThreeDayDate(input, state, reviewDate, action.change) };
  }
  if (action.kind === "report") {
    const problem = reportProblem(state, action.report, reviewDate, legacy);
    if (problem) throw new Error(problem);
    if (sameReport(reportOn(state, action.report.week), action.report)) throw new Error("This check-in has already been saved.");
    return { ...state, reviews,
      reports: [...state.reports.filter(report => report.week !== action.report.week), action.report].sort((a, b) => a.week - b.week) };
  }
  const change = validatedChange(state, input, action, reviewDate, legacy);
  if (!change || change.date !== action.targetDate) {
    throw new Error("This change no longer matches the saved evidence and the next longer outing.");
  }
  const weeks = state.calendar.weeks.map(week => week.week !== change.week ? week : {
    ...week, totalMinutes: week.totalMinutes - change.beforeMinutes + action.minutes,
    workouts: week.workouts.map(run => run.date === change.date ? { ...run, minutes: action.minutes } : run),
  });
  return { ...state, reviews, calendar: { ...state.calendar, ...threeDayCommitments(input, weeks) } };
}

export function replayThreeDayTraining(input: ThreeDayCalendarInput, history: unknown): ThreeDayTrainingState {
  const calendar = evaluateThreeDayCalendar(input);
  if (calendar.status !== "fits" || !Array.isArray(history)) throw new Error("A dated, accepted three-day calendar is needed.");
  let state: ThreeDayTrainingState = { calendar, reports: [], reviews: [] };
  for (const item of history as unknown[]) {
    if (!fields(item, ["version", "reviewDate", "action"]) || !isThreeDayTrainingVersion(item.version) ||
        !isDateOnly(item.reviewDate) || !isThreeDayTrainingAction(item.action)) throw new Error("The saved Training Check needs review.");
    state = apply(state, input, { version: item.version, reviewDate: item.reviewDate, action: item.action });
  }
  return state;
}

// Both the Home prompt and the form must reopen an unanswered choice, even after the weekly report was saved.
export function nextThreeDayReview(input: ThreeDayCalendarInput, state: ThreeDayTrainingState, today: DateOnly) {
  if (reportOn(state, 20)) return undefined;
  const race = state.calendar.weeks[19];
  if (today >= race.workouts[2].date) return race;
  const remaining = compareThreeDayRemainingCalendar(input, state, today);
  if (remaining.status === "ready") return remaining.baseWeek;
  const pending = [...state.reports].reverse().find(report => {
    const preview = evaluateReport(state, report, today);
    return preview.proposal || preview.resumption;
  });
  if (pending) return state.calendar.weeks.find(week => week.week === pending.week);
  return state.calendar.weeks.find(week => !state.reports.some(r => r.week === week.week));
}

export function previewThreeDayTrainingCheck(input: ThreeDayCalendarInput, history: readonly ThreeDayTrainingReview[],
  report: ThreeDayTrainingReport, today: DateOnly) {
  return evaluateReport(replayThreeDayTraining(input, history), report, today);
}

export function applyThreeDayTrainingAction(input: ThreeDayCalendarInput, history: readonly ThreeDayTrainingReview[],
  action: ThreeDayTrainingAction, today: DateOnly) {
  const state = replayThreeDayTraining(input, history);
  return apply(state, input, { version: THREE_DAY_CHECK_VERSION, reviewDate: today, action }).reviews;
}
