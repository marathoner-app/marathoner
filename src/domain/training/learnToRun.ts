import { isDateOnly, type DateOnly } from "./dates.js";
import { qualifyingFirstBaseWeekIndices, type FirstBaseWeekHistory, type FirstBaseWeekInput } from "./firstBaseWeek.js";
import { addDays, isWeekday, scheduleWeekdays, weekdays } from "./rehearsalWeekCalendar.js";
import type { Weekday } from "./types.js";

export const LEARN_TO_RUN_VERSION = "learn-to-run@1";
const datedHistoryVersion = "learn-to-run@2";
export const learnToRunBookendMinutes = 5;
const walkingBookendsSeconds = 2 * learnToRunBookendMinutes * 60;
export function baseOutingDurationSeconds(easyMinutes: number) {
  return Math.round(easyMinutes * 60) + walkingBookendsSeconds;
}

const suggestedRhythm = { runSeconds: 60, walkSeconds: 120 };

interface Rhythm {
  readonly runSeconds: number;
  readonly walkSeconds: number;
}
type Safety = "clear" | "concern" | "unknown";

export interface LearnToRunStart {
  readonly days: readonly Weekday[];
  readonly startingPoint: "no_recent_runs" | "occasional_start" | "regular" | "unknown";
  readonly comfortableWalking: boolean | null;
  readonly safety: Safety;
  readonly rhythm: Rhythm | null;
}

export interface LearnToRunFeedback {
  readonly changedIntervals?: readonly DateOnly[];
  readonly completion: "all" | "travel_miss" | "incomplete" | "none" | "unknown";
  readonly feeling: "comfortable" | "difficult" | "unknown";
  readonly repeatable: boolean | null;
  readonly safety: Safety;
}

export type LearnToRunAction =
  | { readonly kind: "activate" }
  | { readonly kind: "start"; readonly input: LearnToRunStart }
  | {
      readonly kind: "restart";
      readonly completion: "none";
      readonly comfortableWalking: boolean | null;
      readonly safety: Safety;
    }
  | {
      readonly kind: "check";
      readonly feedback: LearnToRunFeedback;
      readonly choice: "repeat" | "easier";
    };

interface OutingDose extends Rhythm {
  readonly repetitions: number;
  readonly totalSeconds: number;
}

type History = "comfortable" | "travel_miss" | "other";

export interface SavedLearnToRun {
  readonly version: typeof LEARN_TO_RUN_VERSION | typeof datedHistoryVersion;
  readonly revision: number;
  readonly week: OutingDose & {
    readonly start: DateOnly;
    readonly workouts: readonly { readonly day: Weekday; readonly date: DateOnly }[];
  };
  /** Outcomes for at most three adjacent prescribed weeks in this routine, oldest first. */
  readonly history: readonly History[];
  /** Only older saves lack starts. A null entry keeps that earlier credit without assigning it a date. */
  readonly historyWeekStarts?: readonly (DateOnly | null)[];
  readonly baseCheckAvailable: boolean;
}

type Decision =
  | { readonly kind: "preview"; readonly plan: SavedLearnToRun }
  | { readonly kind: "hold"; readonly reason: string };

function fields(value: unknown, names: readonly string[]): value is Record<string, unknown> {
  return (
    value !== null &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    Object.keys(value).length === names.length &&
    names.every((key) => Object.prototype.hasOwnProperty.call(value, key))
  );
}

function positive(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0;
}

function answer(value: unknown): value is boolean | null {
  return value === null || typeof value === "boolean";
}

function safety(value: unknown): value is Safety {
  return value === "clear" || value === "unknown" || value === "concern";
}

function isRhythm(value: unknown): value is Rhythm {
  return (
    fields(value, ["runSeconds", "walkSeconds"]) &&
    positive(value.runSeconds) &&
    positive(value.walkSeconds)
  );
}

