import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  evaluateFiveDayAccountWednesday, restoreFiveDayAccountWeek,
  type FiveDayAccountFeedback, type FiveDayAccountMutation, type SavedFiveDayAccountWeek,
} from "../domain/training/fiveDayAccountWeek";
import { scheduleWeekdays, weekdays } from "../domain/training/rehearsalWeekCalendar";
import type { FiveDayCheckPreview } from "../domain/training/fiveDayTrainingCheck";
import type { FiveDayAccountWeekClient } from "../services/fiveDayAccountWeekClient";
import type { FiveDayWeekEvidenceClient } from "../services/fiveDayWeekEvidenceClient";
import type { FiveDayNextWeekClient, SavedFiveDayNextWeek } from "../services/fiveDayNextWeekClient";
import InternalFiveDayNextWeek, { ActiveFiveDayNextWeek } from "./InternalFiveDayNextWeek";
import InternalFiveDayWeekCheck from "./InternalFiveDayWeekCheck";
import "./InternalPlanProposalRehearsal.css";
import "./InternalFiveDayAccountWeek.css";

interface Props {
  ownerId: string;
  client: FiveDayAccountWeekClient;
  evidenceClient?: FiveDayWeekEvidenceClient;
  nextWeekClient?: FiveDayNextWeekClient;
  surface: "home" | "plan";
  children?: (panel: ReactNode) => ReactNode;
}

type Loaded = { status: "loading" } | { status: "ready"; week: SavedFiveDayAccountWeek | null; nextWeek: SavedFiveDayNextWeek | null }
  | { status: "error"; message: string };

const dateLabel = new Intl.DateTimeFormat("en-US", {
  weekday: "long", year: "numeric", month: "short", day: "numeric", timeZone: "UTC",
});
const dateText = (date: string) => dateLabel.format(new Date(date + "T12:00:00Z"));

function WeekTable({ week, title, compare = false }: { week: FiveDayCheckPreview; title: string; compare?: boolean }) {
  return <table aria-label={title}>
    <thead><tr><th scope="col">Date</th>{compare && <th scope="col">Current</th>}
      <th scope="col">{compare ? "Proposed" : "Distance"}</th><th scope="col">Workout</th></tr></thead>
    <tbody>{week.days.filter(day => day.kind !== "off").map(day => <tr key={day.date}>
      <th scope="row"><time dateTime={day.date}>{dateText(day.date)}</time></th>
      {compare && <td>{day.previousMiles} mi</td>}<td>{day.miles} mi</td>
      <td>{day.kind === "long" ? "Easy long run" : "Easy run"}</td></tr>)}</tbody>
    <tfoot><tr><th scope="row">Weekly total</th>{compare && <td>{week.previousTotalMiles} mi</td>}
      <td>{week.totalMiles} mi</td><td>5 required runs</td></tr></tfoot>
  </table>;
}

const initialFeedback: FiveDayAccountFeedback = {
  feel: null, wouldRepeat: null, wednesdayAvailable: true, wednesdayLimitMinutes: null,
};

function Review({ week, busy, onSave }: {
  week: SavedFiveDayAccountWeek;
  busy: boolean;
  onSave: (mutation: FiveDayAccountMutation) => void;
}) {
  const [answers, setAnswers] = useState<FiveDayAccountFeedback>(initialFeedback);
  const [preview, setPreview] = useState<FiveDayCheckPreview | null>(null);
  const check = evaluateFiveDayAccountWednesday(week, answers);
  function answer(patch: Partial<FiveDayAccountFeedback>) {
    setAnswers(previous => ({ ...previous, ...patch }));
    setPreview(null);
  }
  return <fieldset disabled={busy}>
    <legend>Review Wednesday</legend>
    <p>Wednesday could go from three miles to four, about 40 minutes at the example runner’s elapsed pace. You can keep your current week.</p>
    <label>How did five running days feel?
      <select value={answers.feel ?? ""} onChange={e => answer({ feel: e.target.value === "manageable" ? "manageable" : e.target.value === "hard" ? "hard" : null })}>
        <option value="">Choose an answer</option><option value="manageable">Manageable</option><option value="hard">Unusually hard</option>
      </select></label>
    <label>Would you repeat this schedule?
      <select value={answers.wouldRepeat === null ? "" : String(answers.wouldRepeat)} onChange={e => answer({ wouldRepeat: e.target.value === "" ? null : e.target.value === "true" })}>
        <option value="">Choose an answer</option><option value="true">Yes</option><option value="false">No</option>
      </select></label>
    <label><input type="checkbox" checked={answers.wednesdayAvailable} onChange={e => answer({ wednesdayAvailable: e.target.checked })} /> Wednesday is available</label>
    <label>Wednesday time limit in minutes (optional)
      <input type="number" min="0" step="1" value={answers.wednesdayLimitMinutes ?? ""} onChange={e => answer({ wednesdayLimitMinutes: e.target.value === "" ? null : Number(e.target.value) })} /></label>
    {check.reasons.length > 0 && <ul>{check.reasons.map(reason => <li key={reason}>{reason}</li>)}</ul>}
    {check.change?.conflicts.map(reason => <p key={reason}>{reason}</p>)}
    {!preview && <button type="button" disabled={!check.change || !!check.change.conflicts.length}
      onClick={() => setPreview(check.change)}>Preview Wednesday’s extra mile</button>}
    {preview && <section aria-label="Wednesday comparison">
      <h4>One additional mile on Wednesday</h4>
      <WeekTable title="Proposed week" week={preview} compare />
      <button type="button" onClick={() => setPreview(null)}>Cancel preview</button>
      <button type="button" onClick={() => onSave({ kind: "acceptWednesday", reviewedWeekStart: preview.startDate, ...answers })}>Accept the 25-mile week</button>
    </section>}
  </fieldset>;
}

