import { isCompletedRunIdValue, type CompletedRunId } from "./identifiers.js";
import { isDateOnly, isUtcDateTime, type UtcDateTime, type DateOnly } from "./dates.js";
import {
  baseCalendarStart, isBaseWeekCheckAction, returnBaseOpening, type BaseWeekCheckAction,
} from "./baseWeekCheck.js";
import { decodeBaseProgress, reviewBaseProgress, savedBaseBlock, type SavedBaseProgress } from "./baseWeekProgress.js";
import {
  evaluateFirstBaseWeek,
  firstBaseWeekStart,
  isFirstBaseWeekStart,
  qualifyingFirstBaseWeekIndices,
  type FirstBaseWeekHistory,
  type FirstBaseWeekInput,
} from "./firstBaseWeek.js";
import { addDays, isWeekday, scheduleWeekdays } from "./rehearsalWeekCalendar.js";
import type { Weekday } from "./types.js";

export const RETURN_WEEK_VERSION = "return-week@1";
const usualMinutes = 20;
const increaseMinutes = 2;
const latestWeekStart = "9999-12-25";
export type ReturnMode = FirstBaseWeekInput["mode"];
export type ReturnChoice =
  | { readonly kind: "repeat" }
  | { readonly kind: "ease"; readonly minutes: number }
  | { readonly kind: "build" }
  | {
      readonly kind: "base";
      readonly longerDay: Weekday;
      readonly ready: boolean | null;
    };
type Safety = FirstBaseWeekInput["safety"];
type Status = "changed_rhythm" | "completed" | "partial" | "travel_miss" | "missed" | "unknown";
interface CommonFeedback {
  readonly repeatable: boolean | null;
  readonly safety: Safety;
}
// Personal previews pin the Track record they used. Practice has no run links.
type RecordedRun = { readonly id: CompletedRunId; readonly updatedAt: UtcDateTime };
type ReturnRoutineAction = CommonFeedback &
  (
    | {
        readonly kind: "start";
        readonly confirmedScenario: boolean | null;
        readonly days: readonly Weekday[];
        readonly firstRunDate: DateOnly;
        readonly recordedRun?: RecordedRun;
        readonly shorterMinutes: number;
        readonly mode: ReturnMode;
      }
    | {
        readonly kind: "check";
        readonly results: readonly {
          readonly date: DateOnly;
          readonly status: Status;
          readonly recordedRun?: RecordedRun;
        }[];
        readonly feeling: "comfortable" | "difficult" | "unknown";
        readonly choice: ReturnChoice;
      }
  );
export type ReturnWeekAction = ReturnRoutineAction | {
  readonly kind: "base_check";
  readonly check: BaseWeekCheckAction;
  // Pin the records shown at preview without adding Track metadata to saved base decisions.
  readonly recordedRuns?: Readonly<Partial<Record<DateOnly, RecordedRun>>>;
};

type Outing = {
  readonly date: DateOnly;
  readonly day: Weekday;
  readonly minutes: number;
  readonly credited: boolean;
};
export interface SavedReturnWeek extends SavedBaseProgress {
  readonly version: typeof RETURN_WEEK_VERSION;
  readonly revision: number;
  readonly mode: ReturnMode;
  /** The latest three assessed weeks since returning; a gap in the schedule clears earlier evidence. */
  readonly history: readonly FirstBaseWeekHistory[];
  readonly week: {
    readonly kind: "return" | "routine" | "base";
    readonly start: DateOnly;
    readonly workouts: readonly Outing[];
  };
}

export function currentReturnWeek(plan: SavedReturnWeek) {
  if (!plan.followUp) return plan.week;
  const block = savedBaseBlock(returnBaseOpening(plan), plan)!;
  return { start: baseCalendarStart(plan.week.start, returnBaseOpening(plan), block.week), workouts: block.week.workouts };
}

type Decision =
  | { readonly kind: "preview"; readonly plan: SavedReturnWeek }
  | { readonly kind: "hold"; readonly reason: string };
type Start = Extract<ReturnWeekAction, { kind: "start" }>;
type Check = Extract<ReturnWeekAction, { kind: "check" }>;
function hold(reason: string): Decision {
  return { kind: "hold", reason };
}