function isStart(value: unknown): value is LearnToRunStart {
  return (
    fields(value, ["days", "startingPoint", "comfortableWalking", "safety", "rhythm"]) &&
    Array.isArray(value.days) &&
    Array.from(value.days).every(isWeekday) &&
    ["no_recent_runs", "occasional_start", "regular", "unknown"].some(
      (point) => value.startingPoint === point,
    ) &&
    answer(value.comfortableWalking) &&
    safety(value.safety) &&
    (value.rhythm === null || isRhythm(value.rhythm))
  );
}

function isFeedback(value: unknown): value is LearnToRunFeedback {
  return (
    fields(value, ["completion", "feeling", "repeatable", "safety",
      ...(value && typeof value === "object" && "changedIntervals" in value ? ["changedIntervals"] : [])]) &&
    (!("changedIntervals" in value) || (Array.isArray(value.changedIntervals) &&
      value.changedIntervals.length > 0 && value.changedIntervals.length <= 3 &&
      new Set(value.changedIntervals).size === value.changedIntervals.length && value.changedIntervals.every(isDateOnly))) &&
    ["all", "travel_miss", "incomplete", "none", "unknown"].some(
      (option) => option === value.completion,
    ) &&
    ["comfortable", "difficult", "unknown"].some((option) => option === value.feeling) &&
    answer(value.repeatable) &&
    safety(value.safety)
  );
}

export function isLearnToRunAction(value: unknown): value is LearnToRunAction {
  if (fields(value, ["kind"])) return value.kind === "activate";
  if (fields(value, ["kind", "input"])) return value.kind === "start" && isStart(value.input);
  if (fields(value, ["kind", "completion", "comfortableWalking", "safety"])) {
    return (
      value.kind === "restart" &&
      value.completion === "none" &&
      answer(value.comfortableWalking) &&
      safety(value.safety)
    );
  }
  return (
    fields(value, ["kind", "feedback", "choice"]) &&
    value.kind === "check" &&
    isFeedback(value.feedback) &&
    (value.choice === "repeat" || value.choice === "easier")
  );
}

function dose({ runSeconds, walkSeconds }: Rhythm, repetitions: number): OutingDose {
  return {
    runSeconds,
    walkSeconds,
    repetitions,
    totalSeconds: walkingBookendsSeconds + repetitions * (runSeconds + walkSeconds),
  };
}

export function learnToRunOpeningDose(rhythm: Rhythm | null): OutingDose | null {
  const chosen = rhythm ?? suggestedRhythm;
  if (!isRhythm(chosen)) return null;
  // Keep full cycles of the runner's rhythm within the opening example's running and interval time.
  const repetitions = Math.min(
    4,
    Math.floor(240 / chosen.runSeconds),
    Math.floor(720 / (chosen.runSeconds + chosen.walkSeconds)),
  );
  return repetitions >= 1 ? dose(chosen, repetitions) : null;
}

export function spacedDays(available: readonly Weekday[]) {
  for (const [i, first] of available.entries()) {
    for (let j = i + 1; j < available.length; j++) {
      for (const last of available.slice(j + 1)) {
        const trio = [first, available[j], last];
        if (hasSpacedRunningDays(trio)) return trio;
      }
    }
  }
  return [];
}

export function hasSpacedRunningDays(days: readonly Weekday[]): boolean {
  const selected = new Set(days);
  return (
    days.length === 3 &&
    selected.size === 3 &&
    days.every((day) => !selected.has(weekdays[(weekdays.indexOf(day) + 1) % 7]))
  );
}

const baseEvidence: Record<History, FirstBaseWeekHistory> = {
  comfortable: "comfortable_full",
  travel_miss: "travel_miss",
  other: "unknown",
};

export interface LearnToRunBaseHandoff {
  readonly revision: number;
  readonly outings: FirstBaseWeekInput["outings"];
  readonly mode: Extract<FirstBaseWeekInput["mode"], { kind: "run_walk" }>;
  readonly weeks: readonly {
    readonly start: DateOnly | null;
    readonly end: DateOnly | null;
    readonly outcome: FirstBaseWeekHistory;
  }[];
}

