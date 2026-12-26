import { isMarathonOutcome, isRaceResultDecision, type MarathonOutcome, type RaceResultDecision } from "./marathonResult.js";
import { recentLoad, rhythmEstablished, trackWeeks, validWeeks, weekIssue, type RecentWeek } from "./fourDayHistory.js";
import type { FourDayOption } from "./fourDayFit.js";
export { rhythmEstablished } from "./fourDayHistory.js";
import { createDateOnly, isDateOnly, type DateOnly } from "./dates.js";
import { decodeSavedFourDayPlan, isFourDayMutation, restoreFourDayCalendar, type FourDayMutation, type SavedFourDayPlan } from "./fourDayAccountPlan.js";
import { fourDayCalendars, type FourRuns } from "./fourDayCalendar.js";
import { checkDateChange, isFourDayDateChange, type FourDayDateChange } from "./fourDayDateChange.js";
import { isFourDayHold, recoveryCalendar, type FourDayHold, type RecoveryReview } from "./fourDayRecovery.js";
import { evaluateFourDayPlans, type FourDayFitInput } from "./fourDayFit.js";
import { addDays, isWeekday, scheduleWeekdays } from "./rehearsalWeekCalendar.js";
import type { Weekday } from "./types.js";
import { createDistanceMeters, milesToMeters, METERS_PER_MILE } from "./units.js";

export const personalVersion = "personal-four-day@1";
export const calendarDays: Weekday[] = ["tuesday", "thursday", "saturday", "sunday"];
export type HistoryAnswer = "usual" | "recovery" | "travel" | "building";
export interface FourDayFacts {
  today: DateOnly;
  available: Weekday[];
  longDay: Weekday | null;
  weekly: number;
  longest: number;
  race: DateOnly | null;
  history: { date: DateOnly; miles: number; longMiles: number | null; completedLong: boolean }[];
  hold: string | null;
  recovery?: RecoveryReview | null;
  digest: string;
}
export interface BaseChoice {
  kind: "base";
  start: DateOnly;
  days: Weekday[];
  miles: number[];
  donor: Weekday | null;
}
export type PersonalDecision =
  | RaceResultDecision
  | FourDayHold
  | FourDayDateChange
  | BaseChoice
  | { kind: "race"; choice: Extract<FourDayMutation, {kind: "accept"}>; unavailable: DateOnly[]; history: HistoryAnswer[]; weeks?: RecentWeek[]; confirmedOpening?: FourRuns }
  | Extract<FourDayMutation, {kind: "apply"}>;
export interface PersonalFourDay {
  version: typeof personalVersion;
  revision: number;
  base: BaseChoice | null;
  race: SavedFourDayPlan | null;
  raceOutcome?: MarathonOutcome;
  unavailable?: DateOnly[];
  dateChanges?: FourDayDateChange[];
  holds?: FourDayHold[];
  intake?: { history: HistoryAnswer[]; weeks: RecentWeek[] };
}

function validBase(value: unknown): value is BaseChoice {
  if (!value || typeof value !== "object" || Object.keys(value).length !== 5 || !("kind" in value) || value.kind !== "base") return false;
  return "start" in value && isDateOnly(value.start) && "days" in value && Array.isArray(value.days) &&
    value.days.length === 4 && Array.from(value.days).every(isWeekday) && new Set(value.days).size === 4 &&
    "miles" in value && Array.isArray(value.miles) && value.miles.length === 4 &&
    Array.from(value.miles).every(m => typeof m === "number" && Number.isFinite(m) && m * METERS_PER_MILE >= 1 && Number.isSafeInteger(Math.round(m * METERS_PER_MILE))) &&
    "donor" in value && (value.donor === null || isWeekday(value.donor));
}

