import { isMarathonOutcome, type MarathonOutcome, type RaceResultDecision } from "./marathonResult.js";
import { isPaceContext, pickupReference, savedPacing, validPacingToday, type PaceContext } from "./fiveDayPacing.js";
import { plannedSkipNotes } from "./developmentWeekIds.js";
import { fiveDayHold, fiveDaySchedule, validateDateChange, type FiveDayHold } from "./fiveDayAdjustments.js";
import { isFourDayDateChange, type FourDayDateChange as DateChange } from "./fourDayDateChange.js";
import { isDateOnly, type DateOnly } from "./dates.js";
import { buildFiveDayMarathonCalendar, fiveDayWeekPhase } from "./fiveDayMarathonCalendar.js";
import { evaluateFiveDayMarathonFit } from "./fiveDayMarathonFit.js";
import { fiveDayEffortDraft } from "./fiveDayTrainingCheck.js";
import { addDays, isWeekday } from "./rehearsalWeekCalendar.js";
import { validWeeks, type RecentWeek } from "./fourDayHistory.js";
import type { FourRuns } from "./fourDayCalendar.js";
import type { Weekday } from "./types.js";
import { createDistanceMeters, milesToMeters } from "./units.js";

export const fiveDayVersion = "personal-five-day-marathon@1";
export interface RaceComparison {
  raceDate: DateOnly;
  weekly: number;
  easy: number;
  long: number;
  weeklyLongRun: boolean;
  spacing: boolean;
  raceAvailable: boolean;
  pace: number | null;
  limits: Partial<Record<Weekday, number>>;
  unavailable: DateOnly[];
}

export interface ReviewFacts {
  start: DateOnly;
  targets: { day: Weekday; miles: number }[];
  completed: number;
  difficultDates?: DateOnly[];
  pickupEvidence?: "verified" | "hard_tuesday";
  actualMiles: number;
  optionalMiles: number;
  blocked: string | null;
  available: Weekday[];
  longDay: Weekday | null;
  weeklyMeters: number;
  longestMeters: number;
  pace: number | null;
  digest: string;
}

export interface PickupFeedback {
  version: 1;
  feel: "controlled" | "hard" | "easy" | "partial";
  repeatable: boolean | null;
  approved?: 2 | 5;
}

export interface WeekReport {
  kind: "report";
  hold?: FiveDayHold;
  pickup?: PickupFeedback;
  intro?: { version: 1 };
  pacing?: PaceContext;
  week: number;
  feel: "comfortable" | "hard" | "concern";
  repeatable: boolean;
  digest: string;
}

export type FiveDayRaceAction = WeekReport |
  (RaceResultDecision & { digest: string }) |
  { kind: "date"; change: DateChange; digest: string } |
  { kind: "accept"; comparison: RaceComparison; comfortable: true; digest: string } |
  { kind: "choice"; pickups: boolean; digest: string };

export interface FourToFiveStart {
  kind: "split";
  comparison: RaceComparison;
  usualMiles: FourRuns;
  history: string[];
  weeks?: RecentWeek[];
  earliestStartDate: DateOnly;
  sourceRevision: number;
  digest: string;
}

export interface SavedFiveDayRace {
  version: typeof fiveDayVersion;
  revision: number;
  accepted: Extract<FiveDayRaceAction, { kind: "accept" }> | FourToFiveStart;
  reports: WeekReport[];
  raceOutcome?: MarathonOutcome;
  dateChanges?: DateChange[];
  pickups: boolean | null;
}

export interface RaceReview {
  plan: SavedFiveDayRace | null;
  facts: ReviewFacts;
}

function fields<Key extends string>(input: unknown, keys: Key[]): input is Record<Key, unknown> {
  return !!input && typeof input === "object" && !Array.isArray(input) &&
    Object.keys(input).length === keys.length && keys.every(key => Object.prototype.hasOwnProperty.call(input, key));
}

function positive(n: unknown) {
  return typeof n === "number" && Number.isFinite(n) && n > 0;
}

