import { CheckProgress } from "./CheckControls";
import ThreeDayDateReview from "./ThreeDayDateReview";
import { useTrainingCheck } from "./trainingCheckContext";
import { formatTrainingMinutes } from "../domain/training/trainingMinutes";
import { useEffect, useId, useRef, useState, type RefObject } from "react";
import type { DateOnly } from "../domain/training/dates";
import type { ThreeDayCalendarWeek } from "../domain/training/threeDayCalendar";
import type { SavedThreeDayCalendar } from "../domain/training/threeDayCalendarAccount";
import {
  needsThreeDayRecoveryCheck, nextThreeDayReview, previewThreeDayTrainingCheck, type ThreeDayTrainingState,
  type ThreeDayTrainingAction, type ThreeDayTrainingOutcome, type ThreeDayTrainingReport,
} from "../domain/training/threeDayTrainingCheck";
import type { ThreeDayCalendarAccount } from "../services/threeDayCalendarClient";
import { displayOutingDuration, displayCalendarDate } from "./threeDayCalendarLabels";

const outcomes: Record<ThreeDayTrainingOutcome, string> = {
  finished: "Finished the marathon", changed_rhythm: "Done, changed walk breaks",
  planned_skip: "Planned skip", unknown: "Not reported", comfortable: "Done, comfortable",
  difficult: "Done, unusually hard", partial: "Shortened",
  travel_miss: "Missed for travel", missed: "Missed for another reason",
};

