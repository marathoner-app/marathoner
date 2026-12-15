import { isDateOnly } from "./dates.js";
import {
  fourDayCalendars,
  type FourDayCalendar,
  type FourDayOpening,
  type FourDaySplit,
  type FourDayWeek,
  type FourRuns,
} from "./fourDayCalendar.js";
import { evaluateFourDayPlans, type FourDayFitInput } from "./fourDayFit.js";
import {
  previewFourDayWeekChange,
  type FourDayChangeInput,
  type FourDayLimits,
  type FourDayPriority,
} from "./fourDayWeekChange.js";

const schemaVersion = "four-day-account-plan@1";
const catalogVersion = "four-day-marathon@1";

interface WeekChange {
  readonly weekNumber: number;
  readonly miles: FourRuns;
}

export interface SavedFourDayPlan {
  readonly schemaVersion: typeof schemaVersion;
  readonly catalogVersion: typeof catalogVersion;
  readonly revision: number;
  readonly opening: FourDayOpening;
  readonly split: FourDaySplit;
  readonly raceDate: string;
  readonly priority: FourDayPriority;
  readonly elapsedSecondsPerMile: number | null;
  readonly dayLimitsMinutes: FourDayLimits;
  readonly weekChanges: readonly WeekChange[];
}

interface AcceptFourDayPlan {
  readonly kind: "accept";
  readonly opening: FourDayOpening;
  readonly split: FourDaySplit;
  readonly raceDate: string;
  readonly priority: FourDayPriority;
  readonly fit: FourDayFitInput;
}

interface ApplyFourDayChange {
  readonly kind: "apply";
  readonly weekNumber: number;
  readonly minuteLimits: FourDayLimits;
  readonly comfortableEasyMiles: FourDayChangeInput["comfortableEasyMiles"];
  readonly feelsRecovered: boolean;
  readonly secondsPerMile: number;
  readonly proposedMiles: FourRuns;
}

export type FourDayMutation = AcceptFourDayPlan | ApplyFourDayChange;

function hasFields(
  value: unknown,
  required: readonly string[],
  optional: readonly string[] = [],
): value is Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const keys = Object.keys(value);
  return (
    required.every((key) => keys.includes(key)) &&
    keys.every((key) => required.includes(key) || optional.includes(key))
  );
}

function isNonnegative(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

function isPositiveInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0;
}

function isMiles(value: unknown): value is FourRuns {
  return Array.isArray(value) && value.length === 4 && [...value].every(isNonnegative);
}

function isLimits(value: unknown, length: number): boolean {
  return (
    Array.isArray(value) &&
    value.length === length &&
    [...value].every((v) => v === null || isNonnegative(v))
  );
}

function isPriority(value: unknown): value is FourDayPriority {
  return value === "weeklyMiles" || value === "longRun";
}

export function isFourDayFitInput(value: unknown): value is FourDayFitInput {
  return (
    hasFields(
      value,
      [
        "usualMiles",
        "repeatableWeeklyMiles",
        "repeatableLongRunMiles",
        "repeatableEasyRunMiles",
        "weeklyRhythmConfirmed",
        "spacingConfirmed",
        "earliestStartDate",
        "dayLimitsMinutes",
      ],
      ["elapsedSecondsPerMile"],
    ) &&
    isMiles(value.usualMiles) &&
    isNonnegative(value.repeatableWeeklyMiles) &&
    isNonnegative(value.repeatableLongRunMiles) &&
    isNonnegative(value.repeatableEasyRunMiles) &&
    typeof value.weeklyRhythmConfirmed === "boolean" &&
    typeof value.spacingConfirmed === "boolean" &&
    isDateOnly(value.earliestStartDate) &&
    isLimits(value.dayLimitsMinutes, 4) &&
    (!("elapsedSecondsPerMile" in value) || isPositiveInteger(value.elapsedSecondsPerMile))
  );
}

