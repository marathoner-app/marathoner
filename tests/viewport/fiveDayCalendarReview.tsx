import { useId, useState } from "react";
import type { DateOnly } from "../../src/domain/training/dates";
import type { FiveDayMarathonCalendar } from "../../src/domain/training/fiveDayMarathonCalendar";
import { evaluateFiveDayMarathonFit, fiveDayMarathonEvidence } from "../../src/domain/training/fiveDayMarathonFit";
import type { FiveDayOpeningOption, FiveDayScenario } from "../../src/domain/training/fiveDayOpening";

const phases = { opening: "Opening", build: "Build", recovery: "Recovery", taper: "Taper", race: "Race week" };
const displayDate = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", weekday: "short", month: "short", day: "numeric", year: "numeric" });
const formatDate = (date: string) => displayDate.format(new Date(date + "T12:00:00Z"));
const dayName = (day: string) => day[0].toUpperCase() + day.slice(1);

export function FiveDayCalendarReview({ calendar, scenario, chosen, chosenRaceDate, onChooseRace, limitThursday, onLimitThursdayChange, paceKnown, onPaceKnownChange, onFamiliarWeek }: {
  calendar: FiveDayMarathonCalendar;
  scenario: FiveDayScenario;
  chosen?: FiveDayOpeningOption;
  chosenRaceDate: DateOnly | null;
  onChooseRace: (date: DateOnly) => void;
  limitThursday: boolean;
  onLimitThursdayChange: (limited: boolean) => void;
  paceKnown: boolean;
  onPaceKnownChange: (known: boolean) => void;
  onFamiliarWeek: () => void;
}) {
  const [weekNumber, setWeekNumber] = useState(1);
  const titleId = useId();
  const seven = scenario === "seven-day";
  const limit = seven ? 45 : 60;
  const fit = evaluateFiveDayMarathonFit(calendar, {
    ...fiveDayMarathonEvidence(scenario),
    elapsedMinutesPerMile: paceKnown ? 10 : null,
    dayLimitsMinutes: limitThursday ? { thursday: limit } : {},
  });
  const selected = calendar.weeks[weekNumber - 1];
  const opening = calendar.weeks[0];
  const firstThursday = opening.workouts.find(run => run.day === "thursday");
  const overLimit = fit.findings.filter(finding => finding.code === "time-limit" && finding.kind === "conflict");
  const { busiestWeek, longestWeekday, peakLongRun } = calendar;
  return <section className="opening-card calendar-review" aria-labelledby={titleId}>
    <p className="opening-label">Development preview · Unreviewed draft</p>
    <h2 id={titleId}>Five-day marathon calendar rehearsal</h2>
    <p>This original draft schedules easy runs on Tuesday, Wednesday, Thursday, Saturday and Sunday. Sunday stays the long-run day. The example starts {formatDate(calendar.startDate)} for a race on {formatDate(calendar.raceDate)}.</p>
    <p>Week two repeats the opening. This table shows the original draft. Choose an opening and use Training Check beside your practice log to see the week you actually choose after trying five days.</p>
    {seven && <div className="calendar-context">
      <h3>Your familiar five-day week</h3>
      <p>Keeping the distances you usually run on these five days gives you 24 miles, including a nine-mile Sunday. Your longer-term goal is 30 miles per week.</p>
      <p>{chosen ? `Your chosen practice opening stays at ${chosen.totalMiles} miles.` : "You haven't chosen an opening yet."} A recent 16-mile run is separate from what you have repeated.</p>
    </div>}
    <dl className="opening-stats calendar-stats">
      <div><dt>Opening week</dt><dd>{opening.trainingMiles} mi</dd><small>Five easy runs</small></div>
      <div><dt>Busiest training week</dt><dd>{busiestWeek.trainingMiles} mi</dd><small>Week {busiestWeek.week}</small></div>
      <div><dt>Longest weekday run</dt><dd>{longestWeekday.miles} mi</dd><small>Week {longestWeekday.week} · {formatDate(longestWeekday.date)}{paceKnown && ` · about ${longestWeekday.miles * 10} min`}</small></div>
      <div><dt>Peak long run</dt><dd>{peakLongRun.miles} mi</dd><small>Week {peakLongRun.week} · {formatDate(peakLongRun.date)}{paceKnown && ` · about ${peakLongRun.miles * 10} min`}</small></div>
    </dl>
    <section className="calendar-detail" aria-label="Inspect the calendar">
      <label>Week to inspect <select value={weekNumber} onChange={e => setWeekNumber(Number(e.target.value))}>
        {calendar.weeks.map(w => <option key={w.week} value={w.week}>Week {w.week} · {phases[w.phase]} · {w.trainingMiles} training mi</option>)}
      </select></label>
      <table className="opening-table" aria-label={`Week ${selected.week} required outings`}>
        <thead><tr><th scope="col">Date</th><th scope="col">Outing</th><th scope="col">Distance</th></tr></thead>
        <tbody>{selected.workouts.map(run => <tr key={run.date}>
          <th scope="row">{formatDate(run.date)}</th>
          <td>{run.kind === "race" ? "Marathon" : run.kind === "long" ? "Easy long run" : "Easy run"}</td><td>{run.miles} mi</td>
        </tr>)}</tbody>
      </table>
      <p>Week {selected.week} totals {selected.trainingMiles} training miles.{selected.phase === "race" && " The marathon is a separate event and is excluded from that total."}</p>
      <details><summary>Show all 20 weeks</summary>
        <ol className="calendar-ledger" aria-label="Full five-day calendar">{calendar.weeks.map(w => <li key={w.week}>
          <strong>Week {w.week} · {phases[w.phase]}</strong> <span>{w.trainingMiles} training mi</span>
          <small>{formatDate(w.startDate)} · {w.workouts.map(run => dayName(run.day).slice(0, 3) + " " + run.miles + (run.kind === "race" ? " mi race" : " mi")).join(" · ")}</small>
        </li>)}</ol>
      </details>
    </section>
    <section className="calendar-fit" aria-label="Full calendar fit">
      <h3>Does this calendar fit?</h3>
      <p>This practice runner has five days available, wants a Sunday long run and has the full 20 weeks before race day. The time check uses elapsed pace, including stops.</p>
      <label><input type="checkbox" checked={limitThursday} onChange={e => onLimitThursdayChange(e.target.checked)} /> Use a {limit}-minute Thursday limit for all 20 weeks</label>
      <label><input type="checkbox" checked={paceKnown} onChange={e => onPaceKnownChange(e.target.checked)} /> Recent elapsed pace available (10 min/mi)</label>
      {limitThursday && paceKnown && firstThursday && <p>Week one’s {firstThursday.miles}-mile Thursday takes about {firstThursday.miles * 10} minutes.
        {" "}{overLimit.length === 0 ? "All Thursdays fit your limit." : `${overLimit.length} Thursdays across the calendar exceed your ${limit}-minute limit.`}</p>}
      {fit.findings.length > 0 ? <div className="opening-warning">
        <h3>What needs attention</h3>
        <ul>{fit.findings.map((finding, index) => <li key={index}>{finding.message}</li>)}</ul>
        <button type="button" onClick={onFamiliarWeek}>{seven ? "See the familiar 24-mile opening" : "See the familiar opening"}</button>
      </div> : <p>Your reported training supports the opening week, and the required dates fit the schedule limits you supplied. Later targets depend on how training goes. This draft still needs independent review.</p>}
      <p>Faster work is optional. Extra runs count toward actual mileage only. They cannot replace required outings or establish readiness for an increase.</p>
      {chosenRaceDate === calendar.raceDate ? <div className="calendar-context" role="status">
        <strong>Calendar chosen in this practice session.</strong>
        <p>{fit.fits ? "Your opening-week log is unchanged." : "These current limits need attention. Comparing them leaves your earlier practice choice in place."}</p>
      </div> : <button className="opening-primary" type="button" disabled={!fit.fits} onClick={() => { if (fit.fits) onChooseRace(calendar.raceDate); }}>Choose this 20-week practice calendar</button>}
      <small>Practice choices reset on refresh. Your account and live plan stay unchanged.</small>
    </section>
  </section>;
}