function fields(value: unknown, keys: readonly string[]): value is Record<string, unknown> {
  return (
    !!value &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    Object.keys(value).length === keys.length &&
    keys.every((key) => Object.prototype.hasOwnProperty.call(value, key))
  );
}
function amount(value: unknown, max: number): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0 && value <= max;
}
function answer(value: unknown): value is boolean | null {
  return value === null || typeof value === "boolean";
}
function isMode(value: unknown): value is ReturnMode {
  if (fields(value, ["kind"])) return value.kind === "continuous";
  return (
    fields(value, ["kind", "runSeconds", "walkSeconds"]) &&
    value.kind === "run_walk" &&
    amount(value.runSeconds, 86_400) &&
    amount(value.walkSeconds, 86_400)
  );
}
function isChoice(value: unknown): value is ReturnChoice {
  if (fields(value, ["kind"])) return value.kind === "repeat" || value.kind === "build";
  if (fields(value, ["kind", "minutes"]))
    return value.kind === "ease" && amount(value.minutes, usualMinutes - 1);
  return (
    fields(value, ["kind", "longerDay", "ready"]) &&
    value.kind === "base" &&
    isWeekday(value.longerDay) &&
    answer(value.ready)
  );
}
function validEvidence(value: unknown) {
  return fields(value, ["id", "updatedAt"]) && isCompletedRunIdValue(value.id) && isUtcDateTime(value.updatedAt);
}
function isResult(value: unknown): value is Check["results"][number] {
  return (
    (fields(value, ["date", "status"]) ||
      (fields(value, ["date", "status", "recordedRun"]) && validEvidence(value.recordedRun))) &&
    isDateOnly(value.date) &&
    ["changed_rhythm", "completed", "partial", "travel_miss", "missed", "unknown"].some(
      (status) => value.status === status,
    )
  );
}
export function isReturnWeekAction(value: unknown): value is ReturnWeekAction {
  if (!value || typeof value !== "object") return false;
  const action = value as Record<string, unknown>;
  if (action.kind === "base_check") {
    if (!isBaseWeekCheckAction(action.check)) return false;
    if (!("recordedRuns" in action)) return fields(action, ["kind", "check"]);
    const { recordedRuns } = action;
    const { results } = action.check;
    return fields(action, ["kind", "check", "recordedRuns"]) &&
      !!recordedRuns && typeof recordedRuns === "object" && !Array.isArray(recordedRuns) &&
      Object.entries(recordedRuns).every(([date, record]) =>
        results.some(result => result.date === date) && validEvidence(record));
  }
  if (
    !answer(action.repeatable) ||
    !["clear", "concern", "unknown"].some((s) => s === action.safety)
  )
    return false;
  if (action.kind === "start") {
    return (
      fields(action, [
        "kind",
        "confirmedScenario",
        "days",
        "firstRunDate",
        ...("recordedRun" in action ? ["recordedRun"] : []),
        "shorterMinutes",
        "mode",
        "repeatable",
        "safety",
      ]) &&
      (!("recordedRun" in action) || validEvidence(action.recordedRun)) &&
      answer(action.confirmedScenario) &&
      Array.isArray(action.days) &&
      action.days.length === 3 &&
      Array.from(action.days).every(isWeekday) &&
      new Set(action.days).size === 3 &&
      isDateOnly(action.firstRunDate) &&
      amount(action.shorterMinutes, usualMinutes - 1) &&
      isMode(action.mode)
    );
  }
  return (
    fields(action, ["kind", "results", "feeling", "repeatable", "safety", "choice"]) &&
    action.kind === "check" &&
    Array.isArray(action.results) &&
    (action.results.length === 2 || action.results.length === 3) &&
    Array.from(action.results).every(isResult) &&
    isChoice(action.choice) &&
    ["comfortable", "difficult", "unknown"].some((s) => s === action.feeling)
  );
}

function opening(action: Start, today: DateOnly): Decision {
  if (action.confirmedScenario !== true)
    return hold(
      "This return week is for three weeks away from a three-day, 20-minute routine and an unusually hard first 20-minute run back. Use your current routine in Runner Setup if your experience differs.",
    );
  if (action.repeatable !== true)
    return hold(
      "Choose a shorter easy duration that you feel able to repeat on the other two days.",
    );
  if (action.firstRunDate > today || action.firstRunDate > latestWeekStart)
    return hold("Enter the date you actually completed your first run back.");
  const schedule = scheduleWeekdays(action.firstRunDate, action.days);
  if (schedule[0].date !== action.firstRunDate)
    return hold("Choose the three days you usually run, including the day of your first run back.");
  if (schedule[1].date < today)
    return hold(
      "Another usual outing date has already passed. Review what you have run since returning in Runner Setup before planning future outings.",
    );
  return {
    kind: "preview",
    plan: {
      version: RETURN_WEEK_VERSION,
      revision: 1,
      mode: action.mode,
      history: [],
      week: {
        kind: "return",
        start: action.firstRunDate,
        workouts: schedule.map((outing, index) => ({
          ...outing,
          minutes: index === 0 ? usualMinutes : action.shorterMinutes,
          credited: index === 0,
        })),
      },
    },
  };
}