function WeeklyReport({ week, saved, state, today, calendar, busy, resultHeading, submit }: {
  week: ThreeDayCalendarWeek; saved?: ThreeDayTrainingReport; state: ThreeDayTrainingState; today: DateOnly;
  calendar: SavedThreeDayCalendar; busy: boolean; resultHeading: RefObject<HTMLHeadingElement>; submit: (action: ThreeDayTrainingAction) => void;
}) {
  const direct = useTrainingCheck();
  const { linkedMinutes: logged, assessments } = direct ?? {};
  const askAboutRecovery = needsThreeDayRecoveryCheck(state, week.week);
  const [draft, setReport] = useState<ThreeDayTrainingReport>(() => ({
    week: week.week, safety: saved?.safety ?? "unknown",
    results: saved?.results ?? week.workouts.map(({ date, skipped }) => ({ date, outcome: skipped ? "planned_skip" : "unknown" })),
    ...(askAboutRecovery && saved?.recovered !== undefined ? { recovered: saved.recovered } : {}),
  }));
  const report: ThreeDayTrainingReport = saved ? draft : {
    ...draft, results: draft.results.map(row => {
      if (row.outcome === "planned_skip" || week.workouts.some(run => run.date === row.date && run.role === "race")) return row;
      const assessment = assessments?.get(row.date);
      if (assessment === "shortened") return { ...row, outcome: "partial" };
      if (assessment === "matched" || (assessment === "as_planned" && row.outcome === "partial")) {
        return { ...row, outcome: "unknown" };
      }
      return row;
    }),
  };
  const [showPreview, setShowPreview] = useState(Boolean(saved));
  const race = week.phase === "race";
  const matchesSaved = saved?.safety === report.safety && (!askAboutRecovery || saved.recovered === report.recovered) &&
    report.results.every(row => saved.results.some(previous => previous.date === row.date && previous.outcome === row.outcome));
  const id = useId();
  const [kept, setKept] = useState(false);
  const [previewVisits, setPreviewVisits] = useState(0);
  useEffect(() => {
    if (previewVisits) resultHeading.current?.focus();
  }, [previewVisits, resultHeading]);
  function change(next: ThreeDayTrainingReport) {
    setReport(next); setShowPreview(false); setKept(false);
  }
  const preview = showPreview ? previewThreeDayTrainingCheck(calendar.input, calendar.trainingChecks ?? [], report, today) : null;
  const proposal = preview?.proposal;
  const resumption = preview?.resumption;
  const proposedChange = proposal ?? resumption;
  const target = proposedChange ? state.calendar.weeks.find(w => w.week === proposedChange.week) : null;
  return <>
    <fieldset hidden={Boolean(direct && preview)} disabled={busy}>
      <legend>Week {week.week} outings</legend>
      {race ? <p>Record your race result. Walk breaks count in full. This closes the block without starting another plan.</p> :
        <p>{direct ? "Leave any unsure answers unreported." : "Report each required outing against the minutes on your calendar. An unreported outing stays unknown."}</p>}
      {week.workouts.map(run => {
        const date = displayCalendarDate(run.date);
        if (run.skipped) return <p key={run.date}>{date} · Planned skip. No make-up minutes.</p>;
        const event = run.role === "race";
        const assessment = saved || event ? undefined : assessments?.get(run.date);
        return <label key={run.date}>
          <span>{date} · <span id={id + run.date + "-minutes"}>{displayOutingDuration(run.minutes)}</span></span>
          <small id={id + run.date + "-role"}>{event ? "Marathon" : run.role === "long" ? week.phase === "lighter" ? "Familiar outing on your longer day" : "Longer-day outing" : "Easy outing"}</small>
          {logged?.has(run.date) && <small>From Track · {formatTrainingMinutes(logged.get(run.date)!)} min logged</small>}
          <select aria-label={`Outcome for ${date}`} aria-describedby={`${id}${run.date}-minutes ${id}${run.date}-role`} disabled={run.date > today || assessment === "shortened" || assessment === "matched"}
            value={report.results.find(row => row.date === run.date)?.outcome ?? "unknown"}
            onChange={event => change({ ...draft, results: draft.results.map(row => row.date === run.date ? {
              ...row, outcome: event.target.value as ThreeDayTrainingOutcome,
            } : row) })}>
            {event ? <>
              <option value="unknown">Choose your race result</option>
              <option value="finished">Finished the marathon</option>
              <option value="partial">Started but did not finish</option>
              <option value="missed">Did not start</option>
            </> : Object.entries(outcomes).filter(([value]) => value !== "planned_skip" && value !== "finished" &&
              (value !== "changed_rhythm" || calendar.mode.kind === "run_walk")).filter(([value]) => assessment !== "as_planned" ||
              ["comfortable", "changed_rhythm", "difficult", "unknown"].includes(value)).map(([value, text]) => <option key={value} value={value}>{text}</option>)}
          </select>
        </label>;
      })}
      <label>Any pain or unusual symptoms?
        <select value={report.safety} onChange={event => change({ ...draft, safety: event.target.value as ThreeDayTrainingReport["safety"] })}>
          <option value="unknown">Not reported</option>
          <option value="clear">No concerns</option>
          <option value="concern">Yes, I have a concern</option>
        </select>
      </label>
      {askAboutRecovery && <label>Do you feel back to your usual running?
        <select value={report.recovered === undefined ? "" : report.recovered ? "yes" : "no"} onChange={event => {
          const next = { ...draft };
          if (event.target.value) next.recovered = event.target.value === "yes"; else delete next.recovered;
          change(next);
        }}>
          <option value="">Not reported</option><option value="yes">Yes, I feel back to usual</option>
          <option value="no">No, I still feel off</option>
        </select>
      </label>}
      <button type="button" onClick={() => { setShowPreview(true); setKept(false); setPreviewVisits(n => n + 1); }}>Preview Training Check</button>
    </fieldset>
    {preview && <section className="check-decision" aria-label="Weekly check result" aria-live="polite">
      <h5 ref={resultHeading} tabIndex={-1}>{matchesSaved ? "Saved weekly report" : "Weekly report preview"}</h5>
      <p><strong>{preview.completed} of {week.workouts.filter(run => !run.skipped).length} required outings completed{report.results.some(row => row.outcome === "changed_rhythm") || race ? "" : " as planned"}.</strong> {preview.unknown} unreported.</p>
      {race && direct && <p>Walk breaks count in full. Recording the result closes this block.</p>}
      {direct && proposal && target ? <>
        <p><strong>{displayCalendarDate(proposal.date)}</strong><br />
          Current target {proposal.beforeMinutes} min · Suggested repeat {proposal.minutes} min</p>
        <p>Repeat your last comfortable longer outing from {displayCalendarDate(proposal.priorDate)}.
          Week {target.week} would go from {target.totalMinutes} to {target.totalMinutes - proposal.beforeMinutes + proposal.minutes} min. Other outings stay the same.</p>
        <details><summary>Why repeat this outing?</summary>
          <p>{preview.reason.replace(/\b\d{4}-\d{2}-\d{2}\b/g, displayCalendarDate)}</p>
          {preview.familiar?.minutes != null && <p>{displayCalendarDate(preview.familiar.date)} stays at {formatTrainingMinutes(preview.familiar.minutes)} minutes.</p>}
        </details>
      </> : <>
        <p>{preview.reason.replace(/\b\d{4}-\d{2}-\d{2}\b/g, displayCalendarDate)}</p>
        {preview.familiar?.minutes != null && <p>The familiar outing on {displayCalendarDate(preview.familiar.date)} stays at {formatTrainingMinutes(preview.familiar.minutes)} minutes.</p>}
        {proposal && target && <div>
          <p>The last comfortable longer outing was {proposal.minutes} minutes on {displayCalendarDate(proposal.priorDate)}.</p>
          <p><strong>Week {proposal.week} · {displayCalendarDate(proposal.date)}</strong>
            <br />Current target {proposal.beforeMinutes} min · Suggested repeat {proposal.minutes} min</p>
          <p>Week {target.week} total would change from {target.totalMinutes} to {target.totalMinutes - proposal.beforeMinutes + proposal.minutes} training minutes.
            {" "}All other outings keep their dates and durations.</p>
        </div>}
      </>}
      {resumption && target && <div>
        <p><strong>Week {target.week} · {displayCalendarDate(resumption.date)}</strong></p>
        <p>The current target is {resumption.beforeMinutes} minutes. Your week as scheduled is {target.totalMinutes} training minutes.</p>
        <ul aria-label="Compare longer outing options">
          <li><strong>Stay at {resumption.repeatMinutes} minutes</strong> · {target.totalMinutes - resumption.beforeMinutes + resumption.repeatMinutes} training minutes for the week.
            You completed {resumption.repeatMinutes} minutes comfortably on {displayCalendarDate(resumption.repeatDate)}.</li>
          <li><strong>Try {resumption.stepMinutes} minutes</strong> · {target.totalMinutes - resumption.beforeMinutes + resumption.stepMinutes} training minutes for the week.
            This was the target on {displayCalendarDate(resumption.stepDate)}. Your check-in confirms comfort at {resumption.repeatMinutes} minutes.</li>
        </ul>
        <p>Either choice changes only the outing on {displayCalendarDate(resumption.date)}.</p>
      </div>}
      {!matchesSaved && preview.canSave && <>
        <p>Saving records your answers and leaves every scheduled outing in place.</p>
        <button type="button" disabled={busy} onClick={() => submit({ kind: "report", report })} className="first-base-primary">Save weekly report</button>
      </>}
      {matchesSaved && proposedChange && !kept && <div className="first-base-actions">
        <button type="button" disabled={busy} onClick={() => { setKept(true); setPreviewVisits(n => n + 1); }}>{direct && proposal ? "Keep " + proposal.beforeMinutes + " min" : "Keep current schedule"}</button>
        {proposal && <button type="button" disabled={busy} onClick={() => submit({ kind: "repeat", week: report.week, targetDate: proposal.date, minutes: proposal.minutes })} className="first-base-primary">{direct ? "Change to " + proposal.minutes + " min" : "Apply this change"}</button>}
        {resumption && [resumption.repeatMinutes, resumption.stepMinutes].map(minutes => (
          <button type="button" key={minutes} disabled={busy} onClick={() => submit({ kind: "resume", week: report.week, targetDate: resumption.date, minutes })}>
            Use {minutes} minutes
          </button>
        ))}
      </div>}
      {kept && <p>Your current schedule stays in place. You can revisit the suggestion while the outing is still ahead.</p>}
      {direct && <button type="button" className="check-edit" disabled={busy} onClick={() => setShowPreview(false)}>Edit answers</button>}
    </section>}
  </>;
}