export function learnToRunBaseHandoff(saved: SavedLearnToRun): LearnToRunBaseHandoff {
  const { week } = saved;
  // The base timer measures the alternating intervals. Both walks sit outside that timer.
  const minutes = (week.totalSeconds - walkingBookendsSeconds) / 60;
  return {
    revision: saved.revision,
    outings: week.workouts.map(({ day }) => ({ day, minutes })),
    mode: { kind: "run_walk", runSeconds: week.runSeconds, walkSeconds: week.walkSeconds },
    weeks: saved.history.map((item, index) => {
      const start = saved.historyWeekStarts?.[index] ?? null;
      return { start, end: start === null ? null : addDays(start, 6), outcome: baseEvidence[item] };
    }),
  };
}

/** A check-in is usable as soon as the prior week's final outing has happened, through the end of this prescription. */
export function learnToRunHandoffIsCurrent(starter: SavedLearnToRun, reviewDate: DateOnly): boolean {
  const { week } = starter;
  if (!isDateOnly(reviewDate) || reviewDate > addDays(week.start, 6)) return false;
  return reviewDate >= week.start || addDays(reviewDate, 7) >= week.workouts[2].date;
}

export function isLearnToRunBaseHandoffWeeks(value: unknown): value is LearnToRunBaseHandoff["weeks"] {
  if (!Array.isArray(value) || value.length > 3) return false;
  let previousEnd: DateOnly | null = null;
  for (const item of value) {
    if (!fields(item, ["start", "end", "outcome"]) ||
        !Object.values(baseEvidence).some(outcome => outcome === item.outcome)) return false;
    if (item.start === null && item.end === null && previousEnd === null) continue;
    if (!isDateOnly(item.start) || !isDateOnly(item.end) || item.start > "9999-12-25" || item.end !== addDays(item.start, 6) ||
        (previousEnd !== null && item.start <= previousEnd)) return false;
    previousEnd = item.end;
  }
  return true;
}

function canReviewBase(history: readonly History[]) {
  return qualifyingFirstBaseWeekIndices(history.map(outcome => baseEvidence[outcome])).length >= 2;
}

function hold(reason: string): Decision {
  return { kind: "hold", reason };
}

const symptoms =
  "Pause running and follow up on the pain or concerning symptoms you reported before planning another outing.";

