import { useState } from "react";
import { linkedRun, weekOutcomes, workoutResult, assessmentLabels } from "../domain/training/workoutOutcome";
import { addDays } from "../domain/training/rehearsalWeekCalendar";
import type { CompletedRun, PlannedWorkout, WorkoutAssessment } from "../domain/training/types";
import type { DistanceUnit } from "../domain/training/units";
import type { DateOnly } from "../domain/training/dates";
import type { TrainingDataContextValue } from "../training/TrainingDataContext";
import "./WorkoutReview.css";

const dateLabel = new Intl.DateTimeFormat("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });

export interface ReviewProps {
  unit: DistanceUnit;
  update: TrainingDataContextValue["updateRun"];
  disabled?: boolean;
}

export function WorkoutReview({ workout, run, unit, update, disabled, showDate }: ReviewProps & {
  workout: PlannedWorkout; run: CompletedRun; showDate?: boolean;
}) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(false);
  const result = workoutResult(workout, run, unit);
  if (!result) return null;

  async function answer(workoutAssessment: WorkoutAssessment) {
    setSaving(true);
    setError(false);
    try {
      const saved = await update(run.id, { workoutAssessment });
      if (saved.workoutAssessment !== workoutAssessment || saved.plannedWorkoutId !== workout.id ||
          saved.plannedWorkoutPlanId !== workout.planId) setError(true);
    } catch {
      setError(true);
    } finally {
      setSaving(false);
    }
  }

  return <>
    <details className="workout-review" open={!result.outcome || error}>
      <summary>{showDate && <time dateTime={workout.scheduledDate}>{dateLabel.format(new Date(workout.scheduledDate + "T12:00:00Z"))} · </time>}
        {result.comparison} · <strong>{result.label}</strong>
      </summary>
      <p>How did it go? Reaching a time limit or a small watch difference can still count as planned.</p>
      <div role="group" aria-label={"Workout on " + workout.scheduledDate}>
        {(["as_planned", "shortened"] as const).map(value =>
          <button type="button" key={value} aria-pressed={run.workoutAssessment === value}
            disabled={disabled || saving || run.workoutAssessment === value}
            onClick={() => void answer(value)}>{assessmentLabels[value]}</button>)}
      </div>
      {error && <p role="alert">Couldn’t confirm your answer. Check the match and try again.</p>}
      {saving && <p role="status">Saving…</p>}
    </details>
    {!showDate && result.outcome !== "as_planned" && <p className="workout-assurance">
      Your run counts once. Your schedule stays the same. Nothing to make up.
    </p>}
  </>;
}

export function WeekReview({ workouts, runs, end, ...props }: ReviewProps & {
  workouts: readonly PlannedWorkout[]; runs: readonly CompletedRun[]; end: DateOnly;
}) {
  const start = addDays(end, -6);
  const week = workouts.filter(w => w.scheduledDate >= start && w.scheduledDate <= end);
  const rows = week.flatMap(workout => {
    const run = linkedRun(workout, runs);
    const result = run && workoutResult(workout, run, props.unit);
    if (!run || !result || (!run.workoutAssessment && result.outcome)) return [];
    return [<WorkoutReview key={run.id} workout={workout} run={run} showDate {...props} />];
  });
  if (!rows.length) return null;
  return <section aria-label="Matched workouts" className="week-review">
    <h3 aria-live="polite">{weekOutcomes(week, runs, props.unit)}</h3>
    {rows}
    <p>Your schedule hasn’t changed. No extra miles or minutes were added.</p>
  </section>;
}