function AccountWeek({ client, evidenceClient, nextWeekClient, surface, children }: Omit<Props, "ownerId">) {
  const [state, setState] = useState<Loaded>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const saving = useRef(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let current = true;
    void client.load().then(async week => {
      const nextWeek = week?.accepted && nextWeekClient ? await nextWeekClient.load() : null;
      if (current) setState({ status: "ready", week, nextWeek });
    }).catch(() => {
      if (current) setState({ status: "error", message: "Could not read the saved practice week for this account. Check access to the development rehearsal and try again." });
    });
    return () => { current = false; };
  }, [client, nextWeekClient, attempt]);
  function reload() {
    setState({ status: "loading" });
    setAttempt(a => a + 1);
  }
  async function save(mutation: FiveDayAccountMutation) {
    if (state.status !== "ready" || saving.current) return;
    saving.current = true;
    setBusy(true);
    try {
      const week = await client.save(state.week?.revision ?? 0, mutation, crypto.randomUUID());
      setState({ status: "ready", week, nextWeek: null });
    } catch (error) {
      const stale = error instanceof Error && "code" in error && error.code === "functions/aborted";
      setState({ status: "error", message: stale
        ? "Your saved practice week changed. Reload it before reviewing another choice."
        : "The save could not be confirmed. Reload your practice week to see what was saved." });
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }
  const saved = state.status === "ready" ? state.week : null;
  const week = saved ? restoreFiveDayAccountWeek(saved) : null;
  const credit = saved ? evaluateFiveDayAccountWednesday(saved, initialFeedback).credit : null;
  const openingActivity = saved && week && credit && <details><summary>Opening week’s practice activity</summary>
    <p>Week of {dateText(saved.openingStartDate)}. The example runner completed {credit.requiredCompleted}/{credit.requiredTotal} required runs
      and logged {credit.actualMiles} actual miles, including {credit.optionalMiles} optional miles.</p>
    <ul>{scheduleWeekdays(saved.openingStartDate, weekdays).map(({ day, date }) => {
      const report = saved.reports[day];
      if (!report || report.outcome === "skipped") return null;
      const optional = week.days.some(outing => outing.day === day && outing.kind === "off");
      return <li key={date}><time dateTime={date}>{dateText(date)}</time> · {report.actualMiles} mi · {optional ? "Optional" : "Required"} · {report.outcome}</li>;
    })}</ul>
  </details>;
  const panel = <section className="internal-plan-rehearsal five-day-account-week" aria-label="Saved five-day rehearsal">
    <header><p className="internal-plan-rehearsal-eyebrow">Development account rehearsal · {surface === "home" ? "Home" : "Plan"}</p>
      <h2>Saved five-day rehearsal</h2></header>
    {state.status === "loading" && <p role="status">Loading your saved practice week…</p>}
    {state.status === "error" && <>
      <p role="alert">{state.message}</p>
      <button type="button" onClick={reload}>Reload saved week</button>
    </>}
    {state.status === "ready" && !saved && <>
      <p>This example starts with five familiar runs totaling 24 miles, including a nine-mile Sunday. The weekly goal is 30 miles. No race is selected.</p>
      <p>Starting the rehearsal saves a practice week and an example log on your development account. Your real plan and logged runs stay unchanged.</p>
      {surface === "home" ? <button type="button" disabled={busy} onClick={() => void save({ kind: "start" })}>Save the 24-mile practice week</button>
        : <p>Start the practice week from Home when you’re ready.</p>}
    </>}
    {state.status === "ready" && state.nextWeek && <>
      <ActiveFiveDayNextWeek saved={state.nextWeek} />
      {openingActivity}
    </>}
    {state.status === "ready" && !state.nextWeek && saved && week && credit && <>
      <h3>Practice week of {dateText(week.startDate)}</h3>
      <p>This worked example runs through {dateText(week.days[6].date)}.</p>
      <p>Weekly goal {saved.goalWeeklyMiles} mi · No race selected · Sunday long run</p>
      <WeekTable title="Saved practice week" week={week} />
      {openingActivity}
      {saved.accepted ? <>
        <p>The extra mile on Wednesday is saved. Review the five outings to decide what comes next.</p>
        {surface === "home" && evidenceClient && <InternalFiveDayWeekCheck
          key={week.startDate} weekStart={week.startDate} client={evidenceClient}
          renderDecision={nextWeekClient && ((evidence, editingOuting) => <InternalFiveDayNextWeek
            client={nextWeekClient} evidence={evidence} editingOuting={editingOuting}
            reload={reload} onAccepted={nextWeek => setState({ status: "ready", week: saved, nextWeek })} />)} />}
      </>
        : surface === "home" ? <Review key={saved.revision} week={saved} busy={busy} onSave={save} />
        : <p>You can compare a change to Wednesday from Home.</p>}
    </>}
    {busy && <p role="status">Saving your practice week…</p>}
  </section>;
  return children ? children(panel) : panel;
}

export default function InternalFiveDayAccountWeek({ ownerId, ...props }: Props) {
  return <AccountWeek key={ownerId} {...props} />;
}