function assessWeek(current: SavedReturnWeek, action: Check, target: number): FirstBaseWeekHistory {
  if (action.feeling === "difficult") return "difficult";
  if (current.week.kind === "return" || target < usualMinutes) return "shorter";
  if (action.feeling !== "comfortable" || action.choice.kind === "ease") return "unknown";
  const completed = action.results.filter((r) => r.status === "completed").length;
  if (completed === 3) return "comfortable_full";
  if (completed === 2 && action.results.some((r) => r.status === "travel_miss"))
    return "travel_miss";
  return "unknown";
}

export function evaluateReturnWeek(
  current: SavedReturnWeek | null,
  action: ReturnWeekAction,
  today: DateOnly,
): Decision {
  if (!isDateOnly(today) || !isReturnWeekAction(action))
    return hold("Check the three usual weekdays, the run dates and the workout durations.");
  if (action.kind === "base_check") {
    if (current?.week.kind !== "base") return hold("Accept your first base week before reviewing its outings.");
    if (!Number.isSafeInteger(current.revision + 1))
      return hold("This saved revision leaves no room for another base week.");
    const decision = reviewBaseProgress(returnBaseOpening(current), current, action.check, today);
    if (decision.kind === "hold") return decision;
    return { kind: "preview", plan: { ...current, revision: current.revision + 1, ...decision.progress } };
  }
  if (action.safety === "concern")
    return hold(
      "Pause running and follow up on the pain or concerning symptoms you reported before planning another outing.",
    );
  if (action.safety !== "clear")
    return hold("Check for pain or unusual symptoms before planning another outing.");
  if (action.kind === "start")
    return current
      ? hold("Open your saved return week to review your next step.")
      : opening(action, today);
  if (!current) return hold("Accept a return week before checking how it went.");
  const { week } = current;
  if (week.kind === "base") return hold("You have already accepted your first base week.");
  if (
    current.revision >= Number.MAX_SAFE_INTEGER ||
    week.start > "9999-12-18" ||
    today > latestWeekStart
  )
    return hold("These dates or this saved revision leave no room for a new week.");

  const pending = week.workouts.filter((w) => !w.credited);
  const reportedDates = new Set(action.results.map((r) => r.date));
  if (pending.length !== action.results.length || pending.some((w) => !reportedDates.has(w.date)))
    return hold("Review each of the scheduled return outings. Your first run back already counts.");
  if (today < week.workouts[2].date) return hold("Check in on or after the last scheduled outing.");
  if (action.results.some((r) => r.status === "unknown"))
    return hold(
      "Confirm what happened on each date, including any outings you completed without a watch.",
    );
  if (current.mode.kind !== "run_walk" && action.results.some(r => r.status === "changed_rhythm"))
    return hold("Check the outcomes for your continuous runs.");
  const ran = action.results.some((r) => r.status === "completed" || r.status === "partial" || r.status === "changed_rhythm");
  if (ran && action.feeling === "unknown")
    return hold("Share how the return outings felt before changing the week.");
  if (action.repeatable !== true)
    return hold("Choose easy minutes you feel able to repeat. You can preview a shorter duration.");

  const days = week.workouts.map((w) => w.day);
  const following = addDays(week.start, 7);
  const start = following > today ? following : today;
  const schedule = scheduleWeekdays(start, days);
  const gap = schedule[0].date !== scheduleWeekdays(following, days)[0].date;
  const target = pending[0].minutes;
  const history = gap ? [] : [...current.history, assessWeek(current, action, target)].slice(-3);
  let nextTarget = target;
  const { choice } = action;
  if (choice.kind === "ease") {
    if (choice.minutes >= target)
      return hold("Enter an easy duration shorter than the current target.");
    nextTarget = choice.minutes;
  }
  if (choice.kind === "build") {
    if (target >= usualMinutes)
      return hold(
        "Your usual 20-minute outings are restored. Repeat them to establish your post-return routine.",
      );
    if (
      gap ||
      action.feeling !== "comfortable" ||
      !action.results.every((r) => r.status === "completed")
    )
      return hold(
        "Repeat or shorten your easy week. A full, comfortable set of return outings supports the next increase.",
      );
    nextTarget = Math.min(usualMinutes, target + increaseMinutes);
  }

  let workouts = schedule.map((w) => ({
    ...w,
    minutes: nextTarget,
    credited: false,
  }));
  if (choice.kind === "base") {
    if (gap || target !== usualMinutes || qualifyingFirstBaseWeekIndices(history).length < 2)
      return hold(
        "First complete two recent, comfortable post-return weeks of three 20-minute outings.",
      );
    if (!days.includes(choice.longerDay))
      return hold("Choose one of your usual days for the longer outing.");
    if (choice.ready !== true)
      return hold("Keep your usual 20-minute outings until you feel ready for a longer day.");
    // Use the shared base rule for the workload. Keep the return runner's next three dates.
    const monday = firstBaseWeekStart(start);
    if (!isFirstBaseWeekStart(monday))
      return hold("These dates leave too little room for the first base week.");
    const input: FirstBaseWeekInput = {
      outings: days.map((day) => ({ day, minutes: usualMinutes })),
      mode: current.mode,
      longerDay: choice.longerDay,
      ready: choice.ready,
      repeatable: action.repeatable,
      safety: action.safety,
      weeks: [...Array<FirstBaseWeekHistory>(3 - history.length).fill("unknown"), ...history],
    };
    const decision = evaluateFirstBaseWeek(input, monday);
    if (decision.kind === "hold")
      return hold("Keep your current routine and check your readiness again after another week.");
    workouts = schedule.map((w) => ({
      ...w,
      minutes: decision.week.workouts.find((base) => base.day === w.day)!.minutes,
      credited: false,
    }));
  }
  return {
    kind: "preview",
    plan: {
      version: RETURN_WEEK_VERSION,
      revision: current.revision + 1,
      mode: current.mode,
      history,
      week: {
        kind: choice.kind === "base" ? "base" : "routine",
        start,
        workouts,
      },
    },
  };
}

