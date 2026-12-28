import type { ExplainWorkout } from "../domain/guidance/workoutPurpose";
import { formatDate, formatDistance, formatDuration } from "./workoutFormatting";
import { linkedRun, weekOutcomes, workoutResult } from "../domain/training/workoutOutcome";
import type { CompletedRun } from "../domain/training/types";
import { developmentWeekPlanIds, isOptionalFiveDayRun, isPlannedSkip } from "../domain/training/developmentWeekIds";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  createDistanceMeters,
  type DateOnly,
  type DistanceUnit,
  type PlannedWorkout,
  type TrainingPlan,
} from "../domain/training";

type CalendarProps = {
  readonly planAction?: ReactNode;
  readonly explainWorkout?: ExplainWorkout;
  readonly runs?: readonly CompletedRun[];
  readonly plan: TrainingPlan | null;
  readonly workouts: readonly PlannedWorkout[];
  readonly distanceUnit: DistanceUnit;
  readonly today?: DateOnly;
  readonly initialWorkout?: PlannedWorkout | null;
  readonly initialDate?: DateOnly;
};

const dateRangeFormatter = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});

const weekdayFormatter = new Intl.DateTimeFormat("en-US", {
  weekday: "short",
  timeZone: "UTC",
});

function addDays(date: string, numberOfDays: number): string {
  const value = new Date(`${date}T00:00:00.000Z`);
  value.setUTCDate(value.getUTCDate() + numberOfDays);
  return value.toISOString().slice(0, 10);
}

function daysBetween(start: string, end: string): number {
  return Math.floor(
    (Date.parse(`${end}T00:00:00.000Z`) -
      Date.parse(`${start}T00:00:00.000Z`)) /
      86_400_000,
  );
}

function workoutLabel(workout: PlannedWorkout): string {
  if (isOptionalFiveDayRun(workout)) return "Optional easy run";
  if (workout.kind === "rest") return "Rest";
  if (workout.kind === "walk_run") return "Walk/run";
  return `${formatLabel(workout.purpose)} run`;
}

function formatLabel(value: string): string {
  const label = value.split("_").join(" ");
  return `${label[0].toUpperCase()}${label.slice(1)}`;
}

function formatShortDate(value: string): string {
  return dateRangeFormatter.format(new Date(`${value}T00:00:00.000Z`));
}

function formatWeekday(value: string): string {
  return weekdayFormatter.format(new Date(`${value}T00:00:00.000Z`));
}

function workoutTarget(
  workout: PlannedWorkout,
  distanceUnit: DistanceUnit,
): string | null {
  if (workout.kind === "rest") return null;

  const targets: string[] = [];
  if (workout.targetDistance !== undefined) {
    targets.push(formatDistance(workout.targetDistance, distanceUnit));
  }
  if (workout.targetDuration !== undefined) {
    targets.push(formatDuration(workout.targetDuration));
  }

  return targets.length === 0 ? null : targets.join(" · ");
}

function workoutStatusLabel(workout: PlannedWorkout): string {
  if (isPlannedSkip(workout)) return "Planned skip";
  if (workout.status === "planned") return "Scheduled";
  return formatLabel(workout.status);
}

function workoutColorClass(workout: PlannedWorkout): string {
  if (workout.kind === "rest") return "rest-day";
  if (workout.kind === "walk_run") return "easy-run";
  return `${workout.purpose.replace("_", "-")}-run`;
}

function workoutStatusMark(workout: PlannedWorkout): string {
  if (workout.status === "completed") return "✓";
  if (workout.status === "skipped") return "–";
  return "○";
}

