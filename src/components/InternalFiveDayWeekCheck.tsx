import { assessmentLabels } from "../domain/training/workoutOutcome";
import { assessmentKey, useTrainingCheck } from "./trainingCheckContext";
import { Fragment, useEffect, useRef, useState, type ReactNode } from "react";
import type { DateOnly } from "../domain/training/dates";
import { fiveDayReviewMiles as miles, type FiveDayOutingEvidence, type FiveDayWeekMutation } from "../domain/training/fiveDayWeekEvidence";
import type { FiveDayWeekEvidenceClient, FiveDayWeekEvidenceSnapshot } from "../services/fiveDayWeekEvidenceClient";
import { formatPerceivedEffort } from "./perceivedEffort";

type Snapshot = FiveDayWeekEvidenceSnapshot;
type Save = (mutation: FiveDayWeekMutation) => void;
type LoadState = { status: "loading" } | { status: "error"; message: string }
  | { status: "ready"; evidence: Snapshot; saved?: boolean; errorMessage?: string };

const dateFormat = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
const dateText = (date: DateOnly) => dateFormat.format(new Date(date + "T12:00:00Z"));
const weekday = (outing: FiveDayOutingEvidence) => outing.day.charAt(0).toUpperCase() + outing.day.slice(1);
const sources = { manual: "Manual entry", apple_health: "Apple Health", garmin_connect: "Garmin Connect" };
const outcomes = {
  unreported: "Unreported", skipped: "Intentionally skipped", completed: "Completed",
  completed_unusually_hard: "Completed and felt unusually hard",
};

function pendingReport(outing: FiveDayOutingEvidence, allowsWeekReport: boolean) {
  if (outing.needsReview) return "Review the previous match";
  if (outing.status === "skipped") return null;
  if (outing.status === "unreported") {
    return outing.candidates.some(run => run.eligible) ? "Match or skip this outing" : "Outcome pending";
  }
  if (allowsWeekReport && outing.recovery === "still_recovering") return "Still recovering";
  if (allowsWeekReport && outing.effort !== "unusually_hard") {
    const credited = outing.candidates.find(run => run.runId === outing.creditedRunId);
    if (!outing.effort && (credited?.recordedEffort === "harder_than_expected" || credited?.recordedEffort === "much_harder_than_expected")) {
      return "Check how this harder run felt";
    }
    return null;
  }
  if (!outing.effort && !outing.recovery) return "Effort and recovery pending";
  if (!outing.effort) return "Effort pending";
  if (!outing.recovery) return "Recovery pending";
  return null;
}

function RunDescription({ run, id }: { run: Snapshot["optionalRuns"][number]; id?: string }) {
  const clock = new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit", timeZone: run.timeZone });
  return <span id={id}>{miles.format(run.miles)} mi · {sources[run.source]} · {clock.format(new Date(run.startedAt))}
    {" · "}{Math.round(run.durationSeconds / 60)} min
    {run.recordedEffort !== null && <> · Logged effort {formatPerceivedEffort(run.recordedEffort)}</>}</span>;
}

type FeedbackDraft = Pick<FiveDayOutingEvidence, "effort" | "recovery">;
type DraftProps = { draft: FeedbackDraft | null; setDraft: (draft: FeedbackDraft | null) => void };
type OutingProps = DraftProps & { outing: FiveDayOutingEvidence; weekStart: DateOnly; save: Save; busy: boolean };

function Feedback({ outing, weekStart, runId, save, busy, draft, setDraft }: OutingProps & { runId: string }) {
  const { effort, recovery } = draft ?? outing;
  function edit(patch: Partial<FeedbackDraft>) {
    const edited = { effort, recovery, ...patch };
    setDraft(edited.effort === outing.effort && edited.recovery === outing.recovery ? null : edited);
  }
  return <fieldset disabled={busy}>
    <legend>Your check-in</legend>
    <label>How did {weekday(outing)} feel?
      <select value={effort ?? ""} onChange={e => edit({ effort: e.target.value === "manageable" ? "manageable"
        : e.target.value === "unusually_hard" ? "unusually_hard" : null })}>
        <option value="">Not reported</option><option value="manageable">Manageable</option>
        <option value="unusually_hard">Unusually hard</option>
      </select>
    </label>
    <label>How is your recovery?
      <select value={recovery ?? ""} onChange={e => edit({ recovery: e.target.value === "recovered" ? "recovered"
        : e.target.value === "still_recovering" ? "still_recovering" : null })}>
        <option value="">Not reported</option><option value="recovered">Recovered</option>
        <option value="still_recovering">Still recovering</option>
      </select>
    </label>
    <button type="button" disabled={!draft}
      onClick={() => save({ kind: "feedback", weekStart, date: outing.date, runId, effort, recovery })}>Save check-in</button>
    {draft && <button type="button" onClick={() => setDraft(null)}>Discard check-in changes</button>}
  </fieldset>;
}

