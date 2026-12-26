import { CheckProgress, MinuteOption, QuickAnswer } from "./CheckControls";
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

const outcomeLabels: Record<ThreeDayTrainingOutcome, string> = {
  finished: "Finished", changed_rhythm: "Breaks changed", planned_skip: "Planned skip",
  unknown: "Not reported", comfortable: "Comfortable", difficult: "Unusually hard",
  partial: "Shortened", travel_miss: "Travel", missed: "Missed",
};

function WeeklyReport({ week, saved, state, today, calendar, busy, resultHeading, submit, initialDraft, onEdit }: {
  week: ThreeDayCalendarWeek; saved?: ThreeDayTrainingReport; state: ThreeDayTrainingState; today: DateOnly;
  initialDraft?: ThreeDayTrainingReport; onEdit: (draft: ThreeDayTrainingReport) => void;
  calendar: SavedThreeDayCalendar; busy: boolean; resultHeading: RefObject<HTMLHeadingElement>; submit: (action: ThreeDayTrainingAction) => void;
}) {
  const direct = useTrainingCheck();
  const { linkedMinutes: logged, assessments } = direct ?? {};
  const askAboutRecovery = needsThreeDayRecoveryCheck(state, week.week);
  const [draft, setReport] = useState<ThreeDayTrainingReport>(() => initialDraft ?? ({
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
  const [showPreview, setShowPreview] = useState(Boolean(saved && !initialDraft));
  const race = week.phase === "race";
  const matchesSaved = saved?.safety === report.safety && (!askAboutRecovery || saved.recovered === report.recovered) &&
    report.results.every(row => saved.results.some(previous => previous.date === row.date && previous.outcome === row.outcome));
  const id = useId();
  const [kept, setKept] = useState(false);
  const [previewVisits, setPreviewVisits] = useState(0);
  useEffect(() => {
    if (previewVisits) resultHeading.current?.focus();
  }, [previewVisits, resultHeading]);
  const form = useRef<HTMLFieldSetElement>(null);
  const [editVisits, setEditVisits] = useState(0);
  useEffect(() => {
    if (editVisits) form.current?.querySelector<HTMLElement>("select:enabled, input:enabled")?.focus();
  }, [editVisits]);
  function change(next: ThreeDayTrainingReport) {
    onEdit(next); setReport(next); setShowPreview(false); setKept(false);
  }
  const preview = showPreview ? previewThreeDayTrainingCheck(calendar.input, calendar.trainingChecks ?? [], report, today) : null;
  const proposal = preview?.proposal;
  const resumption = preview?.resumption;
  const proposedChange = proposal ?? resumption;
  const target = proposedChange ? state.calendar.weeks.find(w => w.week === proposedChange.week) : null;
  return <>
    {direct && !preview && <div className="check-intro">
      <h4 className="check-headline">{race ? "How did race week go?" : "How did your runs go?"}</h4>
      {calendar.mode.kind === "run_walk" && <small>Run {calendar.mode.runSeconds} sec · Walk {calendar.mode.walkSeconds} sec</small>}
    </div>}
    <fieldset ref={form} className={direct ? "check-outings" : undefined} hidden={Boolean(direct && preview)} disabled={busy || (race && Boolean(saved))}>
      <legend className={direct ? "check-quiet-status" : undefined}>Week {week.week} outings</legend>
      {race ? <p>Record your race result. Walk breaks count in full. This closes the block without starting another plan.</p> :
        !direct && <p>Report each required outing against the minutes on your calendar. An unreported outing stays unknown.</p>}
      {week.workouts.map(run => {
        const date = displayCalendarDate(run.date);
        if (run.skipped) return <p key={run.date}>{date} · Planned skip. No make-up minutes.</p>;
        const event = run.role === "race";
        const assessment = saved || event ? undefined : assessments?.get(run.date);
        return <label className={direct ? "check-run" : undefined} key={run.date}>
          <span>{direct ? <small>{date.split(", ").slice(0, 2).join(", ")}</small> : date + " · "}<span id={id + run.date + "-minutes"}>{displayOutingDuration(run.minutes)}</span></span>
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
              ["comfortable", "changed_rhythm", "difficult", "unknown"].includes(value)).map(([value, text]) => <option key={value} value={value}>{direct && value !== "travel_miss" ? outcomeLabels[value as ThreeDayTrainingOutcome] : text}</option>)}
          </select>
        </label>;
      })}
      {direct ? <>
        <QuickAnswer label="Any pain or unusual symptoms?" value={report.safety}
          choices={[["clear","No concerns"], ["concern","Yes"], ["unknown","Not reported"]] as const}
          change={safety => change({ ...draft, safety })} />
        {askAboutRecovery && <QuickAnswer label="Do you feel back to your usual running?"
          value={String(report.recovered)} choices={[["true","Yes"], ["false","No"], ["undefined","Not reported"]]}
          change={value => {
            const next = { ...draft };
            if (value === "undefined") delete next.recovered;
            else next.recovered = value === "true";
            change(next);
          }} />}
      </> : <>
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
      </>}
      <button className="first-base-primary" type="button" onClick={() => { setShowPreview(true); setKept(false); setPreviewVisits(n => n + 1); }}>Preview Training Check</button>
    </fieldset>
    {preview && <section className="check-decision" aria-label="Weekly check result" aria-live="polite">
      <h5 ref={resultHeading} className={direct ? "check-headline" : undefined} tabIndex={-1}>
        {direct && proposedChange ? matchesSaved ? "Choose your long run" : "Your next long run" : matchesSaved ? "Saved weekly report" : "Weekly report preview"}</h5>
      {direct && <div className="check-tally">{report.results.map(row =>
        <span key={row.date} data-outcome={row.outcome}>{displayCalendarDate(row.date).split(",")[0]}
          <b>{race && row.date === week.workouts[2].date && row.outcome === "partial" ? "Did not finish" :
            race && row.date === week.workouts[2].date && row.outcome === "missed" ? "Did not start" : outcomeLabels[row.outcome]}</b>
        </span>)}</div>}
      {direct ? <small>Reported · {preview.completed} of {week.workouts.filter(run => !run.skipped).length} completed{preview.unknown > 0 && " · " + preview.unknown + " unreported"}
         {" · "}{week.workouts.filter(run => !run.skipped && logged?.has(run.date)).length} logged in Track
        {matchesSaved && " · Report saved for week " + week.week}</small> : <p><strong>{preview.completed} of {week.workouts.filter(run => !run.skipped).length} required outings completed{report.results.some(row => row.outcome === "changed_rhythm") || race ? "" : " as planned"}.</strong> {preview.unknown} unreported.</p>}
      {race && direct && <p>Walk breaks count in full. Recording the result closes this block.</p>}
      {direct && proposal && target ? <>
        <div className="check-change">
          <strong>{displayCalendarDate(proposal.date)}</strong>
          <div className="check-pair">
            <MinuteOption label="Scheduled" minutes={proposal.beforeMinutes} total={target.totalMinutes} scale={proposal.beforeMinutes} />
            <MinuteOption label="Suggested" minutes={proposal.minutes} total={target.totalMinutes - proposal.beforeMinutes + proposal.minutes} scale={proposal.beforeMinutes} />
          </div>
        </div>
        <p>Repeat your comfortable run from {displayCalendarDate(proposal.priorDate)}. Only this outing changes.</p>
        <details><summary>Why repeat this outing?</summary>
          <p>{preview.reason.replace(/\b\d{4}-\d{2}-\d{2}\b/g, displayCalendarDate)}</p>
          {preview.familiar?.minutes != null && <p>{displayCalendarDate(preview.familiar.date)} stays at {formatTrainingMinutes(preview.familiar.minutes)} minutes.</p>}
        </details>
      </> : direct && resumption ? null : <>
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
      {resumption && target && (direct ? <div className="check-change">
        <strong>{displayCalendarDate(resumption.date)} · {resumption.beforeMinutes} min scheduled</strong>
        <div className="check-pair">
          <MinuteOption label="Repeat" minutes={resumption.repeatMinutes} total={target.totalMinutes - resumption.beforeMinutes + resumption.repeatMinutes} scale={resumption.beforeMinutes} />
          <MinuteOption label="Next step" minutes={resumption.stepMinutes} total={target.totalMinutes - resumption.beforeMinutes + resumption.stepMinutes} scale={resumption.beforeMinutes} />
        </div>
        <small>Only this outing changes.</small>
        <details><summary>Why these options?</summary><p>{preview.reason.replace(/\b\d{4}-\d{2}-\d{2}\b/g, displayCalendarDate)}</p></details>
      </div> : <div>
        <p><strong>Week {target.week} · {displayCalendarDate(resumption.date)}</strong></p>
        <p>The current target is {resumption.beforeMinutes} minutes. Your week as scheduled is {target.totalMinutes} training minutes.</p>
        <ul aria-label="Compare longer outing options">
          <li><strong>Stay at {resumption.repeatMinutes} minutes</strong> · {target.totalMinutes - resumption.beforeMinutes + resumption.repeatMinutes} training minutes for the week.
            You completed {resumption.repeatMinutes} minutes comfortably on {displayCalendarDate(resumption.repeatDate)}.</li>
          <li><strong>Try {resumption.stepMinutes} minutes</strong> · {target.totalMinutes - resumption.beforeMinutes + resumption.stepMinutes} training minutes for the week.
            This was the target on {displayCalendarDate(resumption.stepDate)}. Your check-in confirms comfort at {resumption.repeatMinutes} minutes.</li>
        </ul>
        <p>Either choice changes only the outing on {displayCalendarDate(resumption.date)}.</p>
      </div>)}
      {!matchesSaved && !(race && saved) && preview.canSave && <>
        <p>{direct ? "Save your answers first. Your calendar stays the same." : "Saving records your answers and leaves every scheduled outing in place."}</p>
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
      {direct && !(race && saved) && <button type="button" className="check-edit" disabled={busy} onClick={() => { change(draft); setEditVisits(n => n + 1); }}>Edit answers</button>}
    </section>}
  </>;
}

export default function ThreeDayTrainingCheck({ calendar, state, today, client, onSaved, reload }: {
  calendar: SavedThreeDayCalendar; state: ThreeDayTrainingState; today: DateOnly; client: ThreeDayCalendarAccount;
  onSaved: (next: SavedThreeDayCalendar) => void; reload: () => void;
}) {
  const closed = state.reports.some(report => report.week === 20);
  const eligible = state.calendar.weeks.filter(week => (!closed || week.week === 20) && week.startDate <= today);
  const drafts = useRef(new Map<number, ThreeDayTrainingReport>());
  const [choice, setChoice] = useState<number | null>(null);
  const check = useTrainingCheck();
  const direct = Boolean(check);
  const next = direct ? nextThreeDayReview(calendar.input, state, today) : undefined;
  const current = eligible.at(-1);
  const suggested = direct && (current?.phase === "taper" || current?.phase === "race") ? current : next;
  const week = eligible.find(w => w.week === (choice ?? suggested?.week)) ?? eligible.at(-1);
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
      if (action.kind === "report") {
        drafts.current.delete(action.report.week);
        if (direct) setChoice(action.report.week);
      }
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
    {(closed || !direct) && <h4>{closed ? "Training block closed" : "Marathon Training Check"}</h4>}
    {(!direct || (early && !notice)) && <p>{calendar.mode.kind === "run_walk" ? `Your outings include ${calendar.mode.runSeconds} seconds running and ${calendar.mode.walkSeconds} seconds walking.` : "Use your usual continuous running rhythm."}</p>}
    {busy && <CheckProgress>Saving your check…</CheckProgress>}
    {applied ? <div role="status" className="check-decision check-change">
      <h5 className="check-headline" ref={resultHeading} tabIndex={-1}>Calendar updated</h5><p>{applied}</p>
      <button type="button" onClick={() => setApplied("")}>Review reports</button>
    </div> : early && !notice ? <>
      <p>Check in after your outing on {displayCalendarDate(next.workouts[2].date)}.</p>
      {dates && <details><summary>Adjust an upcoming date</summary>{dates}</details>}
    </> : !week ? <p>Your first check-in opens in week 1, starting {displayCalendarDate(state.calendar.weeks[0].startDate)}.</p> : <>
      <label className={direct ? "check-week-select" : undefined}>Training week
        <select value={week.week} disabled={busy} onChange={event => { setChoice(Number(event.target.value)); setFailed(false); setNotice(""); }}>
          {eligible.map(w => <option key={w.week} value={w.week}>Week {w.week} · {direct ? displayCalendarDate(w.startDate).split(", ")[1] : displayCalendarDate(w.startDate)}{!direct && state.reports.some(r => r.week === w.week) ? " · Saved report" : ""}</option>)}
        </select>
      </label>
      {check?.reviewWeek?.(week.workouts[week.workouts.length - 1].date)}
      <WeeklyReport initialDraft={drafts.current.get(week.week)} onEdit={draft => {
        drafts.current.set(week.week, draft);
        setNotice("");
      }} key={`${week.week}-${calendar.revision}-${today}`} week={week} saved={state.reports.find(r => r.week === week.week)}
        state={state} calendar={calendar} today={today} busy={busy} resultHeading={resultHeading} submit={action => void submit(action)} />
    </>}
    {dates && !early && next && next.week < 19 && <details><summary>Adjust an upcoming date</summary>{dates}</details>}
    {changes.length > 0 && <details open={!direct}><summary>Saved calendar changes</summary>
      <ul aria-label="Saved calendar changes">{changes.map(change => <li key={change.targetDate}>
        {displayCalendarDate(change.targetDate)} · {change.minutes} min · Approved {displayCalendarDate(change.reviewDate)}
      </li>)}</ul></details>}
    {notice && <p className={direct && notice.startsWith("Weekly report saved") ? "check-quiet-status" : undefined} role="status">{notice}</p>}
    {failed && <div role="alert"><p>Your save could not be confirmed. Reload the calendar to check its latest dates and reports before trying again.</p>
      <button type="button" onClick={reload}>Reload saved calendar</button></div>}
  </section>;
}
