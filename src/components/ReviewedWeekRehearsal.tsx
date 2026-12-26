import { CheckProgress } from "./CheckControls";
import { useTrainingCheck } from "./trainingCheckContext";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { DateOnly } from "../domain/training/dates";
import type { ReviewedWeekClient } from "../services/reviewedWeekClient";
import "./FirstBaseWeekRehearsal.css";

export interface WeekEditorProps<Action, Plan> {
  saved: Plan | null;
  review(action: Action): void;
  cancel(): void;
  onEdit(): void;
}

interface Props<Action, Plan> {
  client: ReviewedWeekClient<Action, Plan>;
  today: DateOnly;
  label: string;
  practiceOnly?: boolean;
  savedLabel: string;
  previewLabel: string;
  savedTitle(plan: Plan): string;
  previewTitle(plan: Plan, saved: Plan | null): string;
  form(props: WeekEditorProps<Action, Plan>): ReactNode;
  nextWeekLabel?: string;
  changes?(before: Plan, after: Plan): ReactNode;
  summary(plan: Plan, preview: boolean): ReactNode;
  nextCheck(plan: Plan): { date: DateOnly; notice: string } | null;
  evaluate(
    saved: Plan | null,
    action: Action,
    today: DateOnly,
  ): { kind: "preview"; plan: Plan } | { kind: "hold"; reason: string };
}
interface Preview<Action, Plan> {
  action: Action;
  plan: Plan;
  date: DateOnly;
  requestId: string;
}

export function ReviewedWeekSession<Action, Plan extends { revision: number }>(
  props: Omit<Props<Action, Plan>, "client"> & {
    initial: Plan | null;
    save: ReviewedWeekClient<Action, Plan>["save"];
    reload(): void;
  },
) {
  const { today, save, initial, reload, evaluate } = props;
  const [saved, setSaved] = useState(initial);
  const direct = useTrainingCheck();
  const reportUnconfirmedSave = direct?.reportUnconfirmedSave;
  useEffect(() => { reportUnconfirmedSave?.(false); }, [reportUnconfirmedSave]);
  const [checking, setChecking] = useState(() => {
    const next = initial && props.nextCheck(initial);
    return Boolean(direct && next && today >= next.date);
  });
  const [preview, setPreview] = useState<Preview<Action, Plan> | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState(false);
  const [saving, setSaving] = useState(false);
  const savingLock = useRef(false);
  const previewHeading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (preview) previewHeading.current?.focus();
  }, [preview]);
  function review(action: Action) {
    const result = evaluate(saved, action, today);
    if (result.kind === "hold") {
      setMessage(result.reason);
      return;
    }
    setMessage("");
    setPreview({ action, plan: result.plan, date: today, requestId: crypto.randomUUID() });
  }
  async function accept() {
    if (!preview || savingLock.current) return;
    if (preview.date !== today) {
      setPreview(null);
      setMessage("The date changed. Preview the week again to see the current dates.");
      return;
    }
    savingLock.current = true;
    setSaving(true);
    try {
      setSaved(await save(saved?.revision ?? 0, preview.action, today, preview.requestId));
      setPreview(null);
      setChecking(false);
    } catch {
      reportUnconfirmedSave?.(true);
      setError(true);
    } finally {
      savingLock.current = false;
      setSaving(false);
    }
  }
  function cancel() {
    setMessage("");
    setPreview(null);
    setChecking(false);
  }
  if (error)
    return (
      <LoadError
        reload={reload}
        message="Your save could not be confirmed. Reload to see the week on your account."
      />
    );
  const check = saved ? props.nextCheck(saved) : null;
  return (
    <section className="first-base-week" aria-label={props.label}>
      {(!saved || checking) && (
        <div hidden={Boolean(preview)}>
          {props.form({ saved, review, cancel, onEdit: () => setMessage("") })}
        </div>
      )}
      {saving && <CheckProgress>Saving your week…</CheckProgress>}
      {message && <p role="status">{message}</p>}
      {preview && (
        <section aria-label={props.previewLabel}>
          <h2 tabIndex={-1} ref={previewHeading}>
            {props.previewTitle(preview.plan, saved)}
          </h2>
          {props.practiceOnly && <p>Saving this practice week won’t change your training calendar.</p>}
          {direct && saved && props.changes ? <>
            {props.changes(saved, preview.plan)}
            <details><summary>See next week’s schedule</summary>{props.summary(preview.plan, true)}</details>
          </> : props.summary(preview.plan, true)}
          <div className="first-base-actions">
            <button
              className="first-base-primary"
              type="button"
              disabled={saving}
              onClick={() => void accept()}
            >
              {saving ? "Saving…" : props.practiceOnly ? "Save practice week" : direct && saved && props.nextWeekLabel ? props.nextWeekLabel : "Accept this week"}
            </button>
            <button type="button" disabled={saving} onClick={() => setPreview(null)}>
              Edit my answers
            </button>
            {saved && (
              <button type="button" disabled={saving} onClick={cancel}>
                {direct ? "Leave next week unscheduled" : "Keep my saved week"}
              </button>
            )}
          </div>
        </section>
      )}
      {saved && !checking && (
        <section aria-label={props.savedLabel}>
          <h2>{props.savedTitle(saved)}</h2>
          {props.practiceOnly && <p>Practice week saved. Your training calendar is unchanged.</p>}
          {props.summary(saved, false)}
          {check &&
            (today >= check.date ? (
              <button
                type="button"
                className="first-base-primary"
                onClick={() => setChecking(true)}
              >
                Check in on this week
              </button>
            ) : (
              <p>{check.notice}</p>
            ))}
        </section>
      )}
    </section>
  );
}

function LoadError({ message, reload }: { message: string; reload(): void }) {
  return (
    <div role="alert" className="first-base-week">
      <p>{message}</p>
      <button type="button" onClick={reload}>
        Reload saved week
      </button>
    </div>
  );
}

export default function ReviewedWeekRehearsal<Action, Plan extends { revision: number }>(
  props: Props<Action, Plan>,
) {
  const { client } = props;
  const [attempt, setAttempt] = useState(0);
  const [load, setLoad] = useState<{
    client: typeof client;
    attempt: number;
    plan: Plan | null;
    failed: boolean;
  } | null>(null);
  useEffect(() => {
    let current = true;
    client
      .load()
      .then((plan) => {
        if (current) setLoad({ client, attempt, plan, failed: false });
      })
      .catch(() => {
        if (current) setLoad({ client, attempt, plan: null, failed: true });
      });
    return () => {
      current = false;
    };
  }, [attempt, client]);
  if (!load || load.client !== client || load.attempt !== attempt)
    return <CheckProgress>Loading your saved week…</CheckProgress>;
  const reload = () => setAttempt((index) => index + 1);
  if (load.failed)
    return <LoadError reload={reload} message="Your saved week could not be loaded." />;
  return <ReviewedWeekSession {...props} initial={load.plan} save={client.save} reload={reload} />;
}