function isComparison(input: unknown): input is RaceComparison {
  return fields(input, ["raceDate", "weekly", "easy", "long", "weeklyLongRun", "spacing", "raceAvailable", "pace", "limits", "unavailable"]) &&
    isDateOnly(input.raceDate) && positive(input.weekly) && positive(input.easy) && positive(input.long) &&
    typeof input.weeklyLongRun === "boolean" && typeof input.spacing === "boolean" && typeof input.raceAvailable === "boolean" &&
    (input.pace === null || positive(input.pace)) && !!input.limits && typeof input.limits === "object" && !Array.isArray(input.limits) &&
    Object.entries(input.limits).every(([day, limit]) => isWeekday(day) && Number.isInteger(limit) && limit >= 0 && limit <= 1440) &&
    Array.isArray(input.unavailable) && input.unavailable.length <= 140 && input.unavailable.every(isDateOnly);
}

export function isFourToFiveStart(value: unknown): value is FourToFiveStart {
  const hasWeeks = Boolean(value && typeof value === "object" && "weeks" in value);
  return fields(value, ["kind", "comparison", "usualMiles", "history", "earliestStartDate", "sourceRevision", "digest",
    ...(hasWeeks ? ["weeks"] as const : [])]) && (!hasWeeks || validWeeks(value.weeks)) &&
    value.kind === "split" && isComparison(value.comparison) && isDateOnly(value.earliestStartDate) &&
    Array.isArray(value.usualMiles) && value.usualMiles.length === 4 && Array.from(value.usualMiles).every(positive) &&
    Array.isArray(value.history) && value.history.length === 4 &&
    Array.from(value.history).every(answer => ["usual", "recovery", "travel"].includes(answer)) &&
    typeof value.sourceRevision === "number" && Number.isSafeInteger(value.sourceRevision) && value.sourceRevision >= 0 &&
    typeof value.digest === "string" && /^[a-f0-9]{64}$/.test(value.digest);
}

function isPickupFeedback(value: unknown): value is PickupFeedback {
  if (!value || typeof value !== "object" ||
      !fields(value, ["version", "feel", "repeatable", ...("approved" in value ? ["approved"] as const : [])]) ||
      value.version !== 1 || ("approved" in value && value.approved !== 2 && value.approved !== 5)) return false;
  if (value.feel === "easy" || value.feel === "partial") return value.repeatable === null && !("approved" in value);
  return (value.feel === "controlled" || value.feel === "hard") &&
    (typeof value.repeatable === "boolean" || value.repeatable === null);
}

export function isRaceAction(value: unknown): value is FiveDayRaceAction {
  if (!value || typeof value !== "object" || !("digest" in value) || typeof value.digest !== "string" ||
      !/^[a-f0-9]{64}$/.test(value.digest)) return false;
  if ("kind" in value && value.kind === "raceResult") {
    return fields(value, ["kind", "raceDate", "outcome", "digest"]) &&
      isDateOnly(value.raceDate) && isMarathonOutcome(value.outcome);
  }
  if ("kind" in value && value.kind === "accept") {
    if (!fields(value, ["kind", "comparison", "comfortable", "digest"])) return false;
    return value.kind === "accept" && value.comfortable === true && isComparison(value.comparison);
  }
  if ("kind" in value && value.kind === "choice") return fields(value, ["kind", "pickups", "digest"]) && typeof value.pickups === "boolean";
  if ("kind" in value && value.kind === "date") return fields(value, ["kind", "change", "digest"]) && isFourDayDateChange(value.change);
  if ("hold" in value && (!fields(value.hold, ["version", "miles"]) || value.hold.version !== 1 ||
    !Array.isArray(value.hold.miles) || value.hold.miles.length !== 5 || !Array.from(value.hold.miles).every(positive))) return false;
  if ("pacing" in value && !isPaceContext(value.pacing)) return false;
  if ("intro" in value && (!fields(value.intro, ["version"]) || value.intro.version !== 1 ||
      "hold" in value || "pickup" in value)) return false;
  if ("pickup" in value && (!isPickupFeedback(value.pickup) || ("hold" in value && value.pickup.approved))) return false;
  return fields(value, ["kind", "week", "feel", "repeatable", "digest", ...("hold" in value ? ["hold"] as const : []),
    ...("pacing" in value ? ["pacing"] as const : []), ...("intro" in value ? ["intro"] as const : []), ...("pickup" in value ? ["pickup"] as const : [])]) && value.kind === "report" &&
    typeof value.week === "number" && Number.isInteger(value.week) && value.week >= 1 && value.week <= 19 &&
    typeof value.repeatable === "boolean" && (value.feel === "comfortable" || value.feel === "hard" || value.feel === "concern");
}

