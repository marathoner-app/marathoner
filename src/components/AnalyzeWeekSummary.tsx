import { useLayoutEffect, useRef, useState } from "react";
import { getRunLocalDate, type DistanceUnit } from "../domain/training";
import type { TrainingProgress } from "../domain/training/trainingProgress";
import { formatDate, formatDistance, formatDuration } from "./workoutFormatting";

const shortDate = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

function periodLabel({ start, end }: TrainingProgress["current"]) {
  const first = shortDate.format(new Date(start + "T00:00:00Z"));
  if (start === end) return first;
  const last = start.slice(0, 7) === end.slice(0, 7)
    ? Number(end.slice(8))
    : shortDate.format(new Date(end + "T00:00:00Z"));
  return first + "–" + last;
}

function planCounts(outcomes: TrainingProgress["outcomes"]) {
  return ["as planned", "shortened", "planned skip", "skipped", "unconfirmed"].flatMap(label => {
    const count = outcomes.filter(item => item.label === label).length;
    return count ? [count + " " + label] : [];
  }).join(" · ");
}

function ActivityPeriod({ period, title, unit }: {
  period: TrainingProgress["current"];
  title: string;
  unit: DistanceUnit;
}) {
  return <section>
    <h3>{title} · {periodLabel(period)}</h3>
    {period.records.length === 0 ? <p>No runs logged for these dates.</p> : <>
      <p>{period.records.length} {period.records.length === 1 ? "run" : "runs"} · {formatDistance(period.distance, unit)}</p>
      <ul>{period.records.map(({ date, run }) => <li key={run.id}>
        <time dateTime={run.startedAt}>{formatDate(date)} · {new Intl.DateTimeFormat("en-US", {
          timeZone: run.timeZone, hour: "numeric", minute: "2-digit",
        }).format(new Date(run.startedAt))}</time>
        <strong>{formatDistance(run.distance, unit)} · {formatDuration(run.duration)}</strong>
      </li>)}</ul>
    </>}
  </section>;
}

function TrainingProgressRecords({ progress, unit, onClose }: {
  progress: TrainingProgress;
  unit: DistanceUnit;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const element = dialog.current;
    if (!element) return;
    element.showModal();
    return () => element.close();
  }, []);

  return <dialog ref={dialog} className="progress-records" aria-labelledby="progress-title" onCancel={onClose}>
    <header>
      <h2 id="progress-title">Weekly records</h2>
      <button type="button" onClick={onClose}>Close</button>
    </header>
    <div className="progress-records-body" tabIndex={0} role="region" aria-label="Activity and plan details">
      <p>Totals include every logged run on its local date, including runs outside your plan.</p>
      <ActivityPeriod period={progress.current} title="This week" unit={unit} />
      <ActivityPeriod period={progress.previous} title="Same days last week" unit={unit} />
      {progress.outcomes.length > 0 && <section>
        <h3>This week’s plan through today</h3>
        <ul>{progress.outcomes.map(({ workout, run, result, label }) =>
          <li key={workout.id}>
            <time dateTime={workout.scheduledDate}>{formatDate(workout.scheduledDate)} · {label}</time>
            {run && <strong>Logged {formatDate(getRunLocalDate(run))} · {result?.comparison ?? formatDistance(run.distance, unit)}</strong>}
          </li>
        )}</ul>
        {progress.outcomes.some(item => item.label === "unconfirmed") &&
          <p>Unconfirmed means there isn’t enough information to tell how the workout went. It doesn’t count as skipped.</p>}
      </section>}
    </div>
  </dialog>;
}


export default function AnalyzeWeekSummary({ progress, distanceUnit, editing }: {
  progress: TrainingProgress;
  distanceUnit: DistanceUnit;
  editing?: boolean;
}) {
  const [showRecords, setShowRecords] = useState(false);
  const { current, previous, outcomes } = progress;
  return <>
    <div className="progress-heading">
      <h2 id="analyze-summary-heading">Training summary</h2>
      <button type="button" aria-haspopup="dialog" disabled={editing}
        aria-label="View records" onClick={() => setShowRecords(true)}><span>View </span>records</button>
    </div>
    <section className="analyze-summary-group" aria-labelledby="analyze-this-week-heading">
      <div className="progress-period">
        <h3 id="analyze-this-week-heading">This week</h3>
        <span>{periodLabel(current)}</span>
      </div>
      <dl className="analyze-cards">
        <div className="analyze-card"><dt>Distance</dt><dd>{formatDistance(current.distance, distanceUnit)}</dd></div>
        <div className="analyze-card"><dt>Runs</dt><dd>{current.records.length}</dd></div>
      </dl>
      {current.records.length > 0 && previous.records.length > 0 &&
        <p className="progress-comparison">Last week · {periodLabel(previous)} · <strong>{formatDistance(previous.distance, distanceUnit)}</strong></p>}
      {outcomes.length > 0 && <p className="progress-outcomes">Plan · {planCounts(outcomes)}</p>}
    </section>
    {showRecords && <TrainingProgressRecords progress={progress} unit={distanceUnit} onClose={() => setShowRecords(false)} />}
  </>;
}
