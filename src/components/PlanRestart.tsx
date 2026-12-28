import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { UserProfile } from "../domain/training";
import RunnerOnboarding from "../onboarding/RunnerOnboarding";
import { beginRestart, requestRestart, type Replacement, type Restart } from "../services/planRestart";
import { useTrainingData } from "../training/useTrainingData";
import RestartWeek from "./RestartWeek";
import "./ClosedBetaAdaptationSurface.css";
import "./PlanRestart.css";

type Session = { stored: UserProfile; name: string; restart: Restart; preview: boolean };

function Preview({ session, back, close }: { session: Session; back(): void; close(): void }) {
  const { stored, name, restart } = session;
  const training = useTrainingData();
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const [choice, stage] = useState<Replacement>();
  const [status, setStatus] = useState<"review" | "saving" | "syncing" | "uncertain" | "failed">("review");
  const sending = useRef(false);
  const { reload, activePlanState: pointer } = training;
  const changed = pointer?.activePlanId !== restart.planId || pointer.activePlanRevision !== restart.revision ||
    training.profile?.updatedAt !== restart.profileUpdatedAt;
  const synced = pointer && pointer.activePlanRevision > restart.revision &&
    training.profile?.updatedAt !== restart.profileUpdatedAt &&
    training.plans.some(plan => plan.status === "active" && plan.id === pointer.activePlanId && plan.createdAt === pointer.approvedAt) &&
    training.workouts.some(w => w.planId === pointer.activePlanId && w.createdAt === pointer.approvedAt);
  const busy = status === "saving";
  const writable = training.canWrite && !training.hasPendingRunSave;
  const done = status === "syncing" && synced;

  useLayoutEffect(() => {
    const element = dialog.current!;
    element.showModal();
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { element.close(); document.body.style.overflow = previous; };
  }, []);
  useLayoutEffect(() => { heading.current?.focus(); }, [choice, done]);
  useEffect(() => {
    if (status !== "syncing" || synced) return;
    const timer = setTimeout(() => void reload(), 5000);
    return () => clearTimeout(timer);
  }, [status, synced, reload]);

  function dismiss(edit = false) {
    if (sending.current) return;
    choice?.reject(new Error("Review closed."));
    if (edit) back();
    else close();
  }

  async function approve() {
    if (!choice || sending.current || !writable) return;
    sending.current = true;
    setStatus("saving");
    try {
      const result = await requestRestart(stored.id, restart, choice.operation, choice.request);
      choice.resolve(result);
      setStatus("syncing");
    } catch (error) {
      const code = error && typeof error === "object" && "code" in error ? error.code : "";
      setStatus(["functions/aborted", "functions/failed-precondition", "functions/invalid-argument",
        "functions/permission-denied"].includes(String(code)) ? "failed" : "uncertain");
    } finally {
      sending.current = false;
    }
  }

  const stale = changed && status === "review";
  return <dialog ref={dialog} className="closed-beta-adaptation-experience pathway-check-dialog"
    aria-label="Training Check" onCancel={event => { event.preventDefault(); dismiss(); }}>
    <div className="closed-beta-adaptation-experience-shell">
      <header>
        <p className="closed-beta-adaptation-eyebrow">Training Check</p>
        {!busy && <button type="button" className="closed-beta-adaptation-return" onClick={() => dismiss()}>
          {status === "review" && !changed ? "Keep current plan" : "Back to Plan"}
        </button>}
      </header>
      <div className="pathway-check-content restart-review">
        <h2 tabIndex={-1} ref={heading}>{done ? "Your new week is ready" : stale || status === "failed" ? "Review your plan again"
          : choice ? "Replace your current plan?" : "Your new starting week"}</h2>
        {busy || status === "syncing" ? <p role="status">{done ? "Your new setup and calendar are saved. Your history is in Track."
          : busy ? "Saving your new week…" : "Updating your calendar…"}</p>
          : stale || status === "failed" ? <p role="alert">{stale ? "Your calendar or profile changed."
            : "We couldn’t apply this week. Check your calendar, training days and beta access."} Return to Plan and start again with your latest details.</p>
          : status === "uncertain" ? <>
            <p role="alert">We couldn’t confirm the replacement. Check Plan or reconnect and retry the same approval.</p>
            <button disabled={!writable} onClick={() => void approve()}>Retry approval</button>
          </> : choice ? <>
            <div className="restart-summary">
              <p><strong>What changes</strong>We’ll archive <b>{name}</b>, save your new answers and start the week you just reviewed.</p>
              <p><strong>What stays</strong>Your logged runs and their workout links, shoes, connected services and beta access.</p>
            </div>
            {!writable && <p role="status">Wait for your training data to sync before confirming.</p>}
            <div className="restart-actions">
              <button className="first-base-primary" disabled={!writable} onClick={() => void approve()}>Replace plan and save setup</button>
              <button onClick={() => dismiss(true)}>Review answers</button>
            </div>
          </> : <>
            <p>Review the dates and effort. You’ll confirm once more before anything changes.</p>
            <button className="restart-edit" onClick={() => dismiss(true)}>Change answers</button>
            <RestartWeek restart={restart} stored={stored} runs={training.runs} stage={stage} />
          </>}
      </div>
    </div>
  </dialog>;
}

export default function PlanRestart() {
  const { profile, activePlanState, plans, canWrite, hasPendingRunSave } = useTrainingData();
  const active = plans.find(p => p.status === "active" && p.id === activePlanState?.activePlanId);
  const [session, setSession] = useState<Session>();
  const trigger = useRef<HTMLButtonElement>(null);
  function close() { setSession(undefined); trigger.current?.focus(); }
  if (!session && (!active || !profile || !activePlanState)) return null;
  return <>
    <div className="plan-restart">
      <button type="button" ref={trigger} disabled={!canWrite || hasPendingRunSave} aria-haspopup="dialog"
        onClick={() => active && profile && activePlanState && setSession({
          name: active.name, stored: profile, restart: beginRestart(profile, activePlanState), preview: false,
        })}>Start over</button>
    </div>
    {session && createPortal(session.preview
      ? <Preview session={session} back={() => setSession({ ...session, preview: false })} close={close} />
      : <RunnerOnboarding profile={session.stored} allowTrainingFirst onClose={close}
          restart={{ initial: session.restart.draft, preview: draft => setSession({
            ...session, restart: { ...session.restart, draft }, preview: true,
          }) }} />, document.body)}
  </>;
}
