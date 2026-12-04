import { useEffect, useRef, useState } from "react";
import type { DateOnly } from "../domain/training/dates";
import type { FiveDayWednesdayMutation } from "../domain/training/fiveDayWednesdayEvidence";
import type {
  FiveDayWednesdayEvidenceClient, FiveDayWednesdayEvidenceSnapshot,
} from "../services/fiveDayWednesdayEvidenceClient";
import { formatPerceivedEffort } from "./perceivedEffort";

type Snapshot = FiveDayWednesdayEvidenceSnapshot;
type Save = (mutation: FiveDayWednesdayMutation) => void;
type LoadState = { status: "loading" } | { status: "error"; message: string }
  | { status: "ready"; evidence: Snapshot; saved?: boolean };

const dateFormat = new Intl.DateTimeFormat("en-US", { weekday: "long", month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
const dateText = (date: DateOnly) => dateFormat.format(new Date(date + "T12:00:00Z"));
const miles = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });
const sources = { manual: "Manual entry", apple_health: "Apple Health", garmin_connect: "Garmin Connect" };
const outcomes = {
  unreported: "Unreported", skipped: "Intentionally skipped", completed: "Completed",
  completed_unusually_hard: "Completed and felt unusually hard",
};

function RunDescription({ run, id }: { run: Snapshot["optionalRuns"][number]; id?: string }) {
  const clock = new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit", timeZone: run.timeZone });
  return <span id={id}>{miles.format(run.miles)} mi · {sources[run.source]} · {clock.format(new Date(run.startedAt))}
    {" · "}{Math.round(run.durationSeconds / 60)} min
    {run.recordedEffort !== null && <> · Logged effort {formatPerceivedEffort(run.recordedEffort)}</>}</span>;
}

function Feedback({ evidence, runId, save, busy }: { evidence: Snapshot; runId: string; save: Save; busy: boolean }) {
  const [effort, setEffort] = useState(evidence.effort);
  const [recovery, setRecovery] = useState(evidence.recovery);
  return <fieldset disabled={busy}>
    <legend>Your check-in</legend>
    <p>You can report effort now and come back after you’ve had time to recover.</p>
    <label>How did Wednesday feel?
      <select value={effort ?? ""} onChange={e => setEffort(e.target.value === "manageable" ? "manageable"
        : e.target.value === "unusually_hard" ? "unusually_hard" : null)}>
        <option value="">Not reported</option><option value="manageable">Manageable</option>
        <option value="unusually_hard">Unusually hard</option>
      </select>
    </label>
    <label>How is your recovery?
      <select value={recovery ?? ""} onChange={e => setRecovery(e.target.value === "recovered" ? "recovered"
        : e.target.value === "still_recovering" ? "still_recovering" : null)}>
        <option value="">Not reported</option><option value="recovered">Recovered</option>
        <option value="still_recovering">Still recovering</option>
      </select>
    </label>
    <button type="button" disabled={effort === evidence.effort && recovery === evidence.recovery}
      onClick={() => save({ kind: "feedback", weekStart: evidence.weekStart, runId, effort, recovery })}>Save check-in</button>
  </fieldset>;
}