export function decodeRace(value: unknown): SavedFiveDayRace {
  const edited = !!value && typeof value === "object" && "dateChanges" in value;
  const changes = edited ? value.dateChanges : [];
  const closed = !!value && typeof value === "object" && "raceOutcome" in value;
  if (closed && !isMarathonOutcome(value.raceOutcome)) throw new Error("Invalid race result.");
  if (!Array.isArray(changes) || changes.length > 76 || !changes.every(isFourDayDateChange) ||
      !fields(value, ["version", "revision", "accepted", "reports", "pickups", ...(closed ? ["raceOutcome"] as const : []), ...(edited ? ["dateChanges"] as const : [])]) || value.version !== fiveDayVersion ||
      !(isFourToFiveStart(value.accepted) || (isRaceAction(value.accepted) && value.accepted.kind === "accept")) ||
      !buildFiveDayMarathonCalendar(value.accepted.comparison.raceDate) ||
      !Array.isArray(value.reports) || !value.reports.every((r, i) => isRaceAction(r) && r.kind === "report" && r.week === i + 1) ||
      !(value.pickups === null || typeof value.pickups === "boolean" && value.reports.length > 0) ||
      value.revision !== 1 + value.reports.length + Number(value.pickups !== null) + changes.length + Number(closed)) throw new Error("Invalid five-day race record.");
  const plan: SavedFiveDayRace = { version: value.version, revision: value.revision, accepted: value.accepted, reports: value.reports, pickups: value.pickups };
  if (closed && isMarathonOutcome(value.raceOutcome)) plan.raceOutcome = value.raceOutcome;
  for (const change of changes) {
    validateDateChange(plan, change);
    plan.dateChanges = [...(plan.dateChanges ?? []), change];
  }
  for (const report of plan.reports) {
    if (report.intro && !canIntroduce({ ...plan, reports: plan.reports.slice(0, report.week - 1) }, report)) {
      throw new Error("Invalid pickup introduction.");
    }
    if (report.pickup && (!reviewFirstPickups(plan, report.week) ||
        (report.pickup.approved && !buildPair(report.week)) ||
        (report.pickup.approved && report.pickup.approved !== pickupStep(report)))) throw new Error("Invalid pickup review.");
    if (!report.hold) continue;
    // A later skip may have removed a run that was originally held.
    const before = { ...plan, reports: plan.reports.slice(0, report.week - 1) };
    const target = fiveDaySchedule(before)[report.week];
    const expected = fiveDayHold({ ...before, dateChanges: changes.filter(c => c.date < target.startDate) }, report.week);
    if ((report.feel !== "hard" && !splitRepeat(before, report)) || !expected || !report.hold.miles.every((m, i) =>
      m === expected.decision.miles[i] || (target.runs[i].skipped && m === target.runs[i].miles))) throw new Error("Invalid five-day hold.");
  }
  return plan;
}

export function compareFiveDayRace(facts: ReviewFacts, input: RaceComparison, today: DateOnly) {
  const calendar = buildFiveDayMarathonCalendar(input.raceDate);
  if (!calendar) return { calendar, reasons: ["This version supports Sunday races. A different race day needs another schedule."] };
  const start = addDays(facts.start, 7);
  const reasons: string[] = [];
  if (facts.blocked) reasons.push(facts.blocked);
  if (today < addDays(facts.start, 6)) reasons.push("Finish your current week first.");
  if (calendar.startDate > start) reasons.push("There’s time for more base training. Keep your usual week and compare again closer to the race.");
  if (!(facts.weeklyMeters >= milesToMeters(30) && facts.longestMeters >= milesToMeters(12))) {
    reasons.push("Your saved profile doesn’t yet cover a 30-mile week and a 12-mile long run. Keep building your base or update your profile if your routine has changed.");
  }
  if (!isComparison(input)) reasons.push("Enter the distances you can repeat and check your time limits.");
  else {
    const fit = evaluateFiveDayMarathonFit(calendar, {
      repeatableWeeklyMiles: input.weekly, repeatableLongRunMiles: input.long, repeatableEasyMiles: input.easy,
      regularWeeklyLongRun: input.weeklyLongRun || null, spacingConfirmed: input.spacing || null, raceDayAvailable: input.raceAvailable || null,
      availableTrainingDays: facts.available, longRunDay: facts.longDay, earliestStartDate: today > start ? today : start,
      elapsedMinutesPerMile: input.pace, dayLimitsMinutes: input.limits, unavailableDates: input.unavailable,
    });
    reasons.push(...fit.findings.map(f => f.message));
  }
  return { calendar, reasons };
}