export default function ThreeDayTrainingCheck({ calendar, state, today, client, onSaved, reload }: {
  calendar: SavedThreeDayCalendar; state: ThreeDayTrainingState; today: DateOnly; client: ThreeDayCalendarAccount;
  onSaved: (next: SavedThreeDayCalendar) => void; reload: () => void;
}) {
  const closed = state.reports.some(report => report.week === 20);
  const eligible = state.calendar.weeks.filter(week => (!closed || week.week === 20) && week.startDate <= today);
  const [choice, setChoice] = useState<number | null>(null);
  const check = useTrainingCheck();
  const direct = Boolean(check);
  const next = direct ? nextThreeDayReview(calendar.input, state, today) : undefined;
  const week = eligible.find(w => w.week === (choice ?? next?.week)) ?? eligible.at(-1);
  const [busy, setBusy] = useState(false);
  const [applied, setApplied] = useState("");
  const [notice, setNotice] = useState("");
  const [failed, setFailed] = useState(false);
  const inFlight = useRef(false);
  const resultHeading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (notice || applied) resultHeading.current?.focus();
  }, [notice, applied]);
  const receipt = useRef<{ key: string; id: string } | null>(null);
  const changes = state.reviews.flatMap(({ action, reviewDate }) => "targetDate" in action ? [{ ...action, reviewDate }] : []);
  async function submit(action: ThreeDayTrainingAction) {
    if (inFlight.current) return;
    inFlight.current = true; setBusy(true); setNotice(""); setFailed(false);
    const key = JSON.stringify([calendar.revision, action]);
    if (receipt.current?.key !== key) receipt.current = { key, id: crypto.randomUUID() };
    try {
      const next = await client.saveCheck(calendar.revision, action, receipt.current.id);
      onSaved(next);
      if (direct && "targetDate" in action) {
        setApplied(displayCalendarDate(action.targetDate) + " is now " + action.minutes + " min. Other outings stay the same.");
        return;
      }
      setNotice(action.kind === "date" ? "Schedule saved." : action.kind === "report" ? "Weekly report saved. Your schedule is unchanged." : "Change saved. Your calendar now shows the duration you chose.");
    } catch {
      setFailed(true);
    } finally {
      inFlight.current = false; setBusy(false);
    }
  }
  const early = client.personal && next && today < next.workouts[2].date;
  const dates = client.personal && <ThreeDayDateReview key={calendar.revision} input={calendar.input} state={state}
    today={today} busy={busy} save={action => void submit(action)} />;
  return <section aria-label="Marathon Training Check">
    <h4>{closed ? "Training block closed" : direct ? "Review your week" : "Marathon Training Check"}</h4>
    {(!direct || early || calendar.mode.kind === "run_walk") && <p>{direct && !early && calendar.mode.kind === "run_walk" ? "Run " + calendar.mode.runSeconds + " sec · Walk " + calendar.mode.walkSeconds + " sec" : calendar.mode.kind === "run_walk" ? `Your outings include ${calendar.mode.runSeconds} seconds running and ${calendar.mode.walkSeconds} seconds walking.` : "Use your usual continuous running rhythm."}</p>}
    {busy && <CheckProgress>Saving your check…</CheckProgress>}
    {applied ? <div role="status" className="check-decision">
      <h5 ref={resultHeading} tabIndex={-1}>Calendar updated</h5><p>{applied}</p>
      <button type="button" onClick={() => setApplied("")}>Review reports</button>
    </div> : early && !notice ? <>
      <p>Check in after your outing on {displayCalendarDate(next.workouts[2].date)}.</p>
      {dates}
    </> : !week ? <p>Your first check-in opens in week 1, starting {displayCalendarDate(state.calendar.weeks[0].startDate)}.</p> : <>
      <label>Training week
        <select value={week.week} disabled={busy} onChange={event => { setChoice(Number(event.target.value)); setFailed(false); setNotice(""); }}>
          {eligible.map(w => <option key={w.week} value={w.week}>Week {w.week} · {direct ? displayCalendarDate(w.startDate).split(", ")[1] : displayCalendarDate(w.startDate)}{!direct && state.reports.some(r => r.week === w.week) ? " · Saved report" : ""}</option>)}
        </select>
      </label>
      {check?.reviewWeek?.(week.workouts[week.workouts.length - 1].date)}
      <WeeklyReport key={`${week.week}-${calendar.revision}-${today}`} week={week} saved={state.reports.find(r => r.week === week.week)}
        state={state} calendar={calendar} today={today} busy={busy} resultHeading={resultHeading} submit={action => void submit(action)} />
    </>}
    {dates && !early && next && next.week < 19 && <details><summary>Adjust an upcoming date</summary>{dates}</details>}
    {changes.length > 0 && <details open={!direct}><summary>Saved calendar changes</summary>
      <ul aria-label="Saved calendar changes">{changes.map(change => <li key={change.targetDate}>
        {displayCalendarDate(change.targetDate)} · {change.minutes} min · Approved {displayCalendarDate(change.reviewDate)}
      </li>)}</ul></details>}
    {notice && <p role="status">{notice}</p>}
    {failed && <div role="alert"><p>Your save could not be confirmed. Reload the calendar to check its latest dates and reports before trying again.</p>
      <button type="button" onClick={reload}>Reload saved calendar</button></div>}
  </section>;
}