export function isPersonalDecision(value: unknown): value is PersonalDecision {
  if (!value || typeof value !== "object" || !("kind" in value)) return false;
  if (isRaceResultDecision(value)) return true;
  if (isFourDayHold(value) || isFourDayDateChange(value)) return true;
  if (value.kind === "apply") return isFourDayMutation(value);
  if (value.kind === "base") return validBase(value);
  return value.kind === "race" &&
    Object.keys(value).length === 4 + Number("weeks" in value) + Number("confirmedOpening" in value) &&
    (!("weeks" in value) || validWeeks(value.weeks)) &&
    (!("confirmedOpening" in value) || (Array.isArray(value.confirmedOpening) && value.confirmedOpening.length === 4 &&
      Array.from(value.confirmedOpening).every(n => typeof n === "number" && Number.isFinite(n) && n > 0))) &&
    "choice" in value && isFourDayMutation(value.choice) && value.choice.kind === "accept" &&
    "unavailable" in value && Array.isArray(value.unavailable) && value.unavailable.length <= 140 && Array.from(value.unavailable).every(isDateOnly) &&
    "history" in value && Array.isArray(value.history) && value.history.length === 4 &&
    Array.from(value.history).every(v => ["usual", "recovery", "travel", "building"].includes(v));
}

export function decodePersonalFourDay(input: unknown): PersonalFourDay {
  if (!input || typeof input !== "object" || !("version" in input) || input.version !== personalVersion ||
      !("revision" in input) || typeof input.revision !== "number" || !Number.isSafeInteger(input.revision) || input.revision < 1 ||
      !("base" in input) || !(input.base === null || validBase(input.base)) || !("race" in input) ||
      (!input.race && !input.base)) throw new Error("Invalid personal calendar.");
  const race = input.race === null ? null : decodeSavedFourDayPlan(input.race);
  const plan: PersonalFourDay = { version: personalVersion, revision: input.revision, base: input.base, race };
  if ("unavailable" in input || "dateChanges" in input) {
    const unavailable = "unavailable" in input ? input.unavailable : [];
    const changes = "dateChanges" in input ? input.dateChanges : [];
    if (!race || !Array.isArray(unavailable) || unavailable.length > 140 || !Array.from(unavailable).every(isDateOnly) ||
        !Array.isArray(changes) || changes.length > 19 * 3 || changes.length + race.revision > input.revision ||
        !Array.from(changes).every(isFourDayDateChange)) {
      throw new Error("Invalid date choices.");
    }
    const calendar = restoreFourDayCalendar(race);
    if (calendar.weeks.some(week => week.dates.some(date => unavailable.includes(date)))) {
      throw new Error("The accepted calendar includes an unavailable date.");
    }
    plan.unavailable = unavailable;
    plan.dateChanges = [];
    for (const change of changes) {
      checkDateChange(calendar, change, plan.dateChanges, unavailable);
      plan.dateChanges.push(change);
    }
  }
  if ("intake" in input) {
    const review = input.intake;
    if (!race || !review || typeof review !== "object" || Object.keys(review).length !== 2 ||
        !("history" in review) || !Array.isArray(review.history) || !rhythmEstablished(review.history) ||
        !("weeks" in review) || !validWeeks(review.weeks)) throw new Error("Invalid opening history.");
    plan.intake = { history: review.history, weeks: review.weeks };
  }
  if ("holds" in input) {
    const holds = input.holds;
    if (!race || !Array.isArray(holds) || holds.length > 16 ||
        holds.length + (plan.dateChanges?.length ?? 0) + race.revision > input.revision ||
        !Array.from(holds).every(isFourDayHold)) throw new Error("Invalid recovery history.");
    recoveryCalendar(race, holds, plan.dateChanges);
    plan.holds = holds;
  }
  if ("raceOutcome" in input) {
    if (!race || !isMarathonOutcome(input.raceOutcome) ||
        race.revision + (plan.holds?.length ?? 0) + (plan.dateChanges?.length ?? 0) >= input.revision) {
      throw new Error("Invalid race result.");
    }
    plan.raceOutcome = input.raceOutcome;
  }
  return plan;
}

export function patternIssue(facts: FourDayFacts) {
  if (facts.longDay !== "sunday" || !calendarDays.every(d => facts.available.includes(d))) {
    return "These calendars use Tuesday, Thursday, Saturday and a Sunday long run. Your days need another pattern. Keep your usual days in base training.";
  }
  return null;
}