export function pendingPickups(plan: SavedFiveDayRace, today: DateOnly) {
  const first = plan.reports[0];
  const tuesday = buildFiveDayMarathonCalendar(plan.accepted.comparison.raceDate)!.weeks[1].workouts[0].date;
  if (plan.dateChanges?.some(change => change.kind === "skip" && change.date < addDays(tuesday, 6))) return false;
  return plan.pickups === null && plan.reports.length === 1 && first.feel === "comfortable" && first.repeatable && today < tuesday;
}

export function reviewNumber(plan: SavedFiveDayRace, today: DateOnly) {
  return pendingPickups(plan, today) ? 1 : plan.reports.length + 1;
}

// Week-level comfort and the runner's own account of the stretches answer
// different questions. A Track link alone never selects a prescription.
function pickupStep(report: WeekReport) {
  const feedback = report.pickup;
  if (report.feel !== "comfortable" || !report.repeatable || !feedback || feedback.repeatable === null) return null;
  if (feedback.feel === "hard" || !feedback.repeatable) return 2;
  return feedback.feel === "controlled" ? 5 : null;
}

export function reviewFirstPickups(plan: SavedFiveDayRace, week: number) {
  return week === 2 ? plan.pickups === true : !!plan.reports[week - 2]?.intro;
}

function buildPair(week: number) {
  return week < 16 && fiveDayWeekPhase(week) === "build" && fiveDayWeekPhase(week + 1) === "build";
}

function canIntroduce(plan: SavedFiveDayRace, report: WeekReport) {
  return buildPair(report.week) && !plan.pickups && !plan.reports.some(r => r.intro) &&
    report.feel === "comfortable" && report.repeatable && !report.pickup && !report.hold;
}

export function pickupPreview(plan: SavedFiveDayRace, facts: ReviewFacts, report: WeekReport, today: DateOnly) {
  if (plan.reports.length + 1 !== report.week || !buildPair(report.week) || !facts.pickupEvidence ||
      facts.completed !== 5 || facts.targets.length !== 5) return null;
  const count = canIntroduce(plan, report) ? 4 :
    reviewFirstPickups(plan, report.week) ? pickupStep(report) : null;
  if (!count || (facts.pickupEvidence === "hard_tuesday" ? count !== 2 : facts.blocked)) return null;
  const weeks = fiveDaySchedule(plan);
  const source = weeks[report.week - 1];
  const target = weeks[report.week];
  if (facts.start !== source.startDate || today < source.runs[4].date || today >= target.runs[0].date ||
      source.runs.some(run => run.skipped) || target.runs.some(run => run.skipped)) return null;
  const { pace, limits } = plan.accepted.comparison;
  for (const [i, run] of target.runs.entries()) {
    const limit = limits[run.changed ? "friday" : run.day];
    if (limit !== undefined && (!pace || Math.ceil(source.runs[i].miles * pace) > limit)) return null;
  }
  return { count, source, target } as const;
}

// A runner can keep the accepted build or repeat the easy split. This
// decision never introduces faster work or changes the recovery week.
function splitRepeat(plan: SavedFiveDayRace, report: WeekReport) {
  return plan.accepted.kind === "split" && plan.pickups === false && plan.reports.length === 1 &&
    plan.reports[0].feel === "comfortable" && plan.reports[0].repeatable &&
    report.week === 2 && report.feel === "comfortable" && report.repeatable && !report.intro && !report.pickup;
}

export function splitRepeatPreview(plan: SavedFiveDayRace, facts: ReviewFacts, report: WeekReport, today: DateOnly) {
  if (!splitRepeat(plan, report) || facts.blocked || facts.pickupEvidence !== "verified" ||
      facts.completed !== 5 || facts.targets.length !== 5) return null;
  const source = fiveDaySchedule(plan)[1];
  const offer = fiveDayHold(plan, 2);
  if (!offer || source.startDate !== facts.start || today < source.runs[4].date || today >= offer.target.runs[0].date ||
      source.runs.some(run => run.skipped) || offer.target.runs.some(run => run.skipped)) return null;
  return offer;
}