function ReviewOuting(props: OutingProps) {
  const { outing, weekStart, save, busy } = props;
  const { date, creditedRunId, candidates } = outing;
  const name = weekday(outing);
  const eligible = candidates.filter(run => run.eligible);
  return <section aria-label={name + " outing"}>
    <h5>{name}, <time dateTime={date}>{dateText(date)}</time></h5>
    {outing.needsReview && <p role="status">The previously confirmed run changed or is no longer available. Review the current activity.</p>}
    {candidates.length === 0 && <p>No {name} run has been recorded. If you logged one in Track, refresh to check again.</p>}
    {eligible.length > 1 && !creditedRunId && <p>More than one {name} run could fit. Choose the one you meant to count, or leave the match open.</p>}
    {eligible.length === 1 && !creditedRunId && <p>Confirm the recorded run if it was your planned {name} outing.</p>}
    <fieldset disabled={busy || Boolean(props.draft)}>
      <legend>{name} runs</legend>
      {candidates.length > 0 && <ul>{candidates.map(run => <li key={run.runId}>
        <RunDescription run={run} id={`week-run-${run.runId}`} />{" "}
        {run.runId === creditedRunId ? <strong>Credited to {name}</strong>
          : run.eligible ? <button type="button" aria-describedby={`week-run-${run.runId}`}
            onClick={() => save({kind: "confirm", weekStart, date, runId: run.runId})}>Use this run for {name}</button>
          : <span>Linked to another planned workout</span>}
      </li>)}</ul>}
      {!outing.workoutAssessment && outing.status !== "skipped" && <button type="button" onClick={() => save({kind: "skip", weekStart, date})}>Mark {name} as skipped</button>}
      {outing.creditedFromTrack && <p>Track linked this run to the scheduled workout.</p>}
      {creditedRunId && <p>Changing the match also clears this outing’s effort and recovery reports.</p>}
      {!outing.creditedFromTrack && (outing.status !== "unreported" || outing.needsReview) && <button type="button"
        onClick={() => save({kind: "clear", weekStart, date})}>Clear {name} report</button>}
    </fieldset>
    {creditedRunId && <Feedback key={creditedRunId + ":" + outing.effort + ":" + outing.recovery} {...props} runId={creditedRunId} />}
  </section>;
}

function EvidenceDetails({ evidence, save, busy, selectedDate, selectDate, allowsWeekReport, draft, setDraft }: DraftProps & {
  evidence: Snapshot; save: Save; busy: boolean; allowsWeekReport: boolean; selectedDate: DateOnly | null; selectDate: (date: DateOnly | null) => void;
}) {
  const direct = Boolean(useTrainingCheck());
  const waiting = (day: FiveDayOutingEvidence) => {
    const run = day.candidates.find(candidate => candidate.runId === day.creditedRunId);
    return !day.workoutAssessment && day.creditedFromTrack && run && miles.format(run.miles) !== miles.format(day.plannedMiles)
      && run.miles < day.plannedMiles;
  };
  const pendingCount = evidence.days.filter(waiting).length;
  return <>
    <p><strong>{evidence.requiredCompleted - pendingCount}/{evidence.days.length} prescribed runs completed</strong></p>
    <p>{miles.format(evidence.actualMiles)} recorded miles, including {miles.format(evidence.optionalMiles)} optional miles.</p>
    <p>{allowsWeekReport ? "Confirm the prescribed outings. You can report how the week felt once below and open any outing to record an exception." : "Choose an outing to review its recorded runs and report how it felt."}</p>
    <details open={!direct || evidence.days.some(day => day.needsReview || day.status === "unreported")}><summary>Review individual outings</summary>
    <table aria-label="Required outings" className="five-day-review-table">
      <thead><tr><th scope="col">Outing</th><th scope="col">Planned</th><th scope="col">Recorded</th><th scope="col">Check-in</th></tr></thead>
      <tbody>{evidence.days.map(outing => {
        const pending = pendingReport(outing, allowsWeekReport);
        const selected = outing.date === selectedDate;
        const editorId = "weekly-outing-" + outing.date;
        return <Fragment key={outing.date}><tr>
          <th scope="row">
            <button type="button" aria-label={"Review " + weekday(outing)} aria-expanded={selected} aria-controls={selected ? editorId : undefined}
              disabled={busy || Boolean(draft)} onClick={() => selectDate(selected ? null : outing.date)}>{weekday(outing)}</button>
            <time dateTime={outing.date}>{dateText(outing.date)}</time>
          </th>
          <td>{miles.format(outing.plannedMiles)} mi</td><td>{miles.format(outing.recordedMiles)} mi</td>
          <td>{waiting(outing) ? "Matched" : outing.workoutAssessment ? assessmentLabels[outing.workoutAssessment] : outcomes[outing.status]}{pending && <small>{pending}</small>}</td>
        </tr>
          {selected && <tr><td colSpan={4} id={editorId}>
            <ReviewOuting outing={outing} weekStart={evidence.weekStart} save={save} busy={busy} draft={draft} setDraft={setDraft} />
          </td></tr>}
        </Fragment>;
      })}</tbody>
    </table>
    </details>
    {evidence.optionalRuns.length > 0 && <details><summary>Optional runs this week</summary>
      <ul>{evidence.optionalRuns.map(run => <li key={run.runId}><time dateTime={run.date}>{dateText(run.date)}</time> · <RunDescription run={run} /></li>)}</ul>
    </details>}
  </>;
}