// This version addresses an immutable table. A new schedule needs its own version
// and decoder so existing approvals continue to resolve to their original dates and miles.
function authoredCalendar(raceDate: unknown, opening: unknown, split: unknown): FourDayCalendar {
  const calendar = isDateOnly(raceDate)
    ? fourDayCalendars(raceDate).find((c) => c.opening === opening && c.split === split)
    : undefined;
  if (!calendar) throw new Error("The saved four-day calendar could not be identified.");
  return calendar;
}

function readWeekChange(input: unknown, base: FourDayCalendar): WeekChange {
  if (
    !hasFields(input, ["weekNumber", "miles"]) ||
    !isPositiveInteger(input.weekNumber) ||
    !isMiles(input.miles)
  )
    throw new Error("A saved week change is invalid.");
  const week = base.weeks[input.weekNumber - 1];
  const miles = input.miles;
  if (!week || week.race || miles[3] !== week.miles[3]) {
    throw new Error("A saved change does not match its training week.");
  }
  const easyMiles = miles.slice(0, 3);
  const original = week.miles.slice(0, 3);
  if (
    easyMiles.some((value) => !isPositiveInteger(value) || value > Math.max(...original)) ||
    easyMiles.reduce((a, b) => a + b, 0) > original.reduce((a, b) => a + b, 0)
  ) {
    throw new Error("A saved change exceeds the authored week's easy workouts.");
  }
  return { weekNumber: week.number, miles: [...miles] };
}

export function decodeSavedFourDayPlan(value: unknown): SavedFourDayPlan {
  if (
    !hasFields(value, [
      "schemaVersion",
      "catalogVersion",
      "revision",
      "opening",
      "split",
      "raceDate",
      "priority",
      "elapsedSecondsPerMile",
      "dayLimitsMinutes",
      "weekChanges",
    ]) ||
    value.schemaVersion !== schemaVersion ||
    value.catalogVersion !== catalogVersion
  ) {
    throw new Error("This saved four-day plan format cannot be opened.");
  }
  if (
    !isPositiveInteger(value.revision) ||
    !isDateOnly(value.raceDate) ||
    !isPriority(value.priority) ||
    !(value.elapsedSecondsPerMile === null || isPositiveInteger(value.elapsedSecondsPerMile)) ||
    !isLimits(value.dayLimitsMinutes, 4) ||
    !Array.isArray(value.weekChanges) ||
    value.weekChanges.length > 19 ||
    value.weekChanges.length >= value.revision
  ) {
    throw new Error("This saved four-day plan is incomplete or invalid.");
  }
  const limits = value.dayLimitsMinutes as FourDayLimits;
  if (value.elapsedSecondsPerMile === null && limits.some((limit) => limit !== null)) {
    throw new Error("The saved plan is missing the elapsed pace for its time limits.");
  }
  const base = authoredCalendar(value.raceDate, value.opening, value.split);
  const changes = [...value.weekChanges].map((change) => readWeekChange(change, base));
  if (new Set(changes.map((change) => change.weekNumber)).size !== changes.length) {
    throw new Error("The saved four-day plan has conflicting changes for the same week.");
  }
  return {
    schemaVersion,
    catalogVersion,
    revision: value.revision,
    opening: base.opening,
    split: base.split,
    raceDate: value.raceDate,
    priority: value.priority,
    elapsedSecondsPerMile: value.elapsedSecondsPerMile,
    dayLimitsMinutes: [...limits],
    weekChanges: changes,
  };
}

export function restoreFourDayCalendar(plan: SavedFourDayPlan): FourDayCalendar {
  const base = authoredCalendar(plan.raceDate, plan.opening, plan.split);
  const changes = new Map(plan.weekChanges.map(({ weekNumber, miles }) => [weekNumber, miles]));
  return {
    ...base,
    weeks: base.weeks.map((week) => ({ ...week, miles: changes.get(week.number) ?? week.miles })),
  };
}