export function decideRace(review: RaceReview, action: FiveDayRaceAction, today: DateOnly): SavedFiveDayRace {
  const { facts, plan } = review;
  if (action.digest !== facts.digest) throw new Error("Your activity or routine changed. Reopen Training Check.");
  if (plan?.raceOutcome) throw new Error("This training block is closed.");
  if (action.kind === "raceResult") {
    if (!plan || action.raceDate !== plan.accepted.comparison.raceDate || today < action.raceDate ||
        !isMarathonOutcome(action.outcome)) throw new Error("Record your result on or after race day.");
    return { ...plan, revision: plan.revision + 1, raceOutcome: action.outcome };
  }
  if (action.kind === "accept") {
    if (plan) throw new Error("You already have a marathon calendar.");
    const { reasons } = compareFiveDayRace(facts, action.comparison, today);
    if (reasons.length) throw new Error(reasons[0]);
    return { version: fiveDayVersion, revision: 1, accepted: action, reports: [], pickups: null };
  }
  if (action.kind === "date") {
    if (!plan || action.change.date <= today) throw new Error("Choose a future easy run.");
    validateDateChange(plan, action.change);
    return { ...plan, revision: plan.revision + 1, dateChanges: [...(plan.dateChanges ?? []), action.change] };
  }
  if (!plan || today < addDays(facts.start, 6)) throw new Error("Wait for the last outing of the week.");
  if (action.kind === "choice") {
    if (!pendingPickups(plan, today) || action.pickups && (facts.blocked || facts.digest !== plan.reports[0].digest)) {
      throw new Error("The earlier workout option no longer fits. Keep the easy run.");
    }
    return { ...plan, revision: plan.revision + 1, pickups: action.pickups };
  }
  if (action.week !== plan.reports.length + 1 || pendingPickups(plan, today)) throw new Error("Review the current week.");
  if (action.pacing && !validPacingToday(action.pacing, today)) throw new Error("Check your pace references.");
  if (action.intro && (!isRaceAction(action) || pickupPreview(plan, facts, action, today)?.count !== 4)) {
    throw new Error("Review the next easy week before adding pickups.");
  }
  if (action.pickup && (!isRaceAction(action) || !reviewFirstPickups(plan, action.week) ||
      (action.pickup.approved && pickupPreview(plan, facts, action, today)?.count !== action.pickup.approved))) {
    throw new Error("Review Tuesday’s pickups and the next week again.");
  }
  if (action.hold) {
    const offer = action.feel === "hard" && (facts.difficultDates?.length ?? 0) >= 2
      ? fiveDayHold(plan, action.week) : splitRepeatPreview(plan, facts, action, today);
    if (!offer || today >= offer.target.runs[0].date ||
        !action.hold.miles.every((m, i) => m === offer.decision.miles[i])) throw new Error("Reopen Training Check to review this week.");
  }
  return { ...plan, revision: plan.revision + 1, reports: [...plan.reports, action] };
}

export function describePickups(count: number, miles = 4) {
  return `Inside your ${miles === 4 ? "four" : miles} miles, try ${count} × ${fiveDayEffortDraft.seconds} seconds. ${fiveDayEffortDraft.cue} ${fiveDayEffortDraft.instructions}`;
}
export const pickupNotes = describePickups(fiveDayEffortDraft.repetitions);

export function fiveDayRaceOutings(plan: SavedFiveDayRace) {
  return fiveDaySchedule(plan).flatMap(week => week.runs.map(run => {
    // Later reports must never change the notes on an earlier approval.
    const reference = run.faster ? pickupReference(savedPacing(plan.reports.slice(0, week.week - 1)), run.date) : "";
    return {
      ...(run.date !== run.originalDate ? { originalDate: run.originalDate } : {}),
      ...(run.skipped ? { skipped: true } : {}),
      date: run.date, kind: "run" as const, purpose: run.faster ? "intervals" as const : run.kind,
      targetDistance: run.kind === "race" ? createDistanceMeters(42195) : milesToMeters(run.miles),
      notes: run.skipped ? plannedSkipNotes : run.faster
        ? [describePickups(run.pickups, run.miles), reference].filter(Boolean).join(" ") : run.kind === "race" ? "Marathon." : "Run at an easy effort.",
    };
  }));
}
