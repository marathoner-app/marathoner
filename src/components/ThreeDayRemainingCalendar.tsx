import type { DateOnly } from "../domain/training/dates";
import type { ThreeDayCalendarWeek } from "../domain/training/threeDayCalendar";
import type { SavedThreeDayCalendar } from "../domain/training/threeDayCalendarAccount";
import { compareThreeDayRemainingCalendar } from "../domain/training/threeDayRemainingCalendar";
import type { ThreeDayTrainingState } from "../domain/training/threeDayTrainingCheck";
import { displayCalendarDate, displayDay } from "./threeDayCalendarLabels";

function outingTimes(week: ThreeDayCalendarWeek) {
  return week.workouts.map(run => run.role === "race" ? `${displayDay(run.day)} marathon` : `${displayDay(run.day)} ${run.minutes} min`).join(" · ");
}

export default function ThreeDayRemainingCalendar({ accepted, state, today }: {
  accepted: SavedThreeDayCalendar; state: ThreeDayTrainingState; today: DateOnly;
}) {
  const comparison = compareThreeDayRemainingCalendar(accepted.input, state, today);
  if (comparison.status === "unavailable") return null;
  const heading = "What fits before race day?";
  if (comparison.status === "waiting") return <section aria-label={heading}>
    <h4>{heading}</h4>
    <p>You selected {comparison.selected.minutes} minutes for {displayCalendarDate(comparison.selected.date)}.</p>
    <p>{comparison.reason}</p>
  </section>;
  const { slots, confirmed, familiar, remaining, baseWeek } = comparison;
  const next = slots[0];
  const last = slots[slots.length - 1];

  return <section aria-label={heading}>
    <h4>{heading}</h4>
    <p>You reported {confirmed.minutes} minutes comfortably on {displayCalendarDate(confirmed.date)}.
      Your familiar {familiar.minutes}-minute outing was on {displayCalendarDate(familiar.date)},
      and you reported feeling back to usual after that week.</p>
    <p><strong>{displayCalendarDate(next.date)} is the first gap.</strong> Your original target of {next.originalMinutes} minutes
      is {comparison.firstJumpMinutes} minutes longer than the {confirmed.minutes} you completed comfortably.</p>
    <p>There are {slots.length} longer outings before taper begins on {displayCalendarDate(comparison.taperStart)}.
      From {displayCalendarDate(today)}, that is {comparison.daysToTaper} days to taper and {comparison.daysToRace} days
      to your race on {displayCalendarDate(comparison.raceDate)}.</p>

    <table className="base-week-comparison three-day-opening">
      <caption>Longer outings before taper</caption>
      <thead><tr><th scope="col">Week and date</th><th scope="col">Original plan</th><th scope="col">One step at a time</th></tr></thead>
      <tbody>{slots.map(slot => <tr key={slot.date}>
        <th scope="row">Week {slot.week}<small>{displayCalendarDate(slot.date)}</small>{slot.measured && <small>Measured outing</small>}</th>
        <td>{slot.originalMinutes} min<small>{slot.originalWeekTotal} min that week</small></td>
        <td>{slot.stepMinutes} min<small>{slot.stepWeekTotal} min that week</small></td>
      </tr>)}</tbody>
    </table>
    <p>The comparison uses the next duration from the original plan on each longer day, assuming every
      intervening week goes comfortably and you choose each increase. On {displayCalendarDate(last.date)} that would reach {last.stepMinutes} minutes,
      compared with the original {comparison.peakMinutes}-minute peak. The full build to {comparison.peakMinutes} minutes
      would not fit before this taper at that spacing.</p>
    <p>You can keep your race date while you reassess. A lower peak here is only an illustration.
      It cannot establish readiness to race or predict your finish. Each future change needs its own check-in
      and approval. Exploring leaves your saved calendar unchanged.</p>

    <details><summary>See the outings that stay in place</summary>
      <p>{accepted.mode.kind === "run_walk" ? `Your rhythm stays at ${accepted.mode.runSeconds} seconds running and ${accepted.mode.walkSeconds} seconds walking.` : "Your usual continuous-running rhythm stays in place."}
        {" "}The two other outings keep their dates and durations, including any agreed swaps. Lighter weeks, measured dates,
        the taper and race day stay in place when comparing the current race.</p>
      <ul aria-label="Unchanged outings and dates">{remaining.map(week => {
        const unchanged = week.workouts.filter(run => week.phase !== "building" || run.role !== "long");
        return <li key={week.week}>Week {week.week}{week.phase === "lighter" ? " · Lighter week" : week.phase === "race" ? " · Race week" : week.phase === "taper" ? " · Taper" : ""}{" · "}
          {unchanged.map(run => run.role === "race" ? `${displayCalendarDate(run.date)} marathon` : `${displayCalendarDate(run.date)} · ${run.minutes} min`).join(" / ")}
        </li>;
      })}</ul>
    </details>

    <details><summary>Hold my familiar week</summary>
      <p>One option is to keep the last complete week you reported as comfortable. Week {baseWeek.week} totaled
        {" "}<strong>{baseWeek.totalMinutes} minutes</strong>. All three outings stay familiar.</p>
      <p>{outingTimes(baseWeek)}</p>
      <p>You can keep building your base and revisit the race goal later. Viewing this option leaves your targets in place.</p>
    </details>
    <details><summary>Compare a later race date</summary>
      <p>To include the remaining steps up to {comparison.peakMinutes} minutes at the same spacing would take
        {" "}<strong>{comparison.extraSlots} more longer {comparison.extraSlots === 1 ? "outing" : "outings"}</strong>.
        That adds {comparison.extraDays / 7} weeks. The peak would fall on {displayCalendarDate(comparison.laterPeakDate)}. Keeping the same
        time from peak to race would put race day on <strong>{displayCalendarDate(comparison.laterRaceDate)}</strong>.</p>
      <p>This is a timing comparison. A different date would need its own full schedule check, including your
        available weekdays, time limits and the event's cutoff. Your selected race remains {displayCalendarDate(comparison.raceDate)}.
        This comparison cannot tell you whether you will finish.</p>
    </details>
  </section>;
}