export function evaluateLearnToRun(
  current: SavedLearnToRun | null,
  action: LearnToRunAction,
  today: DateOnly,
): Decision {
  if (!isDateOnly(today) || !isLearnToRunAction(action)) {
    return hold("Check your answers, dates and interval lengths before previewing this week.");
  }
  if (today > "9999-12-25") return hold("Choose a date that leaves room for all seven days.");
  if (action.kind === "activate") {
    if (!current || current.revision >= Number.MAX_SAFE_INTEGER || current.week.workouts[2].date < today) {
      return hold("Review a new dated week before using it in your training calendar.");
    }
    return { kind: "preview", plan: { ...current, revision: current.revision + 1 } };
  }
  if (action.kind === "start") {
    const { input } = action;
    if (input.safety === "concern") return hold(symptoms);
    if (current) return hold("Open your saved week to review how it went.");
    if (input.startingPoint === "regular")
      return hold(
        "Use your recent running routine in Runner Setup to find a suitable starting week.",
      );
    if (input.comfortableWalking === false)
      return hold(
        "Start with walking you already find comfortable. Return when walking for the proposed outing feels manageable.",
      );
    if (
      input.startingPoint === "unknown" ||
      input.comfortableWalking === null ||
      input.safety === "unknown"
    ) {
      return hold(
        "Answer the questions about recent running, walking comfort and symptoms to preview a starting week.",
      );
    }
    if (!hasSpacedRunningDays(input.days))
      return hold(
        "Choose three days with at least one rest day between each outing, including across weekends.",
      );
    const opening = learnToRunOpeningDose(input.rhythm);
    if (!opening)
      return hold(
        "One full cycle exceeds this opening’s four minutes of running or twelve minutes of intervals. Choose the suggested rhythm or a shorter familiar cycle.",
      );
    const week = { start: today, workouts: scheduleWeekdays(today, input.days), ...opening };
    return {
      kind: "preview",
      plan: {
        version: datedHistoryVersion,
        revision: 1,
        week,
        history: [],
        historyWeekStarts: [],
        baseCheckAvailable: false,
      },
    };
  }

  if ((action.kind === "check" ? action.feedback.safety : action.safety) === "concern")
    return hold(symptoms);
  if (!current) return hold("Accept a first week before checking how it went.");
  if (current.revision >= Number.MAX_SAFE_INTEGER)
    return hold("This saved week needs review before another change.");
  const { week } = current;
  if (action.kind === "restart") {
    if (today <= week.workouts[2].date)
      return hold(
        "Your current week is still open. New dates are available after your last scheduled day.",
      );
    if (action.comfortableWalking !== true || action.safety !== "clear") {
      return hold(
        "Preview new dates when walking for the full outing feels manageable and you have checked for symptoms.",
      );
    }
    return upcomingWeek(current, today, week.repetitions, null);
  }
  const { feedback, choice } = action;
  if (today < week.workouts[2].date)
    return hold("Check in on or after your last scheduled outing for this week.");
  if (feedback.completion === "none") {
    return hold(
      "There are no outings to assess yet. After the last scheduled day, you can choose new dates for the same routine.",
    );
  }
  if (feedback.changedIntervals?.some(date => !week.workouts.some(run => run.date === date))) {
    return hold("Review the dates when your intervals changed.");
  }
  const needsEase = feedback.feeling === "difficult" || feedback.repeatable === false;
  if (
    feedback.safety === "unknown" ||
    feedback.feeling === "unknown" ||
    feedback.repeatable === null ||
    feedback.completion === "unknown"
  ) {
    return hold(
      "Keep your agreed week while you clarify which outings you completed, how they felt and whether the routine feels repeatable.",
    );
  }
  if (choice === "easier" && !needsEase)
    return hold(
      "Your check-in supports repeating your familiar week. Review that option to continue.",
    );
  if (needsEase && week.repetitions === 1) {
    return hold(
      "Each outing already has one interval. Pause and reassess what feels manageable before considering another run/walk week.",
    );
  }
  if (choice === "repeat" && !feedback.repeatable) {
    return hold(
      "Choose an easier week with fewer intervals when repeating this week feels too demanding.",
    );
  }

  const outcome: History =
    needsEase || feedback.changedIntervals?.length || feedback.completion === "incomplete"
      ? "other"
      : feedback.completion === "all"
        ? "comfortable"
        : "travel_miss";
  return upcomingWeek(current, today, week.repetitions - (choice === "easier" ? 1 : 0), outcome);
}

function upcomingWeek(
  current: SavedLearnToRun,
  today: DateOnly,
  repetitions: number,
  outcome: History | null,
): Decision {
  const { week } = current;
  const days = week.workouts.map((outing) => outing.day);
  const following = addDays(week.start, 7);
  const nextStart = today > following ? today : following;
  if (nextStart > "9999-12-25")
    return hold("These dates leave too little room for another seven-day week.");
  const workouts = scheduleWeekdays(nextStart, days);
  // A late review may omit scheduled outings. An old streak cannot establish recent readiness.
  const missedNextOuting = workouts[0].date !== scheduleWeekdays(following, days)[0].date;
  const keepHistory = outcome !== null && !missedNextOuting;
  const history = keepHistory ? [...current.history, outcome].slice(-3) : [];
  const previousStarts = current.historyWeekStarts ?? current.history.map(() => null);
  const historyWeekStarts = keepHistory ? [...previousStarts, week.start].slice(-3) : [];
  const nextDose = dose(week, repetitions);
  return {
    kind: "preview",
    plan: {
      version: datedHistoryVersion,
      revision: current.revision + 1,
      week: { start: nextStart, workouts, ...nextDose },
      history,
      historyWeekStarts,
      baseCheckAvailable: canReviewBase(history),
    },
  };
}

