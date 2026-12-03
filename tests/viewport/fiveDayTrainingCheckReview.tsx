import { useId, useState } from "react";
import type { DateOnly } from "../../src/domain/training/dates";
import type { FiveDayOpeningOption } from "../../src/domain/training/fiveDayOpening";
import type { FiveDayOpeningReports } from "../../src/domain/training/fiveDayOpeningCredit";
import {
  acceptFiveDayCheck, evaluateFiveDayTrainingCheck,
  type FiveDayCheckInput, type FiveDayCheckPreview,
} from "../../src/domain/training/fiveDayTrainingCheck";
import type { Weekday } from "../../src/domain/training/types";

const shortDate = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", weekday: "long", month: "short", day: "numeric" });
const fullDate = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "long", day: "numeric", year: "numeric" });
const formatDate = (date: string, formatter = shortDate) => formatter.format(new Date(date + "T12:00:00Z"));
const nameDay = (day: Weekday) => day[0].toUpperCase() + day.slice(1);
const delta = (miles: number) => miles > 0 ? `+${miles} mi` : `${miles} mi`;

function WeekComparison({ week, accepted = false }: { week: FiveDayCheckPreview; accepted?: boolean }) {
  return <>
    <table className="opening-table check-table" aria-label={accepted ? "Accepted week two" : "Week two preview"}>
      <thead><tr><th scope="col">Date</th><th scope="col">Hold</th><th scope="col">{accepted ? "Chosen" : "Preview"}</th>
        <th scope="col">Change</th><th scope="col">Outing</th></tr></thead>
      <tbody>{week.days.map(day => <tr key={day.day}>
        <th scope="row"><time dateTime={day.date}>{formatDate(day.date)}</time></th>
        <td>{day.previousMiles} mi</td><td>{day.miles} mi</td><td>{delta(day.deltaMiles)}</td>
        <td>{day.kind === "off" ? "No required run" : day.effort === "stretches" ? "Faster stretches" : day.kind === "long" ? "Easy long run" : "Easy run"}</td>
      </tr>)}</tbody>
      <tfoot><tr><th scope="row">Weekly total</th><td>{week.previousTotalMiles} mi</td><td>{week.totalMiles} mi</td>
        <td>{delta(week.totalMiles - week.previousTotalMiles)}</td><td>5 required runs</td></tr></tfoot>
    </table>
    {week.workout && <div className="calendar-context">
      <h3>Inside Tuesday’s four miles</h3>
      <p>Try {week.workout.repetitions} stretches of {week.workout.seconds} seconds each. {week.workout.cue}</p>
      <p>{week.workout.instructions}</p>
      <p>After Tuesday, check in on how the stretches felt and whether you would repeat them before building on this workout. Keeping future runs easy is always an option.</p>
    </div>}
    <p>{week.raceDate ? `Your chosen race stays on ${formatDate(week.raceDate, fullDate)}.` : "No race is selected for this practice week."} Sunday stays your long-run day.</p>
    {week.conflicts.length > 0 && <div className="opening-warning"><strong>What needs attention</strong>
      <ul>{week.conflicts.map(reason => <li key={reason}>{reason}</li>)}</ul></div>}
  </>;
}

function CompareOptions({ result, onApply }: {
  result: ReturnType<typeof evaluateFiveDayTrainingCheck>;
  onApply: (reviewed: FiveDayCheckPreview) => void;
}) {
  const [pending, setPending] = useState<FiveDayCheckPreview | null>(null);
  const [notice, setNotice] = useState("");
  function compare(week: FiveDayCheckPreview) { setPending(week); setNotice(""); }
  return <>
    {result.reasons.length > 0 && <ul className="check-reasons">{result.reasons.map(reason => <li key={reason}>{reason}</li>)}</ul>}
    {!pending && result.change && result.change.conflicts.length > 0 && <div className="opening-warning">
      <strong>This change doesn’t fit yet</strong>
      <ul>{result.change.conflicts.map(reason => <li key={reason}>{reason}</li>)}</ul>
    </div>}
    <div className="check-actions">
      <button type="button" onClick={() => compare(result.hold)}>Preview holding the week</button>
      {result.change && <button type="button" onClick={() => { if (result.change) compare(result.change); }}>
        {result.change.kind === "effort" ? "Preview faster stretches" : "Preview one extra mile"}
      </button>}
    </div>
    {pending && <div className="check-comparison">
      <h3>Your week of {formatDate(pending.startDate, fullDate)}</h3>
      <p>{pending.kind === "hold" ? "Keep the same five easy runs." :
        pending.kind === "effort" ? "Try a change of effort on Tuesday. The mileage stays the same every day." :
          "Add one easy mile to the day you chose. The other six days stay the same."} Review the dates before applying.</p>
      <WeekComparison week={pending} />
      <div className="check-actions">
        <button type="button" onClick={() => { setPending(null); setNotice("Preview canceled. The practice week is unchanged."); }}>Cancel preview</button>
        <button className="opening-primary" type="button" disabled={pending.conflicts.length > 0}
          onClick={() => onApply(pending)}>Apply this practice week</button>
      </div>
    </div>}
    {notice && <p role="status">{notice}</p>}
  </>;
}

