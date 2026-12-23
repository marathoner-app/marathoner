import { useState } from "react";
import type { DateOnly } from "../domain/training/dates";
import type { FourDayCalendar } from "../domain/training/fourDayCalendar";
import { datedWeek, datePreview, type FourDayDateChange } from "../domain/training/fourDayDateChange";
import { formatDate } from "./workoutFormatting";

interface Props {
  calendar: FourDayCalendar;
  today: DateOnly;
  changes: FourDayDateChange[];
  unavailable: DateOnly[];
  secondsPerMile: number | null;
  save: (decision: FourDayDateChange) => void;
  cancel: () => void;
}

export default function FourDayDateReview({ calendar, today, changes, unavailable, secondsPerMile, save, cancel }: Props) {
  const [weekNumber, setWeekNumber] = useState<number>();
  const [date, setDate] = useState<DateOnly>();
  const [confirmed, setConfirmed] = useState(false);
  const [skip, setSkip] = useState(false);
  const weeks = calendar.weeks.filter(w => !w.race && w.dates[3] > today);
  const week = weeks.find(w => w.number === weekNumber) ?? weeks[0];
  if (!week) return <p>There are no more training weeks before race week.</p>;
  const outings = datedWeek(week, changes);
  const candidates = outings.slice(0, 3).filter(run => !run.changed && run.date > today);
  const preview = date && datePreview(calendar, date, changes, unavailable);
  const replacement = preview?.replacement;
  function select(day?: DateOnly) {
    setDate(day);
    setConfirmed(false);
    setSkip(false);
  }
  return <>
    <label>Training week to change
      <select value={week.number} onChange={e => { setWeekNumber(Number(e.target.value)); select(); }}>
        {weeks.map(w => <option key={w.number} value={w.number}>Week {w.number} · {formatDate(w.dates[0])} to {formatDate(w.dates[3])}</option>)}
      </select>
    </label>
    {outings.filter(run => run.changed).map(run => <p key={run.originalDate}>
      {formatDate(run.originalDate)} · {run.skipped ? "Planned skip" : "Moved to " + formatDate(run.date)}
    </p>)}
    {candidates.length ? <label>Which run can’t you make?
      <select value={date ?? ""} onChange={e => select(candidates.find(run => run.date === e.target.value)?.date)}>
        <option value="">Choose an easy run</option>
        {candidates.map(run => <option key={run.date} value={run.date}>{formatDate(run.date)} · {run.miles} mi</option>)}
      </select>
    </label> : <p>No upcoming easy runs left to change this week.</p>}
    {preview && <article className="marathon-opening" aria-label="Date change preview">
      {skip ? <>
        <h4>Skip {formatDate(preview.source.date)}?</h4>
        <p>{preview.total} → {preview.total - preview.source.miles} mi this week. We’ll mark this as a planned skip. No make-up miles.</p>
      </> : replacement ? <>
        <h4>Move {preview.source.miles} easy miles to {formatDate(replacement)}?</h4>
        <p>{formatDate(preview.source.date)} stays free. Your week stays at {preview.total} mi.</p>
        <div className="first-base-days"><label><input type="checkbox" checked={confirmed} onChange={e => setConfirmed(e.target.checked)} />
          I have time{secondsPerMile ? " (about " + Math.ceil(secondsPerMile * preview.source.miles / 60) + " min)" : ""} and feel recovered enough for this change.
        </label></div>
      </> : <>
        <h4>Keep this run or skip it</h4>
        <p>{preview.reason}</p>
      </>}
      <p>Sunday stays at {week.miles[3]} mi. Later weeks stay the same.</p>
      {skip ? <>
        <button type="button" onClick={() => save({ kind: "skip", date: preview.source.date })}>Confirm planned skip</button>
        <button type="button" onClick={() => setSkip(false)}>Back to options</button>
      </> : <>
        {replacement && <button type="button" className="first-base-primary" disabled={!confirmed}
          onClick={() => save({ kind: "move", date: preview.source.date, to: replacement, confirmed: true })}>Move this run</button>}
        <button type="button" onClick={() => setSkip(true)}>Preview skipping this run</button>
      </>}
    </article>}
    <button type="button" onClick={cancel}>Keep my schedule</button>
  </>;
}
