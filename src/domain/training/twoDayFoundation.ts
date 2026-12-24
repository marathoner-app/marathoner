import { isDateOnly, type DateOnly } from "./dates.js";
import { addDays, isWeekday, scheduleWeekdays } from "./rehearsalWeekCalendar.js";
import type { Weekday } from "./types.js";

export const TWO_DAY_FOUNDATION_VERSION = "two-day-foundation@1";

export type TwoDayRhythm =
  | { readonly kind: "continuous" }
  | { readonly kind: "walk_as_needed" }
  | {
      readonly kind: "intervals";
      readonly runSeconds: number;
      readonly walkSeconds: number;
    };
export function describeTwoDayRhythm(rhythm: TwoDayRhythm): string {
  if (rhythm.kind === "intervals") {
    return `Use your usual intervals of ${rhythm.runSeconds} seconds running and ${rhythm.walkSeconds} seconds walking.`;
  }
  return rhythm.kind === "walk_as_needed" ? "Take walk breaks whenever you need them." : "Run at your usual easy effort.";
}

export type TwoDaySafety = "clear" | "concern" | "unknown";
export interface TwoDayOuting {
  readonly day: Weekday;
  readonly minutes: number;
}
type DatedOuting = TwoDayOuting & { readonly date: DateOnly };
type OutingResult = {
  readonly date: DateOnly;
  readonly status: "changed_rhythm" | "completed" | "partial" | "skipped" | "unknown";
};

export type TwoDayFoundationAction =
  | {
      readonly kind: "start";
      readonly outings: readonly TwoDayOuting[];
      readonly rhythm: TwoDayRhythm;
      readonly baseline: "current" | "before_break" | "unknown";
      readonly repeatable: boolean | null;
      readonly safety: TwoDaySafety;
    }
  | {
      readonly kind: "check";
      readonly results: readonly OutingResult[];
      /** Whether the proposed durations (including any explicit reductions) feel manageable now. */
      readonly repeatable: boolean | null;
      readonly safety: TwoDaySafety;
      readonly shorterOutings?: readonly TwoDayOuting[];
    };

export interface SavedTwoDayFoundation {
  readonly version: typeof TWO_DAY_FOUNDATION_VERSION;
  readonly revision: number;
  readonly week: {
    readonly start: DateOnly;
    readonly workouts: readonly DatedOuting[];
    readonly rhythm: TwoDayRhythm;
  };
  readonly lastCompletedCount: 0 | 1 | 2 | null;
}

type Decision =
  | { readonly kind: "preview"; readonly plan: SavedTwoDayFoundation }
  | { readonly kind: "hold"; readonly reason: string };

function fields(value: unknown, names: readonly string[]): value is Record<string, unknown> {
  return (
    value !== null &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    Object.keys(value).length === names.length &&
    names.every((name) => Object.prototype.hasOwnProperty.call(value, name))
  );
}

function positiveWhole(value: unknown, maximum: number): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0 && value <= maximum;
}

function isRhythm(value: unknown): value is TwoDayRhythm {
  if (fields(value, ["kind"]))
    return value.kind === "continuous" || value.kind === "walk_as_needed";
  return (
    fields(value, ["kind", "runSeconds", "walkSeconds"]) &&
    value.kind === "intervals" &&
    positiveWhole(value.runSeconds, 86_400) &&
    positiveWhole(value.walkSeconds, 86_400)
  );
}

function isOuting(value: unknown): value is TwoDayOuting {
  return (
    fields(value, ["day", "minutes"]) && isWeekday(value.day) && positiveWhole(value.minutes, 1_440)
  );
}

function isDatedOuting(value: unknown): value is DatedOuting {
  return (
    fields(value, ["day", "minutes", "date"]) &&
    isDateOnly(value.date) &&
    isWeekday(value.day) &&
    positiveWhole(value.minutes, 1_440)
  );
}

function areTwo<T>(value: unknown, check: (item: unknown) => item is T): value is [T, T] {
  return Array.isArray(value) && value.length === 2 && check(value[0]) && check(value[1]);
}

function isResult(value: unknown): value is OutingResult {
  return (
    fields(value, ["date", "status"]) &&
    isDateOnly(value.date) &&
    (value.status === "changed_rhythm" || value.status === "completed" ||
      value.status === "partial" ||
      value.status === "skipped" ||
      value.status === "unknown")
  );
}

export function isTwoDayFoundationAction(value: unknown): value is TwoDayFoundationAction {
  if (!value || typeof value !== "object") return false;
  const action = value as Record<string, unknown>;
  if (action.safety !== "clear" && action.safety !== "concern" && action.safety !== "unknown")
    return false;
  if (action.repeatable !== null && typeof action.repeatable !== "boolean") return false;
  if (action.kind === "start") {
    return (
      fields(action, ["kind", "outings", "rhythm", "baseline", "repeatable", "safety"]) &&
      areTwo(action.outings, isOuting) &&
      isRhythm(action.rhythm) &&
      (action.baseline === "current" ||
        action.baseline === "before_break" ||
        action.baseline === "unknown")
    );
  }
  const keys = ["kind", "results", "repeatable", "safety"];
  if ("shorterOutings" in action) {
    if (!areTwo(action.shorterOutings, isOuting)) return false;
    keys.push("shorterOutings");
  }
  return action.kind === "check" && fields(action, keys) && areTwo(action.results, isResult);
}

function hold(reason: string): Decision {
  return { kind: "hold", reason };
}