function isOuting(value: unknown): value is Outing {
  return (
    fields(value, ["date", "day", "minutes", "credited"]) &&
    isDateOnly(value.date) &&
    isWeekday(value.day) &&
    amount(value.minutes, 1_440) &&
    typeof value.credited === "boolean"
  );
}

export function decodeSavedReturnWeek(value: unknown): SavedReturnWeek {
  const invalid = () => new Error("The saved return week or its version needs review.");
  const keys = ["version", "revision", "mode", "history", "week"];
  const hasFollowUp = !!value && typeof value === "object" && "followUp" in value;
  if (hasFollowUp) {
    keys.push("followUp");
    if ("baseReviews" in value) keys.push("baseReviews");
  }
  if (
    !fields(value, keys) ||
    value.version !== RETURN_WEEK_VERSION ||
    !amount(value.revision, Number.MAX_SAFE_INTEGER) ||
    !isMode(value.mode) ||
    !Array.isArray(value.history)
  )
    throw invalid();
  const reviewCount = Array.isArray(value.baseReviews) ? value.baseReviews.length : 0;
  const openingRevision = value.revision - (hasFollowUp ? 1 : 0) - reviewCount;
  const history = Array.from<unknown>(value.history);
  if (
    history.length > Math.min(3, openingRevision - 1) ||
    !history.every(
      (item): item is FirstBaseWeekHistory =>
        item === "shorter" ||
        item === "difficult" ||
        item === "comfortable_full" ||
        item === "travel_miss" ||
        item === "unknown",
    )
  )
    throw invalid();
  const { week } = value;
  if (
    !fields(week, ["kind", "start", "workouts"]) ||
    !isDateOnly(week.start) ||
    week.start > latestWeekStart ||
    !Array.isArray(week.workouts) ||
    week.workouts.length !== 3
  )
    throw invalid();
  const workouts = Array.from<unknown>(week.workouts);
  if (!workouts.every(isOuting)) throw invalid();
  const days = workouts.map((w) => w.day);
  if (
    new Set(days).size !== 3 ||
    scheduleWeekdays(week.start, days).some(
      (w, i) => w.date !== workouts[i].date || w.day !== days[i],
    )
  )
    throw invalid();
  if (hasFollowUp && week.kind !== "base") throw invalid();
  if ((openingRevision === 1) !== (week.kind === "return")) throw invalid();
  if (
    history.length === openingRevision - 1 &&
    history.length &&
    history[0] !== "shorter" &&
    history[0] !== "difficult"
  )
    throw invalid();
  if (week.kind === "return") {
    const [first, second, third] = workouts;
    if (
      first.date !== week.start ||
      first.minutes !== usualMinutes ||
      !first.credited ||
      second.credited ||
      third.credited ||
      second.minutes >= usualMinutes ||
      second.minutes !== third.minutes
    )
      throw invalid();
  } else {
    if (workouts.some((w) => w.credited)) throw invalid();
    if (week.kind === "routine") {
      if (workouts.some((w) => w.minutes > usualMinutes || w.minutes !== workouts[0].minutes))
        throw invalid();
    } else if (week.kind === "base") {
      if (
        openingRevision < 4 ||
        qualifyingFirstBaseWeekIndices(history).length < 2 ||
        workouts.filter((w) => w.minutes === usualMinutes).length !== 2 ||
        workouts.filter((w) => w.minutes === usualMinutes + 2).length !== 1
      )
        throw invalid();
    } else throw invalid();
  }
  const plan: SavedReturnWeek = {
    version: RETURN_WEEK_VERSION,
    revision: value.revision,
    mode: value.mode,
    history,
    week: { kind: week.kind, start: week.start, workouts },
  };
  return hasFollowUp
    ? { ...plan, ...decodeBaseProgress(returnBaseOpening(plan), value) }
    : plan;
}
