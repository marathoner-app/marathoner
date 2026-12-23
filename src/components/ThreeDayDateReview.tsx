import { useState } from "react";
import type { DateOnly } from "../domain/training/dates";
import type { ThreeDayCalendarInput } from "../domain/training/threeDayCalendar";
import { threeDayDatePreview, threeDayEasyDates, type ThreeDayDateAction } from "../domain/training/threeDayDateChange";
import type { ThreeDayTrainingState } from "../domain/training/threeDayTrainingCheck";
import { formatTrainingMinutes } from "../domain/training/trainingMinutes";
import { formatDate } from "./workoutFormatting";

export default function ThreeDayDateReview({ input, state, today, busy, save }: {
  input: ThreeDayCalendarInput; state: ThreeDayTrainingState; today: DateOnly;
  busy: boolean; save: (action: ThreeDayDateAction) => void;
}) {
  const [date, setDate] = useState<DateOnly>();
  const [confirmed, setConfirmed] = useState(false);
  const [skip, setSkip] = useState(false);
  const dates = threeDayEasyDates(state, today);
  const preview = date && threeDayDatePreview(input, state, today, date);
  const to = preview?.replacement;
  function select(next?: DateOnly) {
    setDate(next);
    setConfirmed(false);
    setSkip(false);
  }
  if (!dates.length) return null;
  return <fieldset disabled={busy}>
    <legend>Plan around a day away</legend>
    <label>Which outing can’t you make?
      <select value={date ?? ""} onChange={e => select(dates.find(r => r.date === e.target.value)?.date)}>
        <option value="">Choose an easy outing</option>
        {dates.map(run => <option key={run.date} value={run.date}>Week {run.week} · {formatDate(run.date)} · {run.minutes} min</option>)}
      </select>
    </label>
    {preview && date && <>
      {skip ? <>
        <strong>Skip {formatDate(date)}?</strong>
        <p>Week {preview.week.week} goes from {formatTrainingMinutes(preview.week.totalMinutes)} to {formatTrainingMinutes(preview.week.totalMinutes - preview.minutes)} minutes. No make-up minutes.</p>
      </> : to ? <>
        <strong>Move {preview.minutes} minutes to {formatDate(to)}?</strong>
        <p>{formatDate(date)} stays free. You still have a rest day between outings.</p>
        <div className="first-base-days"><label><input type="checkbox" checked={confirmed} onChange={e => setConfirmed(e.target.checked)} />
          I have time and feel recovered enough for this change.
        </label></div>
      </> : <p>{preview.reason}</p>}
      <p>Your longer day and later weeks stay the same.</p>
      {skip ? <>
        <button type="button" onClick={() => save({ kind: "date", version: 1, change: { kind: "skip", date } })}>Confirm planned skip</button>
        <button type="button" onClick={() => setSkip(false)}>Back to options</button>
      </> : <>
        {to && <button type="button" className="first-base-primary" disabled={!confirmed}
          onClick={() => save({ kind: "date", version: 1, change: { kind: "move", date, to, confirmed: true } })}>Move this outing</button>}
        <button type="button" onClick={() => setSkip(true)}>Preview skipping this outing</button>
      </>}
      <button type="button" onClick={() => select()}>Keep my schedule</button>
    </>}
  </fieldset>;
}