export function decodeSavedLearnToRun(value: unknown): SavedLearnToRun {
  const invalid = () => new Error("The saved learn-to-run week or its version needs review.");
  const common = ["version", "revision", "week", "history", "baseCheckAvailable"];
  const dated = fields(value, [...common, "historyWeekStarts"]) && value.version === datedHistoryVersion;
  if (
    !(dated || (fields(value, common) && value.version === LEARN_TO_RUN_VERSION)) ||
    !positive(value.revision) ||
    !Array.isArray(value.history) ||
    value.history.length > Math.min(3, value.revision - 1)
  )
    throw invalid();
  const history = Array.from<unknown>(value.history);
  if (
    !history.every(
      (item): item is History =>
        item === "comfortable" || item === "travel_miss" || item === "other",
    ) ||
    value.baseCheckAvailable !== canReviewBase(history)
  )
    throw invalid();
  const week = value.week;
  if (
    !fields(week, [
      "start",
      "workouts",
      "runSeconds",
      "walkSeconds",
      "repetitions",
      "totalSeconds",
    ]) ||
    !isDateOnly(week.start) ||
    week.start > "9999-12-25" ||
    !Array.isArray(week.workouts) ||
    week.workouts.length !== 3 ||
    !positive(week.repetitions) ||
    !positive(week.runSeconds) ||
    !positive(week.walkSeconds)
  )
    throw invalid();
  const rhythm = { runSeconds: week.runSeconds, walkSeconds: week.walkSeconds };
  const maximum = learnToRunOpeningDose(rhythm);
  if (
    !maximum ||
    week.repetitions > maximum.repetitions ||
    maximum.repetitions - week.repetitions > value.revision - 1
  )
    throw invalid();
  const prescribed = dose(rhythm, week.repetitions);
  if (week.totalSeconds !== prescribed.totalSeconds) throw invalid();
  const stored = Array.from<unknown>(week.workouts);
  if (
    !stored.every(
      (item): item is { day: Weekday; date: DateOnly } =>
        fields(item, ["day", "date"]) && isWeekday(item.day) && isDateOnly(item.date),
    )
  )
    throw invalid();
  const days = stored.map(({ day }) => day);
  if (!hasSpacedRunningDays(days)) throw invalid();
  const workouts = scheduleWeekdays(week.start, days);
  if (
    workouts.some(
      ({ date, day }, index) => stored[index].date !== date || stored[index].day !== day,
    )
  )
    throw invalid();
  let historyWeekStarts: (DateOnly | null)[] | undefined;
  if (dated) {
    if (!Array.isArray(value.historyWeekStarts) || value.historyWeekStarts.length !== history.length) throw invalid();
    const starts = Array.from<unknown>(value.historyWeekStarts);
    const currentStart = week.start;
    if (!starts.every((start): start is DateOnly | null => start === null || (isDateOnly(start) && start < currentStart))) throw invalid();
    for (let index = 0; index < starts.length; index++) {
      const start = starts[index];
      if (start === null) continue;
      const following = addDays(start, 7);
      const next = index + 1 < starts.length ? starts[index + 1] : currentStart;
      if (next === null || next < following || scheduleWeekdays(following, days)[0].date !== scheduleWeekdays(next, days)[0].date) throw invalid();
    }
    historyWeekStarts = starts;
  }
  return {
    version: dated ? datedHistoryVersion : LEARN_TO_RUN_VERSION,
    revision: value.revision,
    week: { start: week.start, ...prescribed, workouts },
    history,
    ...(historyWeekStarts ? { historyWeekStarts } : {}),
    baseCheckAvailable: canReviewBase(history),
  };
}
