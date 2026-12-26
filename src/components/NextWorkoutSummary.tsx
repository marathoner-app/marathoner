import type { ExplainWorkout } from "../domain/guidance/workoutPurpose";
import type { WeekUpdate } from "../training/usePublishedWeek";
import { useId } from "react";
import {
  metersToKilometers,
  metersToMiles,
  type DistanceUnit,
  type PlannedWorkout,
  type TrainingPlan,
} from "../domain/training";

type NextWorkoutSummaryProps = {
  readonly explainWorkout?: ExplainWorkout;
  readonly weekUpdate?: WeekUpdate;
  readonly onRefreshCalendar?: () => void;
  readonly plan: TrainingPlan | null;
  readonly optionalRuns?: readonly PlannedWorkout[];
  readonly workout: PlannedWorkout | null;
  readonly distanceUnit: DistanceUnit;
  readonly onOpenPlan: () => void;
};

const dateFormatter = new Intl.DateTimeFormat("en-US", {
  dateStyle: "full",
  timeZone: "UTC",
});

function formatDate(value: string): string {
  return dateFormatter.format(new Date(`${value}T00:00:00.000Z`));
}

function formatLabel(value: string): string {
  const label = value.split("_").join(" ");
  return `${label[0].toUpperCase()}${label.slice(1)}`;
}

function workoutName(workout: PlannedWorkout): string {
  if (workout.kind === "rest") return "Rest day";
  if (workout.kind === "walk_run") return "Walk/run";
  return `${formatLabel(workout.purpose)} run`;
}

function formatDuration(totalSeconds: number): string {
  const hours = Math.floor(totalSeconds / 3_600);
  const minutes = Math.floor((totalSeconds % 3_600) / 60);
  const seconds = totalSeconds % 60;
  const parts: string[] = [];

  if (hours > 0) parts.push(`${hours} hr`);
  if (minutes > 0) parts.push(`${minutes} min`);
  if (seconds > 0) parts.push(`${seconds} sec`);

  return parts.join(" ");
}

function workoutTarget(
  workout: PlannedWorkout,
  distanceUnit: DistanceUnit,
): { distance: { value: number; unit: string } | null; duration: string | null } | null {
  if (workout.kind === "rest") return null;

  let distance: { value: number; unit: string } | null = null;
  if (workout.targetDistance !== undefined) {
    const value =
      distanceUnit === "mile"
        ? metersToMiles(workout.targetDistance)
        : metersToKilometers(workout.targetDistance);
    distance = {
      value: Number(value.toFixed(1)),
      unit: distanceUnit === "mile" ? "mi" : "km",
    };
  }
  const duration = workout.targetDuration === undefined
    ? null
    : formatDuration(workout.targetDuration);

  return distance === null && duration === null ? null : { distance, duration };
}

export default function NextWorkoutSummary({
  explainWorkout,
  weekUpdate,
  onRefreshCalendar,
  plan,
  workout,
  optionalRuns = [],
  distanceUnit,
  onOpenPlan,
}: NextWorkoutSummaryProps) {
  const titleId = `${useId()}-title`;

  if (weekUpdate) {
    return <section className="next-workout-summary" aria-label="Next workout">
      <p role="status">
        {weekUpdate === "saving" ? "Saving your week…" : "Week saved. Updating your next workout…"}
      </p>
      {weekUpdate === "saved" && onRefreshCalendar && (
        <button type="button" onClick={onRefreshCalendar}>Refresh calendar</button>
      )}
    </section>;
  }

  if (plan === null) {
    return (
      <section className="next-workout-summary empty" aria-labelledby={titleId}>
        <p className="next-workout-label">Next workout</p>
        <h2 id={titleId}>No active plan yet</h2>
        <p>Your next workout will appear here after a plan is approved.</p>
        <button type="button" onClick={onOpenPlan}>
          Open Plan
        </button>
      </section>
    );
  }

  const extras = optionalRuns.map(run => {
    const distance = workoutTarget(run, distanceUnit)?.distance;
    return <p key={run.id}>Optional · {formatDate(run.scheduledDate)}
      {distance && " · " + distance.value + " " + distance.unit}</p>;
  });
  if (workout === null) {
    return (
      <section className="next-workout-summary empty" aria-labelledby={titleId}>
        <p className="next-workout-label">Next workout</p>
        <h2 id={titleId}>{extras.length ? "No required runs left" : "No upcoming planned workouts"}</h2>
        {extras.length ? extras : <p>{plan.name} has no remaining planned workout on the calendar.</p>}
        <button type="button" onClick={onOpenPlan}>
          Open Plan
        </button>
      </section>
    );
  }

  const target = workoutTarget(workout, distanceUnit);
  const purpose = explainWorkout?.(workout);

  return (
    <section className="next-workout-summary" aria-labelledby={titleId}>
      <p className="next-workout-label">Next workout</p>
      <h2 id={titleId}>{workoutName(workout)}</h2>
      <p>
        <time dateTime={workout.scheduledDate}>
          {formatDate(workout.scheduledDate)}
        </time>
      </p>
      {target !== null && (
        <dl className="next-workout-target">
          {target.distance !== null && (
            <div className="next-workout-target-part next-workout-target-distance">
              <dt>Target distance</dt>
              <dd>
                <span className="next-workout-target-value">{target.distance.value}</span>{" "}
                <span className="next-workout-target-unit">{target.distance.unit}</span>
              </dd>
            </div>
          )}
          {target.duration !== null && (
            <div className="next-workout-target-part next-workout-target-duration">
              <dt>Target duration</dt>
              <dd>{target.duration}</dd>
            </div>
          )}
        </dl>
      )}
      {workout.notes?.trim() && <p className="next-workout-instructions">{workout.notes}</p>}
      {purpose && <p className="next-workout-purpose">{purpose}</p>}
      {extras}
      <button type="button" onClick={onOpenPlan}>
        View workout
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M5 12h14m-6-6 6 6-6 6" />
        </svg>
      </button>
    </section>
  );
}
