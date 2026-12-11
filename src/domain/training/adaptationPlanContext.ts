import type {
  AdaptationEvaluationRulesV1,
  AdaptationWeekKind,
} from "./adaptationEvaluation.js";
import { createDateOnly, type DateOnly } from "./dates.js";
import type { DeterministicPlanRulesV1 } from "./deterministicPlanGenerator.js";
import type { TrainingPlan } from "./types.js";

export interface AdaptationPlanContext {
  readonly currentCoreWeek: number;
  readonly currentWeekKind: AdaptationWeekKind;
  readonly nextWeekKind: AdaptationWeekKind;
  readonly nextWeekIntroducesProgression: boolean;
}

export interface DeriveAdaptationPlanContextRequest {
  readonly plan: TrainingPlan;
  readonly evaluationDate: DateOnly;
  readonly basePlanRules: {
    readonly coreWeekKinds: readonly AdaptationWeekKind[];
    readonly rules: Pick<
      DeterministicPlanRulesV1,
      "positionPurposes" | "leadInWeek" | "coreWeeks"
    >;
  };
  readonly adaptationRules: Pick<
    AdaptationEvaluationRulesV1,
    "supportedCoreWeeks"
  >;
}

export type AdaptationPlanContextResult =
  | {
      readonly kind: "ready";
      readonly context: AdaptationPlanContext;
    }
  | {
      readonly kind: "not_ready";
      readonly code: string;
      readonly message: string;
    };

const DAY_MILLISECONDS = 24 * 60 * 60 * 1_000;

function calendarDay(value: DateOnly): number {
  return Date.parse(`${value}T00:00:00.000Z`) / DAY_MILLISECONDS;
}

function dateForCalendarDay(day: number): DateOnly {
  return createDateOnly(new Date(day * DAY_MILLISECONDS).toISOString().slice(0, 10));
}

export function prescribedWeekContaining(planStartDate: DateOnly, date: DateOnly) {
  const planStart = calendarDay(planStartDate);
  const weekIndex = Math.floor((calendarDay(date) - planStart) / 7);
  const firstDay = planStart + weekIndex * 7;
  return {
    weekNumber: weekIndex + 1,
    startDate: dateForCalendarDay(firstDay),
    endDate: dateForCalendarDay(firstDay + 6),
  };
}

function notReady(
  code: string,
  message: string,
): AdaptationPlanContextResult {
  return { kind: "not_ready", code, message };
}

function weeklyDistance(
  week: DeterministicPlanRulesV1["coreWeeks"][number],
): number {
  return week.distancesMetersByPosition.reduce(
    (total, distance) => total + distance,
    0,
  );
}

export function deriveAdaptationPlanContext({
  plan,
  evaluationDate,
  basePlanRules,
  adaptationRules,
}: DeriveAdaptationPlanContextRequest): AdaptationPlanContextResult {
  if (plan.targetRaceDate === undefined) {
    return notReady("plan_without_target_race", "This race-specific check requires a marathon date.");
  }
  const planStartDay = calendarDay(plan.startDate);
  const targetRaceDay = calendarDay(plan.targetRaceDate);
  const inclusivePreRaceDays = targetRaceDay - planStartDay + 1;
  if (
    inclusivePreRaceDays <= 0 ||
    !Number.isInteger(inclusivePreRaceDays / 7)
  ) {
    return notReady(
      "session_plan_horizon_invalid",
      "The session plan dates do not form whole training weeks through race day.",
    );
  }

  const coreWeeks = basePlanRules.rules.coreWeeks;
  if (
    coreWeeks.length === 0 ||
    basePlanRules.coreWeekKinds.length !== coreWeeks.length
  ) {
    return notReady(
      "session_plan_rules_invalid",
      "The pinned base-plan packet does not contain matching core-week context.",
    );
  }

  const preRaceWeekCount = inclusivePreRaceDays / 7;
  const leadInWeekCount = preRaceWeekCount - coreWeeks.length;
  if (leadInWeekCount < 0) {
    return notReady(
      "session_plan_horizon_invalid",
      "The session plan is shorter than the pinned base-plan core.",
    );
  }

  const { weekNumber: planWeekNumber } = prescribedWeekContaining(
    plan.startDate,
    evaluationDate,
  );
  const currentCoreWeek = planWeekNumber - leadInWeekCount;
  const { minimum, maximum } = adaptationRules.supportedCoreWeeks;
  if (
    planWeekNumber < 1 ||
    currentCoreWeek < minimum ||
    currentCoreWeek > maximum
  ) {
    return notReady(
      "session_plan_week_unsupported",
      "The trigger falls outside the core weeks supported by the pinned adaptation draft.",
    );
  }

  const nextCoreWeek = currentCoreWeek + 1;
  const currentWeekKind = basePlanRules.coreWeekKinds[currentCoreWeek - 1];
  const nextWeekKind = basePlanRules.coreWeekKinds[nextCoreWeek - 1];
  const nextWeekRule = coreWeeks[nextCoreWeek - 1];
  if (
    currentWeekKind === undefined ||
    nextWeekKind === undefined ||
    nextWeekRule === undefined
  ) {
    return notReady(
      "session_plan_week_context_missing",
      "The pinned base-plan packet has no complete current-and-next-week context for this trigger.",
    );
  }

  const longRunPosition = basePlanRules.rules.positionPurposes.indexOf("long");
  const earlierWeeks = [
    ...(leadInWeekCount > 0 ? [basePlanRules.rules.leadInWeek] : []),
    ...coreWeeks.slice(0, nextCoreWeek - 1),
  ];
  if (
    longRunPosition < 0 ||
    earlierWeeks.length === 0 ||
    nextWeekRule.distancesMetersByPosition[longRunPosition] === undefined ||
    earlierWeeks.some(
      (week) => week.distancesMetersByPosition[longRunPosition] === undefined,
    )
  ) {
    return notReady(
      "session_plan_progression_context_missing",
      "The pinned base-plan packet cannot determine weekly and long-run progression for this trigger.",
    );
  }

  const previousWeeklyHigh = Math.max(...earlierWeeks.map(weeklyDistance));
  const previousLongRunHigh = Math.max(
    ...earlierWeeks.map(
      (week) => week.distancesMetersByPosition[longRunPosition] as number,
    ),
  );
  const nextLongRun = nextWeekRule.distancesMetersByPosition[
    longRunPosition
  ] as number;

  return {
    kind: "ready",
    context: {
      currentCoreWeek,
      currentWeekKind,
      nextWeekKind,
      nextWeekIntroducesProgression:
        weeklyDistance(nextWeekRule) > previousWeeklyHigh ||
        nextLongRun > previousLongRunHigh,
    },
  };
}
