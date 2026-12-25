import { MinuteOption } from "./CheckControls";
import { useTrainingCheck } from "./trainingCheckContext";
import { formatTrainingMinutes } from "../domain/training/trainingMinutes";
import { useEffect, useId, useRef, useState } from "react";
import type { DateOnly } from "../domain/training/dates";
import type { ThreeDayCalendarWeek } from "../domain/training/threeDayCalendar";
import type { SavedThreeDayCalendar } from "../domain/training/threeDayCalendarAccount";
import { compareThreeDayRemainingCalendar, type RemainingCalendarComparison } from "../domain/training/threeDayRemainingCalendar";
import type { ThreeDayCalendarAccount } from "../services/threeDayCalendarClient";
import type { ThreeDayTrainingState } from "../domain/training/threeDayTrainingCheck";
import { displayOutingDuration, displayCalendarDate, displayDay } from "./threeDayCalendarLabels";

function outingTimes(week: ThreeDayCalendarWeek) {
  return week.workouts.map(run => run.role === "race" ? `${displayDay(run.day)} marathon` : `${displayDay(run.day)} ${displayOutingDuration(run.minutes)}`).join(" · ");
}

function relativeDate(date: DateOnly, today: DateOnly) {
  const days = (Date.parse(date) - Date.parse(today)) / 86_400_000;
  if (days === 0) return "today";
  const duration = `${Math.abs(days)} ${Math.abs(days) === 1 ? "day" : "days"}`;
  return days > 0 ? `in ${duration}` : `${duration} ago`;
}

function CalendarDates({ taper, race, today }: { taper: DateOnly; race: DateOnly; today: DateOnly }) {
  return <p>Taper {taper < today ? "began" : "starts"} {relativeDate(taper, today)} ({displayCalendarDate(taper)}).
    {" "}Your selected race date {race < today ? "was" : "is"} {relativeDate(race, today)} ({displayCalendarDate(race)}).</p>;
}

function FinalOuting({ outing }: { outing: Extract<RemainingCalendarComparison, { status: "terminal" }>["finalOuting"] }) {
  const minutes = useTrainingCheck()?.linkedMinutes.get(outing.date);
  const reports = {
    changed_rhythm: "You completed the outing with different walk breaks.",
    finished: "You finished the marathon.",
    comfortable: `You reported completing all ${outing.targetMinutes} minutes comfortably.`,
    difficult: `You reported completing all ${outing.targetMinutes} minutes. It felt unusually hard and counts as completed.`,
    partial: minutes === undefined ? "You reported completing part of this outing. The actual minutes are unknown."
      : `Shortened · ${formatTrainingMinutes(minutes)} of ${outing.targetMinutes} min logged.`,
    planned_skip: "This was a planned skip.",
    travel_miss: "You reported missing this outing for travel.",
    missed: "You reported missing this outing.",
    unknown: "You have not reported the outcome of this outing.",
  };
  return <p>Your calendar lists {outing.targetMinutes} minutes for the final longer outing on {displayCalendarDate(outing.date)}.
    {" "}{reports[outing.outcome]}</p>;
}

interface SaveProps {
  client: Pick<ThreeDayCalendarAccount, "saveCheck">;
  onSaved: (calendar: SavedThreeDayCalendar) => void;
  reload: () => void;
}