export default function Calendar({
  planAction,
  explainWorkout,
  plan,
  runs = [],
  workouts,
  distanceUnit,
  initialDate,
  initialWorkout,
  today,
}: CalendarProps) {
  const openingId = initialWorkout && initialWorkout.planId === plan?.id && initialWorkout.userId === plan.userId
    ? initialWorkout.id : null;
  const [selectedId, setSelectedId] = useState<PlannedWorkout["id"] | null>(openingId);
  const selectedWorkout = selectedId === null ? null : workouts.find(item =>
    item.id === selectedId && item.planId === plan?.id && item.userId === plan.userId
  ) ?? null;
  const purpose = selectedWorkout && explainWorkout?.(selectedWorkout);
  const [selectedWeek, setSelectedWeek] = useState(1);
  const workoutDialogHeadingRef = useRef<HTMLHeadingElement>(null);
  const workoutDialogCloseRef = useRef<HTMLButtonElement>(null);
  const workoutTriggerRef = useRef<HTMLButtonElement | null>(null);
  const weekCount = useMemo(() => {
    if (plan === null) return 0;
    const calendarEndDate = plan.endDate ?? plan.targetRaceDate;
    if (calendarEndDate === undefined) return 0;
    return Math.max(
      1,
      Math.ceil((daysBetween(plan.startDate, calendarEndDate) + 1) / 7),
    );
  }, [plan]);
  const initialWeek = useMemo(() => {
    if (plan === null || initialDate === undefined) return 1;

    const weekForDate =
      Math.floor(daysBetween(plan.startDate, initialDate) / 7) + 1;
    return Math.min(weekCount, Math.max(1, weekForDate));
  }, [initialDate, plan, weekCount]);

  useEffect(() => {
    setSelectedWeek(initialWeek);
    setSelectedId(openingId);
  }, [initialWeek, plan?.id, openingId]);

  useEffect(() => {
    if (selectedWorkout?.id) {
      workoutDialogHeadingRef.current?.focus();
      return;
    }

    // A removed workout must stay closed if it returns in a later snapshot.
    setSelectedId(null);
    if (workoutTriggerRef.current?.isConnected) {
      workoutTriggerRef.current.focus();
    }
  }, [selectedWorkout?.id]);

  const closeWorkoutDetails = () => setSelectedId(null);

  if (plan === null) {
    return (
      <div className="plan-container training-page">
        <div className="training-page-header">
          <h1>Plan</h1>
        </div>
        <p className="training-empty-state">
          No training plan yet. Your plan will appear here once it has been created.
        </p>
      </div>
    );
  }

  const weekStart = addDays(plan.startDate, (selectedWeek - 1) * 7);
  const weekEnd = addDays(weekStart, 6);
  const weekWorkouts = workouts
    .filter(
      (workout) =>
        workout.planId === plan.id &&
        workout.scheduledDate >= weekStart &&
        workout.scheduledDate <= weekEnd,
    )
    .slice()
    .sort((left, right) =>
      left.scheduledDate.localeCompare(right.scheduledDate),
    );
  const requiredWorkouts = weekWorkouts.filter(workout => !isOptionalFiveDayRun(workout) && !isPlannedSkip(workout));
  const targetDistance = requiredWorkouts.reduce(
    (total, workout) =>
      total +
      (workout.kind === "rest" || workout.targetDistance === undefined
        ? 0
        : workout.targetDistance),
    0,
  );
  const targetSeconds = requiredWorkouts.reduce((total, workout) =>
    total + (workout.kind === "rest" ? 0 : workout.targetDuration ?? 0), 0);
  const timedWeek = targetDistance === 0 && targetSeconds > 0;
  const trainingWorkouts = requiredWorkouts.filter(
    (workout) => workout.kind !== "rest",
  );
  const completedWorkoutCount = trainingWorkouts.filter(
    (workout) => workout.status === "completed",
  ).length;
  const phases = Array.from(
    new Set(weekWorkouts.map((workout) => formatLabel(workout.phase))),
  );
  const phaseSummary = phases.length > 0 ? phases.join(" / ") : "Not scheduled";
  function resultFor(workout: PlannedWorkout) {
    const run = linkedRun(workout, runs);
    return run && workoutResult(workout, run, distanceUnit);
  }
  const selectedResult = selectedWorkout && resultFor(selectedWorkout);
  const showOutcomes = trainingWorkouts.some(workout => {
    const result = resultFor(workout);
    return result && result.outcome !== "as_planned";
  });
  const raceOutcome = plan.raceOutcome;
  const raceDate = plan.targetRaceDate;
  function raceLabel(workout: PlannedWorkout) {
    if (!raceOutcome || workout.scheduledDate !== raceDate || workout.kind !== "run") return;
    return { finished: "Reported finish", partial: "Did not finish", missed: "Did not start" }[raceOutcome];
  }
  const progressSummary =
    weekWorkouts.length === 0
      ? "No workouts scheduled"
      : trainingWorkouts.length === 0
      ? "Rest week"
      : plan.id === developmentWeekPlanIds.threeDay || raceOutcome
      ? `${trainingWorkouts.filter(workout => linkedRun(workout, runs)).length} of ${trainingWorkouts.length} logged in Track`
      : showOutcomes ? weekOutcomes(trainingWorkouts, runs, distanceUnit)
      : `${completedWorkoutCount} of ${trainingWorkouts.length} workouts complete`;

  return (
    <div className="plan-container training-page">
      <div className="training-page-header">
        <h1>Plan</h1>
        <p>{plan.name}</p>
      </div>
      <div className="plan-sheet training-primary-surface">
      <div className="plan-header">
        <div className="plan-heading">
          <h2 className="section-heading">
            Week {selectedWeek} <span className="plan-week-count">of {weekCount}</span>
          </h2>
          <p className="plan-week-dates">
            <time dateTime={weekStart}>{formatShortDate(weekStart)}</time>
            {"–"}
            <time dateTime={weekEnd}>{formatShortDate(weekEnd)}</time>
          </p>
        </div>

        {planAction}
        {weekCount > 1 && <nav className="plan-week-controls" aria-label="Training week navigation">
          <button
            type="button"
            aria-label="Previous week"
            onClick={() => setSelectedWeek((week) => week - 1)}
            disabled={selectedWeek === 1}
          >
            <svg className="plan-chevron" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
              <path d="m15 18-6-6 6-6" />
            </svg>
          </button>
          <label>
            <span className="plan-visually-hidden">Jump to week</span>
            <select
              aria-label="Training week"
              className="week-selector"
              value={selectedWeek}
              onChange={(event) => setSelectedWeek(Number(event.target.value))}
            >
              {Array.from({ length: weekCount }, (_, index) => (
                <option key={index + 1} value={index + 1}>
                  Week {index + 1}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            aria-label="Next week"
            onClick={() => setSelectedWeek((week) => week + 1)}
            disabled={selectedWeek === weekCount}
          >
            <svg className="plan-chevron" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
              <path d="m9 18 6-6-6-6" />
            </svg>
          </button>
        </nav>}
      </div>

        <dl className="plan-week-summary" aria-label="Selected week summary">
          <div>
            <dt>Phase</dt>
            <dd>{phaseSummary}</dd>
          </div>
          <div>
            <dt>{timedWeek ? "Target time" : "Target distance"}</dt>
            <dd>
              {timedWeek ? formatDuration(targetSeconds) : formatDistance(createDistanceMeters(targetDistance), distanceUnit)}
            </dd>
          </div>
          <div>
            <dt>Progress</dt>
            <dd>{progressSummary}</dd>
          </div>
        </dl>

      {weekWorkouts.length === 0 ? (
        <p className="training-empty-state">No workouts are scheduled this week.</p>
      ) : (
        <ol className="plan-grid" aria-label={`Workouts for week ${selectedWeek}`}>
          {weekWorkouts.map((workout) => {
            const result = resultFor(workout);
            const full = !result || result.outcome === "as_planned";
            return <li key={workout.id}>
              <button
                type="button"
                aria-current={today === workout.scheduledDate ? "date" : undefined}
                ref={node => {
                  if (node && workout.id === selectedId) workoutTriggerRef.current = node;
                }}
                className={`plan-day ${workoutColorClass(workout)} ${workout.status}`}
                onClick={(event) => {
                  workoutTriggerRef.current = event.currentTarget;
                  setSelectedId(workout.id);
                }}
              >
                <span className="plan-day-date">
                  <time dateTime={workout.scheduledDate}>
                    <span className="plan-day-weekday">
                      {today === workout.scheduledDate ? "Today" : formatWeekday(workout.scheduledDate)}
                    </span>
                    <span className="plan-day-month-day" aria-hidden="true">
                      {workout.scheduledDate.slice(-2)}
                    </span>
                    <span className="plan-visually-hidden">
                      {formatShortDate(workout.scheduledDate)}
                    </span>
                  </time>
                </span>
                <span className="plan-day-content">
                  <span className="plan-day-workout">{workoutLabel(workout)}</span>
                  {workout.kind !== "rest" && (
                    <span className="plan-day-meta">
                      {result?.comparison ?? workoutTarget(workout, distanceUnit) ?? "No training target"}
                    </span>
                  )}
                </span>
                <span className={`plan-day-status ${workout.status}`}>
                  <span className="plan-day-status-mark" aria-hidden="true">
                    {raceLabel(workout) ? raceOutcome === "finished" ? "✓" : "–" : full ? workoutStatusMark(workout) : "•"}
                  </span>
                  <span>{raceLabel(workout) ?? result?.label ?? workoutStatusLabel(workout)}</span>
                </span>
                <span className="plan-day-open" aria-hidden="true">
                  <svg className="plan-chevron" viewBox="0 0 24 24" focusable="false">
                    <path d="m9 18 6-6-6-6" />
                  </svg>
                </span>
              </button>
            </li>;
          })}
        </ol>
      )}
      </div>

      {selectedWorkout && (
        <div
          className="plan-modal-overlay"
          onClick={closeWorkoutDetails}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              event.stopPropagation();
              closeWorkoutDetails();
              return;
            }

            if (event.key === "Tab") {
              event.preventDefault();
              workoutDialogCloseRef.current?.focus();
            }
          }}
        >
          <div
            className="plan-modal-content"
            role="dialog"
            aria-modal="true"
            aria-labelledby="workout-detail-title"
            aria-describedby={purpose ? "workout-detail-purpose" : undefined}
            onClick={(event) => event.stopPropagation()}
          >
            <h3
              id="workout-detail-title"
              ref={workoutDialogHeadingRef}
              tabIndex={-1}
            >
              {workoutLabel(selectedWorkout)}
            </h3>
            <p className="plan-modal-date">
              <time dateTime={selectedWorkout.scheduledDate}>
                {formatDate(selectedWorkout.scheduledDate)}
              </time>
            </p>
            {selectedWorkout.kind !== "rest" &&
              (selectedWorkout.targetDistance !== undefined ||
              selectedWorkout.targetDuration !== undefined ? (
                <dl
                  className="plan-workout-details plan-workout-targets"
                  aria-label="Workout targets"
                >
                  {selectedWorkout.targetDistance !== undefined && (
                    <div>
                      <dt>Target distance</dt>
                      <dd>
                        {formatDistance(
                          selectedWorkout.targetDistance,
                          distanceUnit,
                        )}
                      </dd>
                    </div>
                  )}
                  {selectedWorkout.targetDuration !== undefined && (
                    <div>
                      <dt>Target time</dt>
                      <dd>{formatDuration(selectedWorkout.targetDuration)}</dd>
                    </div>
                  )}
                </dl>
              ) : (
                <p className="plan-workout-missing-target">No training target</p>
              ))}
            {purpose && <p id="workout-detail-purpose">{purpose}</p>}
            {selectedResult && <p>{selectedResult.comparison} recorded. {selectedResult.outcome !== "as_planned" &&
              "Your schedule hasn’t changed. Review this match in Track."}</p>}
            {selectedWorkout.notes && (
              <div className="plan-workout-notes">
                <h4>Workout notes</h4>
                <p>{selectedWorkout.notes}</p>
              </div>
            )}
            <dl
              className="plan-workout-details plan-workout-context"
              aria-label="Workout context"
            >
              <div>
                <dt>Status</dt>
                <dd>{raceLabel(selectedWorkout) ?? selectedResult?.label ?? workoutStatusLabel(selectedWorkout)}</dd>
              </div>
              <div>
                <dt>Phase</dt>
                <dd>{formatLabel(selectedWorkout.phase)}</dd>
              </div>
            </dl>
            <button
              ref={workoutDialogCloseRef}
              type="button"
              onClick={closeWorkoutDetails}
            >
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