export default function InternalFiveDayWeekCheck({ client, weekStart, renderDecision }: {
  client: FiveDayWeekEvidenceClient; weekStart: DateOnly;
  renderDecision?: (evidence: Snapshot, busy: boolean) => ReactNode;
}) {
  const shared = useTrainingCheck();
  const direct = Boolean(shared);
  const [open, setOpen] = useState(direct);
  const [selectedDate, setSelectedDate] = useState<DateOnly | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [draft, setDraft] = useState<FeedbackDraft | null>(null);
  const [state, setState] = useState<LoadState>({ status: "loading" });
  const saving = useRef(false);
  const [busy, setBusy] = useState(false);
  const editing = busy || draft !== null;
  // The linked run can be reassessed without changing the weekly report revision.
  const answers = assessmentKey(shared);
  useEffect(() => {
    if (!open) return;
    let current = true;
    void client.load().then(evidence => {
      if (!current) return;
      setState(evidence && evidence.weekStart === weekStart ? {status: "ready", evidence}
        : {status: "error", message: "Could not find the approved week. Reopen your saved practice week."});
    }).catch(() => {
      if (current) setState({status: "error", message: "Could not load this account’s weekly activity. Try refreshing."});
    });
    return () => { current = false; };
  }, [open, attempt, client, weekStart, answers]);
  function refresh() {
    shared?.reportUnconfirmedSave?.(false);
    setDraft(null);
    setState({status: "loading"});
    setAttempt(value => value + 1);
  }
  async function save(mutation: FiveDayWeekMutation) {
    if (state.status !== "ready" || saving.current) return;
    saving.current = true;
    setBusy(true);
    try {
      const evidence = await client.save(state.evidence.revision, mutation, crypto.randomUUID());
      if (evidence.weekStart !== weekStart) throw new Error("The saved week changed");
      setDraft(null);
      setState({status: "ready", evidence, saved: true});
    } catch (error) {
      let message = "Could not confirm that change. Refresh recorded activity to see your saved report.";
      if (error instanceof Error && "code" in error) {
        if (error.code === "functions/aborted") {
          message = "Your week review changed. Refresh recorded activity before making another choice.";
        } else if (error.code === "functions/invalid-argument") {
          // Let the runner open the earlier outing and correct its match directly.
          setState({ status: "ready", evidence: state.evidence, errorMessage: error.message });
          return;
        }
      }
      shared?.reportUnconfirmedSave?.(true);
      setDraft(null);
      setState({ status: "error", message });
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }
  return <>
    {!direct && <button type="button" aria-expanded={open} disabled={editing} onClick={() => {
      setOpen(previous => !previous);
      setState({status: "loading"});
    }}>{open ? "Close weekly Training Check" : "Review week in Training Check"}</button>}
    {open && <section aria-label="Weekly Training Check">
      <h4>Weekly Training Check</h4>
      {state.status === "loading" && <p role="status">Loading recorded activity…</p>}
      {state.status === "error" && <p role="alert">{state.message}</p>}
      {state.status === "ready" && state.errorMessage && <p role="alert">{state.errorMessage}</p>}
      {state.status === "ready" && <EvidenceDetails evidence={state.evidence} busy={busy} save={save}
        selectedDate={selectedDate} selectDate={setSelectedDate} allowsWeekReport={Boolean(renderDecision)} draft={draft} setDraft={setDraft} />}
      {busy ? <p role="status">Saving outing report…</p>
        : state.status === "ready" && state.saved && <p role="status">Outing report saved.</p>}
      <button type="button" disabled={editing || state.status === "loading"} onClick={refresh}>Refresh recorded activity</button>
      {draft && renderDecision && <p role="status">Save or discard the outing check-in before choosing next week.</p>}
      {state.status === "ready" && renderDecision?.(state.evidence, editing)}
    </section>}
  </>;
}
