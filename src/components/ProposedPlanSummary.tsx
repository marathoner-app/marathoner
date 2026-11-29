import { useId, useState } from "react";
import {
  metersToMiles,
  type GeneratedPlanResultV1,
  type GeneratedWorkoutTargetV1,
  type GeneratedWorkoutV1,
} from "../domain/training";

type ProposedPlanSummaryProps = {
  readonly result: GeneratedPlanResultV1;
  readonly onReviewInputs?: () => void;
  readonly onContinueReview?: () => void;
  readonly showProvenance?: boolean;
};

const dateFormatter = new Intl.DateTimeFormat("en-US", {
  dateStyle: "medium",
  timeZone: "UTC",
});

const workoutDateFormatter = new Intl.DateTimeFormat("en-US", {
  weekday: "long",
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});

function formatDate(value: string): string {
  return dateFormatter.format(new Date(`${value}T00:00:00.000Z`));
}

function formatWorkoutDate(value: string): string {
  return workoutDateFormatter.format(new Date(`${value}T00:00:00.000Z`));
}

function formatLabel(value: string): string {
  const label = value.split("_").join(" ");
  return `${label[0].toUpperCase()}${label.slice(1)}`;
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

function formatTarget(target: GeneratedWorkoutTargetV1): string {
  if (target.kind === "duration") {
    return formatDuration(target.duration);
  }

  return `${Number(metersToMiles(target.distance).toFixed(1))} mi`;
}

function workoutName(workout: GeneratedWorkoutV1): string {
  if (workout.kind === "rest") return "Rest";
  if (workout.kind === "walk_run") return "Walk/run";
  return `${formatLabel(workout.purpose)} run`;
}

function formatWeekDistance(
  workouts: readonly GeneratedWorkoutV1[],
): string {
  let totalMiles = 0;
  let timedWorkoutCount = 0;

  workouts.forEach((workout) => {
    if (workout.kind === "rest") return;
    if (workout.target.kind === "duration") {
      timedWorkoutCount += 1;
      return;
    }

    totalMiles += metersToMiles(workout.target.distance);
  });

  if (totalMiles === 0 && timedWorkoutCount > 0) {
    return "Timed workouts only";
  }

  const formattedMiles = `${Number(totalMiles.toFixed(1))} mi`;
  return timedWorkoutCount > 0
    ? `${formattedMiles}, plus timed workouts`
    : formattedMiles;
}

function phaseWeekRange(startWeek: number, endWeek: number): string {
  return startWeek === endWeek
    ? `week ${startWeek}`
    : `weeks ${startWeek}–${endWeek}`;
}

export default function ProposedPlanSummary({
  result,
  onReviewInputs,
  onContinueReview,
  showProvenance = false,
}: ProposedPlanSummaryProps) {
  const { plan } = result;
  const idPrefix = useId();
  const titleId = `${idPrefix}-title`;
  const indexId = `${idPrefix}-index`;
  const weeksId = `${idPrefix}-weeks`;
  const detailsId = `${idPrefix}-details`;
  const [selectedWeek, setSelectedWeek] = useState(plan.weeks[0]?.weekNumber ?? 1);

  return (
    <article className="proposed-plan" aria-labelledby={titleId}>
      <header className="proposed-plan-header">
        <p className="proposed-plan-status" role="status">
          Proposed plan, not active
        </p>
        <h2 id={titleId}>{plan.name}</h2>
        <p>
          Review this proposal before continuing. Nothing shown here has been
          activated or added to your calendar.
        </p>
        <dl className="proposed-plan-dates" aria-label="Proposed plan dates">
          <div>
            <dt>Schedule</dt>
            <dd>
              {plan.weeks.length} {plan.weeks.length === 1 ? "week" : "weeks"}
            </dd>
          </div>
          <div>
            <dt>Starts</dt>
            <dd>
              <time dateTime={plan.startDate}>{formatDate(plan.startDate)}</time>
            </dd>
          </div>
          <div>
            <dt>Race day</dt>
            <dd>
              <time dateTime={plan.targetRaceDate}>
                {formatDate(plan.targetRaceDate)}
              </time>
            </dd>
          </div>
          <div>
            <dt>Plan ends</dt>
            <dd>
              <time dateTime={plan.endDate}>{formatDate(plan.endDate)}</time>
            </dd>
          </div>
        </dl>
      </header>

      <nav className="proposed-plan-index" aria-labelledby={indexId}>
        <h3 id={indexId} tabIndex={-1}>
          Plan index
        </h3>
        <p className="proposed-plan-index-label">Jump to phase</p>
        <ul className="proposed-plan-phase-list">
          {plan.phases.map((phase) => (
            <li key={`${phase.phase}-${phase.startWeek}`}>
              <a href={`#${idPrefix}-week-${phase.startWeek}`}>
                <strong>{formatLabel(phase.phase)}</strong>{" "}
                <span>{phaseWeekRange(phase.startWeek, phase.endWeek)}</span>
              </a>
            </li>
          ))}
        </ul>
        <div className="proposed-plan-week-jump">
          <label htmlFor={`${idPrefix}-week-select`}>Jump to week</label>
          <div>
            <select
              id={`${idPrefix}-week-select`}
              value={selectedWeek}
              onChange={(event) => setSelectedWeek(Number(event.target.value))}
            >
              {plan.weeks.map((week) => (
                <option key={week.weekNumber} value={week.weekNumber}>
                  Week {week.weekNumber}
                </option>
              ))}
            </select>
            <a href={`#${idPrefix}-week-${selectedWeek}`}>Go to week</a>
          </div>
        </div>
      </nav>

      <section aria-labelledby={weeksId}>
        <h3 id={weeksId}>Weekly schedule</h3>
        <div className="proposed-plan-week-list">
          {plan.weeks.map((week) => (
            <section
              className="proposed-plan-week"
              key={week.weekNumber}
              aria-labelledby={`${idPrefix}-week-${week.weekNumber}`}
            >
              <h4 id={`${idPrefix}-week-${week.weekNumber}`} tabIndex={-1}>
                Week {week.weekNumber}: {formatLabel(week.phase)}
              </h4>
              <p>
                <time dateTime={week.startDate}>{formatDate(week.startDate)}</time>{" "}
                to <time dateTime={week.endDate}>{formatDate(week.endDate)}</time>
              </p>
              <p className="proposed-plan-week-distance">
                <strong>Scheduled distance:</strong>{" "}
                {formatWeekDistance(week.workouts)}
              </p>
              <ul className="proposed-plan-workouts">
                {week.workouts.map((workout) => (
                  <li key={workout.id}>
                    <time dateTime={workout.scheduledDate}>
                      {formatWorkoutDate(workout.scheduledDate)}
                    </time>
                    <span>
                      <strong>{workoutName(workout)}</strong>
                      {workout.kind !== "rest" && (
                        <>
                          {" · "}
                          <span className="proposed-plan-target">
                            {formatTarget(workout.target)}
                          </span>
                        </>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
              <a className="proposed-plan-back-to-index" href={`#${indexId}`}>
                Back to plan index
              </a>
            </section>
          ))}
        </div>
      </section>

      {showProvenance && (
        <section
          className="proposed-plan-provenance"
          aria-labelledby={detailsId}
        >
          <h3 id={detailsId}>Proposal details</h3>
          <dl>
            <div>
              <dt>Ruleset</dt>
              <dd>{plan.provenance.rulesetVersion}</dd>
            </div>
            <div>
              <dt>Generator</dt>
              <dd>{plan.provenance.generatorVersion}</dd>
            </div>
            <div>
              <dt>Plan format</dt>
              <dd>{plan.schemaVersion}</dd>
            </div>
          </dl>
        </section>
      )}

      {(onReviewInputs || onContinueReview) && (
        <div className="proposed-plan-actions">
          {onReviewInputs && (
            <button type="button" className="secondary" onClick={onReviewInputs}>
              Review inputs
            </button>
          )}
          {onContinueReview && (
            <button type="button" onClick={onContinueReview}>
              Continue review
            </button>
          )}
        </div>
      )}
    </article>
  );
}