function preview(
  start: DateOnly,
  outings: readonly TwoDayOuting[],
  rhythm: TwoDayRhythm,
  revision: number,
  lastCompletedCount: SavedTwoDayFoundation["lastCompletedCount"],
): Decision {
  if (start > "9999-12-25") return hold("Choose a date that leaves room for the full week.");
  const [first, second] = outings;
  if (first.day === second.day) return hold("Choose the two different weekdays you usually run.");
  const workouts = scheduleWeekdays(start, [first.day, second.day]).map(({ date, day }) => ({
    date,
    day,
    minutes: day === first.day ? first.minutes : second.minutes,
  }));
  return {
    kind: "preview",
    plan: {
      version: TWO_DAY_FOUNDATION_VERSION,
      revision,
      week: { start, workouts, rhythm },
      lastCompletedCount,
    },
  };
}

function isShorterRoutine(
  previous: readonly DatedOuting[],
  proposed: readonly TwoDayOuting[],
): boolean {
  const newMinutes = new Map(proposed.map(({ day, minutes }) => [day, minutes]));
  return (
    previous.every(({ day, minutes }) => (newMinutes.get(day) ?? Infinity) <= minutes) &&
    previous.some(({ day, minutes }) => (newMinutes.get(day) ?? Infinity) < minutes)
  );
}

export function evaluateTwoDayFoundation(
  current: SavedTwoDayFoundation | null,
  action: TwoDayFoundationAction,
  today: DateOnly,
): Decision {
  if (!isDateOnly(today) || !isTwoDayFoundationAction(action))
    return hold("Check the two outings, their dates or weekdays, and the length of each outing.");
  if (action.safety === "concern")
    return hold(
      "Pause running and follow up on the pain or concerning symptoms you reported before planning another outing.",
    );
  if (action.safety !== "clear") return hold("Check how you feel before planning the week.");

  if (action.kind === "start") {
    if (current) return hold("Open your saved week in Training Check to review your two outings.");
    if (action.baseline === "before_break")
      return hold(
        "Use outings you have comfortably managed since returning. Enter their current lengths and confirm that you could repeat them.",
      );
    if (action.baseline !== "current" || action.repeatable !== true)
      return hold(
        "Enter two recent easy outings you feel comfortable repeating now. Include any time you spend walking.",
      );
    return preview(today, action.outings, action.rhythm, 1, null);
  }

  if (!current) return hold("Accept your first two-day week before checking how it went.");
  const { week } = current;
  if (current.revision >= Number.MAX_SAFE_INTEGER || week.start >= "9999-12-25")
    return hold("This saved week needs review before another week can be dated.");
  if (action.results.some(({ date }, index) => date !== week.workouts[index].date))
    return hold("Review the two dates in your current saved week.");
  if (today < week.workouts[1].date)
    return hold("Check in on or after your second scheduled outing.");
  if (action.results.some(({ status }) => status === "unknown"))
    return hold(
      "Mark what happened on each date. A missing run log can still be an outing you completed.",
    );
  if (week.rhythm.kind !== "intervals" && action.results.some(row => row.status === "changed_rhythm"))
    return hold("Review the rhythm you chose for these outings.");
  const completed = action.results.filter(({ status }) => status === "completed" || status === "changed_rhythm").length;
  if (action.results.every(({ status }) => status === "skipped") && today === week.workouts[1].date)
    return hold(
      "Today is still a scheduled running day. If you skip both outings, you can choose fresh dates tomorrow.",
    );
  if (action.shorterOutings && !isShorterRoutine(week.workouts, action.shorterOutings))
    return hold(
      "Keep the same two weekdays and shorten at least one outing. The other can stay at its usual duration.",
    );
  if (action.repeatable !== true)
    return hold(
      "Confirm which easy durations feel manageable now. You can shorten either outing before previewing another week.",
    );

  const followingWeek = addDays(week.start, 7);
  const start = today > followingWeek ? today : followingWeek;
  return preview(
    start,
    action.shorterOutings ?? week.workouts,
    week.rhythm,
    current.revision + 1,
    completed === 2 ? 2 : completed === 1 ? 1 : 0,
  );
}

export function decodeSavedTwoDayFoundation(value: unknown): SavedTwoDayFoundation {
  const invalid = () => new Error("The saved two-day week or its version needs review.");
  if (
    !fields(value, ["version", "revision", "week", "lastCompletedCount"]) ||
    value.version !== TWO_DAY_FOUNDATION_VERSION ||
    !positiveWhole(value.revision, Number.MAX_SAFE_INTEGER)
  )
    throw invalid();
  const { revision, week, lastCompletedCount } = value;
  if (
    lastCompletedCount !== null &&
    lastCompletedCount !== 0 &&
    lastCompletedCount !== 1 &&
    lastCompletedCount !== 2
  )
    throw invalid();
  if ((lastCompletedCount === null) !== (revision === 1)) throw invalid();
  if (
    !fields(week, ["start", "workouts", "rhythm"]) ||
    !isDateOnly(week.start) ||
    !areTwo(week.workouts, isDatedOuting) ||
    !isRhythm(week.rhythm)
  )
    throw invalid();
  const workouts = week.workouts;
  const expected = preview(week.start, workouts, week.rhythm, revision, lastCompletedCount);
  if (
    expected.kind !== "preview" ||
    expected.plan.week.workouts.some(
      ({ date, day }, i) => date !== workouts[i].date || day !== workouts[i].day,
    )
  )
    throw invalid();
  return expected.plan;
}