function EvidenceDetails({ evidence, save, busy }: { evidence: Snapshot; save: Save; busy: boolean }) {
  const { candidates, creditedRunId, weekStart } = evidence;
  const eligible = candidates.filter(run => run.eligible);
  return <>
    <p><time dateTime={evidence.wednesdayDate}>{dateText(evidence.wednesdayDate)}</time> · {evidence.plannedWednesdayMiles} mi easy</p>
    <p>Wednesday status · <strong>{outcomes[evidence.status]}</strong></p>
    <h5>Recorded activity</h5>
    <p>This week has {miles.format(evidence.actualMiles)} recorded miles, including {miles.format(evidence.optionalMiles)} optional miles.
      Wednesday has {creditedRunId === null ? "0" : "1"} of 1 required runs credited.</p>
    {evidence.needsReview && <p role="status">The previously confirmed run changed or is no longer available. Review the current activity.</p>}
    {candidates.length === 0 && <p>No Wednesday run has been recorded. If you logged one in Track, refresh to check again.</p>}
    {eligible.length > 1 && !creditedRunId && <p>More than one Wednesday run could fit. Choose the one you meant to count. You can leave this unresolved if you’re unsure.</p>}
    {eligible.length === 1 && !creditedRunId && <p>Confirm the recorded run if it was your planned Wednesday outing.</p>}
    <fieldset disabled={busy}>
      <legend>Wednesday runs</legend>
      {candidates.length > 0 && <ul>{candidates.map(run => <li key={run.runId}>
        <RunDescription run={run} id={`wednesday-run-${run.runId}`} />{" "}
        {run.runId === creditedRunId ? <strong>Credited to Wednesday</strong>
          : run.eligible ? <button type="button" aria-describedby={`wednesday-run-${run.runId}`} onClick={() => save({kind: "confirm", weekStart, runId: run.runId})}>
            Use this run for Wednesday</button>
          : <span>Linked to another planned workout</span>}
      </li>)}</ul>}
      {evidence.status !== "skipped" && <button type="button" onClick={() => save({kind: "skip", weekStart})}>Mark Wednesday as skipped</button>}
      {creditedRunId && <p>Changing the credited run or clearing the report clears its check-in. Your Track runs stay saved.</p>}
      {(evidence.status !== "unreported" || evidence.needsReview) && <button type="button"
        onClick={() => save({kind: "clear", weekStart})}>Clear Wednesday report</button>}
    </fieldset>
    {evidence.optionalRuns.length > 0 && <details><summary>Optional runs this week</summary>
      <p>These miles count toward the week. Wednesday keeps its own completion credit.</p>
      <ul>{evidence.optionalRuns.map(run => <li key={run.runId}><time dateTime={run.date}>{dateText(run.date)}</time> · <RunDescription run={run} /></li>)}</ul>
    </details>}
    {creditedRunId && <Feedback key={evidence.revision + ":" + creditedRunId} runId={creditedRunId}
      evidence={evidence} save={save} busy={busy} />}
    <p>Checking in keeps the approved {evidence.plannedWeekMiles}-mile week and {evidence.plannedSundayMiles}-mile Sunday unchanged.</p>
  </>;
}

export default function InternalFiveDayWednesdayCheck({ client, weekStart }: { client: FiveDayWednesdayEvidenceClient; weekStart: DateOnly }) {
  const [open, setOpen] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<LoadState>({ status: "loading" });
  const saving = useRef(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!open) return;
    let current = true;
    void client.load().then(evidence => {
      if (!current) return;
      setState(evidence && evidence.weekStart === weekStart ? {status: "ready", evidence}
        : {status: "error", message: "Could not find the approved Wednesday for this week. Reopen your saved practice week."});
    }).catch(() => {
      if (current) setState({status: "error", message: "Could not load this account’s Wednesday activity. Try refreshing."});
    });
    return () => { current = false; };
  }, [open, attempt, client, weekStart]);
  function refresh() {
    setState({status: "loading"});
    setAttempt(value => value + 1);
  }
  async function save(mutation: FiveDayWednesdayMutation) {
    if (state.status !== "ready" || saving.current) return;
    saving.current = true;
    setBusy(true);
    try {
      const evidence = await client.save(state.evidence.revision, mutation, crypto.randomUUID());
      if (evidence.weekStart !== weekStart) throw new Error("The saved week changed");
      setState({status: "ready", evidence, saved: true});
    } catch (error) {
      const stale = error instanceof Error && "code" in error && error.code === "functions/aborted";
      setState({status: "error", message: stale
        ? "Your Wednesday report changed. Refresh recorded activity before making another choice."
        : "Could not confirm that change. Refresh recorded activity to see your saved report."});
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }
  return <>
    <button type="button" aria-expanded={open} disabled={busy} onClick={() => {
      setOpen(previous => !previous);
      setState({status: "loading"});
    }}>{open ? "Close Wednesday Training Check" : "Review Wednesday in Training Check"}</button>
    {open && <section aria-label="Wednesday Training Check">
      <h4>Wednesday Training Check</h4>
      <p>Review runs logged for the approved week. The opening week’s example activity is separate.</p>
      {state.status === "loading" && <p role="status">Loading recorded activity…</p>}
      {state.status === "error" && <p role="alert">{state.message}</p>}
      {state.status === "ready" && <EvidenceDetails evidence={state.evidence} busy={busy} save={save} />}
      {busy ? <p role="status">Saving Wednesday report…</p>
        : state.status === "ready" && state.saved && <p role="status">Wednesday report saved.</p>}
      <button type="button" disabled={busy || state.status === "loading"} onClick={refresh}>Refresh recorded activity</button>
    </section>}
  </>;
}