function isAcceptance(value: unknown): value is AcceptFourDayPlan {
  return (
    hasFields(value, ["kind", "opening", "split", "raceDate", "priority", "fit"]) &&
    value.kind === "accept" &&
    isDateOnly(value.raceDate) &&
    isPriority(value.priority) &&
    isFourDayFitInput(value.fit) &&
    (value.opening === "30/10" ||
      value.opening === "30/12" ||
      value.opening === "35/14" ||
      value.opening === "40/16") &&
    (value.split === "similar" || value.split === "longerThursday")
  );
}

function acceptPlan(value: AcceptFourDayPlan, revision: number, today: string): SavedFourDayPlan {
  const candidate = authoredCalendar(value.raceDate, value.opening, value.split);
  const fit = value.fit;
  const comparison = evaluateFourDayPlans([candidate], {
    ...fit,
    earliestStartDate: fit.earliestStartDate > today ? fit.earliestStartDate : today,
  });
  if (!comparison.recommended.length)
    throw new Error(
      "This four-day plan does not fit the runner's starting point, dates or time limits.",
    );
  return {
    schemaVersion,
    catalogVersion,
    revision,
    opening: candidate.opening,
    split: candidate.split,
    raceDate: value.raceDate,
    priority: value.priority,
    elapsedSecondsPerMile: fit.elapsedSecondsPerMile ?? null,
    dayLimitsMinutes: [...fit.dayLimitsMinutes],
    weekChanges: [],
  };
}

function isWeekRequest(value: unknown): value is ApplyFourDayChange {
  return (
    hasFields(value, [
      "kind",
      "weekNumber",
      "minuteLimits",
      "comfortableEasyMiles",
      "feelsRecovered",
      "secondsPerMile",
      "proposedMiles",
    ]) &&
    value.kind === "apply" &&
    isPositiveInteger(value.weekNumber) &&
    isLimits(value.minuteLimits, 4) &&
    isLimits(value.comfortableEasyMiles, 3) &&
    typeof value.feelsRecovered === "boolean" &&
    isPositiveInteger(value.secondsPerMile) &&
    isMiles(value.proposedMiles)
  );
}

export function isFourDayMutation(value: unknown): value is FourDayMutation {
  return isAcceptance(value) || isWeekRequest(value);
}

function sameMiles(a: FourRuns, b: FourRuns): boolean {
  return a.every((value, day) => value === b[day]);
}

export function nextFourDayPlan(
  previous: SavedFourDayPlan | null,
  mutation: unknown,
  today: string,
): SavedFourDayPlan {
  if (!isDateOnly(today)) throw new Error("A valid current date is required.");
  const revision = (previous?.revision ?? 0) + 1;
  if (!Number.isSafeInteger(revision)) throw new Error("This plan cannot be revised further.");
  if (!isFourDayMutation(mutation))
    throw new Error("Enter a valid four-day choice or week change.");
  if (mutation.kind === "accept") {
    return acceptPlan(mutation, revision, today);
  }
  if (!previous) throw new Error("Choose an accepted four-day plan and a valid week change.");
  const calendar = restoreFourDayCalendar(previous);
  const week: FourDayWeek | undefined = calendar.weeks[mutation.weekNumber - 1];
  if (!week) throw new Error("The selected week is outside the approved plan.");
  const result = previewFourDayWeekChange({
    week,
    priority: previous.priority,
    asOfDate: today,
    secondsPerMile: mutation.secondsPerMile,
    minuteLimits: mutation.minuteLimits,
    comfortableEasyMiles: mutation.comfortableEasyMiles,
    feelsRecovered: mutation.feelsRecovered,
  });
  if (result.status !== "preview" || !sameMiles(result.miles, mutation.proposedMiles)) {
    throw new Error("This change no longer matches an available preview. Review the week again.");
  }
  const weekChanges = previous.weekChanges.filter((change) => change.weekNumber !== week.number);
  const authored = authoredCalendar(previous.raceDate, previous.opening, previous.split).weeks[
    week.number - 1
  ];
  if (!sameMiles(result.miles, authored.miles))
    weekChanges.push({ weekNumber: week.number, miles: result.miles });
  weekChanges.sort((a, b) => a.weekNumber - b.weekNumber);
  return { ...previous, revision, weekChanges };
}