export function personalComparison(facts: FourDayFacts, fit: FourDayFitInput, race: string,
  history: readonly string[], unavailable: readonly string[], weeks = trackWeeks(facts),
  confirmations: readonly FourRuns[] = []) {
  const issue = patternIssue(facts);
  const calendars = fourDayCalendars(race);
  const errors: string[] = [];
  if (issue) errors.push(issue);
  if (facts.hold) errors.push(facts.hold);
  if (!calendars.length) errors.push("This draft covers Sunday races only. Keep your race date and continue base training.");
  const problem = weekIssue(facts, history, weeks);
  if (!issue && (problem || !fit.weeklyRhythmConfirmed)) errors.push(problem ?? "Confirm your weekly long run first.");
  if (!fit.spacingConfirmed) errors.push("Check whether Saturday followed by Sunday leaves enough recovery time.");
  if (fit.usualMiles.some(m => m <= 0)) errors.push("Enter your usual distance on each of the four days.");
  const pending: FourDayOption[] = [];
  if (errors.length) return { inputIssues: errors, recommended: [], alternatives: [], unavailable: [], pending };
  const { high, long } = recentLoad(weeks, history);
  const checked = {
    ...fit,
    earliestStartDate: fit.earliestStartDate > facts.today ? fit.earliestStartDate : facts.today,
    repeatableLongRunMiles: Math.min(facts.longest, fit.repeatableLongRunMiles, long ?? Infinity),
  };
  const result = evaluateFourDayPlans(calendars, checked, unavailable);
  if (high !== null) {
    for (const option of [...result.recommended, ...result.alternatives]) {
      const miles = option.calendar.weeks[0].miles;
      if (miles.reduce((a, b) => a + b, 0) > high &&
          !confirmations.some(row => miles.every((m, i) => m === row[i]))) pending.push(option);
    }
  }
  // Rank the remaining plans again. A pending option must never displace a usable one.
  const available = calendars.filter(calendar => !pending.some(o => o.calendar === calendar));
  return { ...(pending.length ? evaluateFourDayPlans(available, checked, unavailable) : result), pending };
}

export function baseStart(today: DateOnly, days: Weekday[]) {
  const daysSinceMonday = (new Date(today + "T00:00:00Z").getUTCDay() + 6) % 7;
  const monday = addDays(today, -daysSinceMonday);
  return scheduleWeekdays(monday, days).some(d => d.date < today) ? addDays(monday, 7) : monday;
}

export function baseOutings(base: BaseChoice, longDay: Weekday) {
  return scheduleWeekdays(base.start, base.days).map(({ day, date }) => {
    const miles = base.miles[base.days.indexOf(day)] + (base.donor === null ? 0 : day === longDay ? 1 : day === base.donor ? -1 : 0);
    return { date, day, miles, kind: "run" as const, purpose: day === longDay ? "long" as const : "easy" as const,
      targetDistance: milesToMeters(miles), notes: "Run at an easy effort." };
  });
}

export function baseIssue(facts: FourDayFacts, base: BaseChoice) {
  if (facts.hold) return facts.hold;
  const long = facts.longDay;
  if (!validBase(base) || !long || !base.days.includes(long) || base.days.some(day => !facts.available.includes(day))
      || base.start !== baseStart(facts.today, base.days)) return "Choose four available days including your preferred long run and enter their usual miles.";
  if (base.donor && (long === base.donor || ((base.miles[base.days.indexOf(base.donor)] ?? 0) - 1) * METERS_PER_MILE < 1)) return "Choose another easy day with room to give up a mile.";
  if (base.miles.reduce((a, b) => a + b, 0) > facts.weekly + 0.001 || baseOutings(base, long).some(d => d.miles > facts.longest)) {
    return "Keep this base week within your saved weekly and longest distances, or update your profile if your routine has changed.";
  }
  return null;
}

export function fourDayOutings(plan: SavedFourDayPlan, holds?: FourDayHold[], changes?: FourDayDateChange[]) {
  return recoveryCalendar(plan, holds, changes).weeks.flatMap(week => week.dates.map((day, i) => {
    const race = week.race && i === 3;
    return { date: createDateOnly(day), kind: "run" as const, week: week.number,
      purpose: race ? "race" as const : i === 3 ? "long" as const : "easy" as const,
      targetDistance: race ? createDistanceMeters(42195) : milesToMeters(week.miles[i]),
      notes: race ? "Marathon." : "Run at an easy effort." };
  }));
}

export function withinLimits(saved: SavedFourDayPlan, limits: readonly (number | null)[], miles: FourRuns, seconds: number) {
  return saved.dayLimitsMinutes.every((limit, i) =>
    (limit === null || miles[i] * seconds <= limit * 60) && (limits[i] === null || miles[i] * seconds <= limits[i]! * 60));
}
