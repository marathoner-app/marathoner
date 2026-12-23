import { useState } from "react";
import type { DateOnly } from "../domain/training/dates";
import { editableRuns, fiveDayDatePreview, fiveDaySchedule } from "../domain/training/fiveDayAdjustments";
import type { FiveDayRaceAction, SavedFiveDayRace } from "../domain/training/fiveDayPersonalCalendar";
import { formatDate } from "./workoutFormatting";

export default function FiveDayDateReview({ plan, today, digest, save }: {
  plan: SavedFiveDayRace; today: DateOnly; digest: string; save: (action: FiveDayRaceAction) => void;
}) {
  const [date, setDate] = useState<DateOnly>();
  const [confirmed, setConfirmed] = useState(false);
  const [skip, setSkip] = useState(false);
  const weeks = fiveDaySchedule(plan).filter(w => editableRuns(w).some(run => run.date > today));
  if (!weeks.length) return null;
  const week = weeks.find(w => w.runs.some(run => run.date === date));
  const preview = week && date && fiveDayDatePreview(plan, week, date);
  const friday = preview?.replacement;
  const pace = plan.accepted.comparison.pace;

  function select(day?: DateOnly) {
    setDate(day);
    setConfirmed(false);
    setSkip(false);
  }
  return <>
    <label>Which run can’t you make?
      <select value={date ?? ""} onChange={e => select(weeks.flatMap(editableRuns).find(r => r.date === e.target.value)?.date)}>
        <option value="">Choose an upcoming easy run</option>
        {weeks.map(w => <optgroup key={w.week} label={"Week " + w.week}>
          {editableRuns(w).filter(run => run.date > today).map(run =>
            <option key={run.date} value={run.date}>{formatDate(run.date)} · {run.miles} mi</option>)}
        </optgroup>)}
      </select>
    </label>
    {week && preview && <article className="marathon-opening" aria-label="Date change preview">
      {skip ? <>
        <h4>Skip {formatDate(preview.source.date)}?</h4>
        <p>{week.total} → {week.total - preview.source.miles} mi this week. This counts as a planned skip. No make-up miles.</p>
      </> : friday ? <>
        <h4>Move {preview.source.miles} easy miles to {formatDate(friday)}?</h4>
        <p>Thursday stays free. Your week stays at {week.total} mi.</p>
        <div className="first-base-days"><label><input type="checkbox" checked={confirmed} onChange={e => setConfirmed(e.target.checked)} />
          I have time on Friday{pace ? " (about " + Math.ceil(pace * preview.source.miles) + " min)" : ""} and the spacing through Sunday works for me.
        </label></div>
      </> : <p>{preview.reason}</p>}
      <p>Sunday stays at {week.runs[4].miles} mi. Later weeks stay the same.</p>
      {skip ? <>
        <button type="button" onClick={() => save({ kind: "date", digest, change: { kind: "skip", date: preview.source.date } })}>Confirm planned skip</button>
        <button type="button" onClick={() => setSkip(false)}>Back to options</button>
      </> : <>
        {friday && <button type="button" className="first-base-primary" disabled={!confirmed}
          onClick={() => save({ kind: "date", digest, change: { kind: "move", date: preview.source.date, to: friday, confirmed: true } })}>Move this run</button>}
        <button type="button" onClick={() => setSkip(true)}>Preview skipping this run</button>
      </>}
      <button type="button" onClick={() => select()}>Keep my schedule</button>
    </article>}
  </>;
}