export function FiveDayTrainingCheckReview({ opening, reports, openingStartDate, raceDate, limitThursday, paceKnown, active }: {
  opening: FiveDayOpeningOption;
  reports: FiveDayOpeningReports;
  openingStartDate: DateOnly;
  raceDate: DateOnly | null;
  limitThursday: number | null;
  paceKnown: boolean;
  active: boolean;
}) {
  const heading = useId();
  const [feel, setFeel] = useState<FiveDayCheckInput["feel"]>(null);
  const [wouldRepeat, setWouldRepeat] = useState<boolean | null>(null);
  const [wantsFaster, setWantsFaster] = useState(false);
  const [growDay, setGrowDay] = useState<Weekday | null>(null);
  const [unavailable, setUnavailable] = useState<Weekday | null>(null);
  const [accepted, setAccepted] = useState<FiveDayCheckPreview | null>(null);
  const input: FiveDayCheckInput = {
    opening, reports, feel, wouldRepeat, wantsFaster, growDay, openingStartDate, raceDate,
    limits: {
      dayLimitsMinutes: limitThursday === null ? {} : { thursday: limitThursday },
      elapsedMinutesPerMile: paceKnown ? 10 : null,
      unavailableDays: unavailable ? [unavailable] : [],
    },
  };
  const result = evaluateFiveDayTrainingCheck(input);
  const split = opening.id === "split";
  const ordinaryDays = opening.days.filter(day => day.kind === "easy");
  return <section className="opening-card opening-log training-check" id={active ? "training-check" : undefined} aria-labelledby={heading}>
    <p className="opening-label">After week one · Practice only</p>
    <h2 id={heading}>Five-day Training Check rehearsal</h2>
    <p>{result.credit.requiredCompleted}/5 required runs completed. You logged {Number(result.credit.actualMiles.toFixed(2))} miles in all, including {Number(result.credit.optionalMiles.toFixed(2))} optional miles.</p>
    {accepted ? <>
      <p role="status">Week two accepted in this practice session. Week one’s log stays unchanged.</p>
      <WeekComparison week={accepted} accepted />
    </> : <>
      <p>{split ? "This runner has a four-hour marathon goal. All five days can stay easy for the entire plan." :
        "Your familiar week is 24 miles with a nine-mile Sunday. You can keep this week as long as you like while working toward 30."}</p>
      <div className="check-inputs">
        <label>How did five running days feel?
          <select value={feel ?? ""} onChange={event => setFeel(event.target.value === "manageable" ? "manageable" : event.target.value === "hard" ? "hard" : null)}>
            <option value="">Choose an answer</option><option value="manageable">Manageable</option><option value="hard">Unusually hard</option>
          </select></label>
        <label>Would you repeat this schedule?
          <select value={wouldRepeat === null ? "" : wouldRepeat ? "yes" : "no"} onChange={event => setWouldRepeat(event.target.value === "" ? null : event.target.value === "yes")}>
            <option value="">Choose an answer</option><option value="yes">Yes</option><option value="no">No</option>
          </select></label>
        <label>Week two availability
          <select value={unavailable ?? ""} onChange={event => setUnavailable(opening.days.find(day => day.day === event.target.value)?.day ?? null)}>
            <option value="">All five days are available</option>
            {opening.days.filter(day => day.miles > 0).map(({ day }) => <option key={day} value={day}>{nameDay(day)} unavailable</option>)}
          </select></label>
        {split ? <label className="opening-limit"><input type="checkbox" checked={wantsFaster} onChange={event => setWantsFaster(event.target.checked)} />
          Compare faster stretches on Tuesday</label> :
          <label>Which ordinary run has room to grow?
            <select value={growDay ?? ""} onChange={event => setGrowDay(ordinaryDays.find(day => day.day === event.target.value)?.day ?? null)}>
              <option value="">Keep my usual distances</option>{ordinaryDays.map(({ day }) => <option key={day} value={day}>{nameDay(day)}</option>)}
            </select></label>}
      </div>
      <p>{limitThursday === null ? "No firm Thursday limit is set." : `Your firm Thursday limit is ${limitThursday} minutes.`} You can adjust the time limit and recent elapsed pace above.</p>
      {/* Remount pending choices when their evidence changes. Returning to a previous answer still requires a new preview. */}
      <CompareOptions key={JSON.stringify([openingStartDate, raceDate, result.hold.reviewedEvidence])} result={result}
        onApply={reviewed => setAccepted(previous => acceptFiveDayCheck(input, reviewed, previous) ?? previous)} />
    </>}
  </section>;
}