function NextOutingChoice({ comparison, revision, client, onSaved, reload }: SaveProps & {
  comparison: Extract<RemainingCalendarComparison, { status: "ready" }>; revision: number;
}) {
  const direct = useTrainingCheck();
  const [open, setOpen] = useState(Boolean(direct));
  const [minutes, setMinutes] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const inFlight = useRef(false);
  const restoreFocus = useRef(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const firstChoice = useRef<HTMLInputElement>(null);
  const id = useId();
  const next = comparison.slots[0];
  const ordinary = comparison.remaining[0].workouts.filter(run => run.role !== "long");
  const repeat = comparison.confirmed.minutes;
  const holdTotal = next.originalWeekTotal - next.originalMinutes + repeat;
  const last = comparison.slots[comparison.slots.length - 1];
  // Repeating this outing leaves one fewer date to take the remaining steps.
  const repeatPeak = comparison.slots.at(-2)?.stepMinutes ?? repeat;
  useEffect(() => {
    if (open && restoreFocus.current) firstChoice.current?.focus();
    else if (restoreFocus.current) { trigger.current?.focus(); restoreFocus.current = false; }
  }, [open]);

  async function save() {
    if (minutes === null || inFlight.current || failed) return;
    inFlight.current = true;
    setSaving(true);
    try {
      const saved = await client.saveCheck(revision, {
        kind: "remaining", week: comparison.baseWeek.week, targetDate: next.date, minutes,
      }, crypto.randomUUID());
      onSaved(saved);
    } catch {
      setFailed(true);
      inFlight.current = false;
      setSaving(false);
    }
  }

  if (!open) return <button ref={trigger} type="button" aria-expanded={false} onClick={() => { restoreFocus.current = true; setOpen(true); }}>Review next longer outing</button>;
  return <div>
    <fieldset disabled={saving || failed}>
      <legend>Choose only the outing on {displayCalendarDate(next.date)}</legend>
      <p>If your recovery has changed, update your weekly report first.</p>
      {direct ? <>
        <div className="check-pair">
          {([["Repeat", repeat, holdTotal, repeatPeak], ["Try", next.stepMinutes, next.stepWeekTotal, last.stepMinutes]] as const).map(([label, duration, total, peak]) =>
            <label key={label} className="check-pick">
              <input ref={label === "Repeat" ? firstChoice : undefined} type="radio" name={id}
                aria-label={label + " " + duration + " minutes"} aria-describedby={id + label} checked={minutes === duration}
                onChange={() => setMinutes(duration)} />
              <MinuteOption label={label} minutes={duration} total={total} scale={next.originalMinutes} />
              <small id={id + label}>Possible peak {peak} min · {comparison.peakMinutes - peak} min short</small>
            </label>)}
        </div>
        <p>Both options fall short of the {comparison.peakMinutes}-minute peak. Only this date changes.</p>
        <details><summary>How the totals work</summary>
          <p>{ordinary.map(run => displayDay(run.day) + " " + displayOutingDuration(run.minutes)).join(" · ")}. Both stay in place.
            {next.measured && " This is still a measured outing."}</p>
          <p>The peak on {displayCalendarDate(last.date)} assumes you recover comfortably and take one step on each later longer day.</p>
        </details>
      </> : <>
      <p>Current target {next.originalMinutes} minutes · Week {next.week} total {next.originalWeekTotal} minutes.</p>
      <p>{ordinary.map(run => `${displayDay(run.day)} ${displayOutingDuration(run.minutes)}`).join(" · ")}. Both other outings stay in place.
        {next.measured && " The longer outing stays a measured outing."}</p>
      <p>The original peak is {comparison.peakMinutes} minutes on {displayCalendarDate(last.date)}.
        The comparisons below assume you feel comfortable, recover and choose one step on each later longer day.</p>
      <label><span><input ref={firstChoice} type="radio" name={id} checked={minutes === repeat}
        aria-describedby={id + "-repeat"} onChange={() => setMinutes(repeat)} /> Repeat {repeat} minutes</span></label>
      <small id={id + "-repeat"}>{holdTotal} minutes for week {next.week}. Possible peak {repeatPeak} minutes,
        {" "}{comparison.peakMinutes - repeatPeak} minutes below the original peak.</small>
      <label><span><input type="radio" name={id} checked={minutes === next.stepMinutes}
        aria-describedby={id + "-step"} onChange={() => setMinutes(next.stepMinutes)} /> Try {next.stepMinutes} minutes</span></label>
      <small id={id + "-step"}>{next.stepWeekTotal} minutes for week {next.week}. Possible peak {last.stepMinutes} minutes,
        {" "}{comparison.peakMinutes - last.stepMinutes} minutes below the original peak.</small>
      <p>Saving changes one dated target. Later weeks, taper and race stay as scheduled.</p>
      </>}
      <div className="first-base-actions">
        <button type="button" className="first-base-primary" disabled={minutes === null} onClick={() => void save()}>{direct && minutes ? "Save " + minutes + " min" : "Save this outing"}</button>
        <button type="button" onClick={() => { restoreFocus.current = true; setOpen(false); setMinutes(null); }}>Cancel</button>
      </div>
    </fieldset>
    {failed && <div role="alert"><p>Your save could not be confirmed. Reload the calendar to see its latest dates and reports before trying again.</p>
      <button type="button" onClick={reload}>Reload saved calendar</button></div>}
  </div>;
}

export default function ThreeDayRemainingCalendar({ accepted, state, today, client, onSaved, reload }: SaveProps & {
  accepted: SavedThreeDayCalendar; state: ThreeDayTrainingState; today: DateOnly;
}) {
  const direct = useTrainingCheck();
  const focusReceipt = useRef(false);
  const receiptHeading = useRef<HTMLHeadingElement>(null);
  const comparison = compareThreeDayRemainingCalendar(accepted.input, state, today);
  useEffect(() => {
    if (focusReceipt.current && receiptHeading.current) {
      receiptHeading.current.focus();
      focusReceipt.current = false;
    }
  }, [accepted.revision]);
  if (comparison.status === "unavailable") return null;
  const heading = "What fits before race day?";
  const selected = comparison.status === "ready" ? comparison.confirmed : comparison.selected;
  const selectedWeek = state.calendar.weeks.find(w => w.workouts.some(run => run.date === selected.date));
  const laterChoice = state.reviews.some(({ action }) => action.kind === "remaining" && action.targetDate === selected.date);
  const receipt = laterChoice && selectedWeek && <>
    <h5 ref={receiptHeading} tabIndex={-1}>Saved longer outing</h5>
    <p>{displayCalendarDate(selected.date)} · {selected.minutes} minutes · Week {selectedWeek.week} total {selectedWeek.totalMinutes} minutes.</p>
    <p>This approval changed only that outing. Your weekly report records what you actually completed.</p>
  </>;
  if (direct && comparison.status === "terminal" && today < comparison.raceDate && today >= comparison.taperStart) return <details>
    <summary>Final long run and race timing</summary>
    <FinalOuting outing={comparison.finalOuting} />
    <CalendarDates taper={comparison.taperStart} race={comparison.raceDate} today={today} />
    <p>The calendar alone cannot establish readiness to race or predict a finish.</p>
  </details>;
  if (comparison.status === "terminal") return <section aria-label={heading}>
    <h4>{heading}</h4>
    {receipt || <p>You selected {selected.minutes} minutes for {displayCalendarDate(selected.date)}.</p>}
    <h5>No further build targets to change</h5>
    <p>{comparison.reason}</p>
    <FinalOuting outing={comparison.finalOuting} />
    <CalendarDates taper={comparison.taperStart} race={comparison.raceDate} today={today} />
    <p>The calendar alone cannot establish readiness to race or predict a finish.</p>
  </section>;
  if (comparison.status === "waiting") {
    const next = comparison.nextOriginal;
    const taper = state.calendar.weeks.find(w => w.phase === "taper")?.startDate;
    const race = state.calendar.weeks.find(w => w.phase === "race")?.workouts.find(run => run.role === "race")?.date;
    if (direct) return <section aria-label={heading}>
      {laterChoice && selectedWeek && <div className="check-change" role="status">
        <span className="check-kicker">Calendar updated · Week {selectedWeek.week}</span>
        <h5 ref={receiptHeading} tabIndex={-1} className="check-headline">{selected.minutes} min · {displayCalendarDate(selected.date)}</h5>
        <small>{selectedWeek.totalMinutes} min that week. Only this outing changed.</small>
      </div>}
      <p>{comparison.reason.replace(/\b\d{4}-\d{2}-\d{2}\b/g, displayCalendarDate)}</p>
      {next && <details><summary>What comes next?</summary>
        <p>{displayCalendarDate(next.date)} · {next.minutes} min in your original plan. Review this after recovery.</p>
        {taper && race && <CalendarDates taper={taper} race={race} today={today} />}
        <p>You can revisit your familiar week or compare a later race after a comfortable longer outing and a recovered lighter week.</p>
      </details>}
    </section>;
    return <section aria-label={heading}>
      <h4>{heading}</h4>
      {receipt || <p>You selected {selected.minutes} minutes for {displayCalendarDate(selected.date)}.</p>}
      <p>{comparison.reason.replace(/\b\d{4}-\d{2}-\d{2}\b/g, displayCalendarDate)}</p>
      {laterChoice && <>
        {next && <>
          <h5>Next target to reassess</h5>
          <p>Week {next.week} · {displayCalendarDate(next.date)} · {next.minutes} minutes in the original plan.
            That target still needs review against your recent outings and recovery.</p>
        </>}
        {taper && race && <CalendarDates taper={taper} race={race} today={today} />}
        <details><summary>Hold my familiar week</summary>
          <p>You can revisit your familiar week when you review how your outings felt.
            This view does not assign any workouts or make up missed minutes.</p>
        </details>
        <details><summary>Compare a later race date</summary>
          <p>The next date comparison needs a comfortable longer outing and a recovered lighter week.
            Your selected race date stays in place while you consider other events.</p>
        </details>
      </>}
    </section>;
  }
  const { slots, confirmed, familiar, remaining, baseWeek } = comparison;
  const next = slots[0];
  const last = slots[slots.length - 1];

  const context = <>
    {receipt}
    <p>You reported {confirmed.minutes} minutes comfortably on {displayCalendarDate(confirmed.date)}.
      Your familiar {formatTrainingMinutes(familiar.minutes)}-minute outing was on {displayCalendarDate(familiar.date)},
      and you reported feeling back to usual after that week.</p>
    <p><strong>{displayCalendarDate(next.date)} is the first gap.</strong> Your original target of {next.originalMinutes} minutes
      is {comparison.firstJumpMinutes} minutes longer than the {confirmed.minutes} you completed comfortably.</p>
    <p>{slots.length === 1 ? "There is one longer outing" : `There are ${slots.length} longer outings`} before taper begins on {displayCalendarDate(comparison.taperStart)}.
      From {displayCalendarDate(today)}, that is {comparison.daysToTaper} days to taper and {comparison.daysToRace} days
      to your race on {displayCalendarDate(comparison.raceDate)}.</p>

  </>;
  return <section aria-label={heading}>
    {direct ? <>
      <div className="check-kicker">Week {next.week} · {slots.length} longer {slots.length === 1 ? "outing" : "outings"} left</div>
      <h4 className="check-headline">Choose your next long run</h4>
      <p>{next.originalMinutes} min scheduled · Last comfortable run {confirmed.minutes} min</p>
    </> : <><h4>{heading}</h4>{context}</>}
    <NextOutingChoice key={`${accepted.revision}-${today}`} comparison={comparison} revision={accepted.revision} client={client}
      onSaved={saved => { focusReceipt.current = true; onSaved(saved); }} reload={reload} />

    {direct && <details><summary>Why these two options?</summary>{context}</details>}
    <details open={!direct}><summary>Compare each longer outing</summary>
    <table className="base-week-comparison three-day-opening">
      <caption>Longer outings before taper</caption>
      <thead><tr><th scope="col">Week and date</th><th scope="col">Original plan</th><th scope="col">One step at a time</th></tr></thead>
      <tbody>{slots.map(slot => <tr key={slot.date}>
        <th scope="row">Week {slot.week}<small>{displayCalendarDate(slot.date)}</small>{slot.measured && <small>Measured outing</small>}</th>
        <td>{slot.originalMinutes} min<small>{slot.originalWeekTotal} min that week</small></td>
        <td>{slot.stepMinutes} min<small>{slot.stepWeekTotal} min that week</small></td>
      </tr>)}</tbody>
    </table></details>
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
          {unchanged.map(run => run.role === "race" ? `${displayCalendarDate(run.date)} marathon` : `${displayCalendarDate(run.date)} · ${run.skipped ? "Planned skip" : displayOutingDuration(run.minutes)}`).join(" / ")}
        </li>;
      })}</ul>
    </details>

    <details><summary>Hold my familiar week</summary>
      <p>One option is to keep the last complete week you reported as comfortable. Week {baseWeek.week} totaled
        {" "}<strong>{formatTrainingMinutes(baseWeek.totalMinutes)} minutes</strong>. All three outings stay familiar.</p>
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
