import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { TrainingCheckContext, type TrainingCheckEvidence } from "./trainingCheckContext";
import TrainingCheckEntry from "./TrainingCheckEntry";
import "./ClosedBetaAdaptationSurface.css";

export default function PathwayTrainingCheck({ title, copy, action, available, evidence, children, onDismiss, startAfterSetup, refreshOnDismiss, reviewKey = "", backLabel = "Back to Home" }: {
  onDismiss?(): void;
  startAfterSetup?(): void;
  reviewKey?: string;
  refreshOnDismiss?: boolean;
  backLabel?: string;
  title: string;
  copy: string;
  action: string;
  available: boolean;
  evidence: TrainingCheckEvidence;
  children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [uncertain, setUncertain] = useState(false);
  const [opened, setOpened] = useState(false);
  const [visit, setVisit] = useState<string | null>(null);

  useLayoutEffect(() => {
    if (!startAfterSetup || !available) return;
    setVisit(reviewKey);
    setOpened(true);
    startAfterSetup();
  }, [available, reviewKey, startAfterSetup]);

  useEffect(() => {
    // A published calendar has arrived. Resume Home with its confirmed next workout.
    if (opened && visit !== reviewKey) setOpened(false);
  }, [opened, visit, reviewKey]);

  useEffect(() => {
    const element = dialog.current;
    if (!opened || !element) return;
    const openingButton = trigger.current;
    element.showModal();
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      element.close();
      document.body.style.overflow = previous;
      if (openingButton?.isConnected) openingButton.focus();
      else document.querySelector<HTMLButtonElement>('nav[aria-label="Training sections"] [aria-current="page"]')?.focus();
    };
  }, [opened]);

  function dismiss() {
    setOpened(false);
    if (refreshOnDismiss) setVisit(null);
    onDismiss?.();
  }

  return <>
    {(available || uncertain) && <TrainingCheckEntry
      title={uncertain ? "Check whether your week was saved" : title}
      copy={uncertain ? "Reopen your check to confirm which week is on your calendar." : copy}
      action={uncertain ? "Resume Training Check" : action}
      trigger={trigger} onOpen={() => { setVisit(reviewKey); setOpened(true); }} />}
    {visit !== null && <dialog ref={dialog} className="closed-beta-adaptation-experience pathway-check-dialog" aria-label="Training Check"
      onCancel={event => { event.preventDefault(); dismiss(); }}>
      <div className="closed-beta-adaptation-experience-shell">
        <header><p className="closed-beta-adaptation-eyebrow">Training Check</p>
          <button type="button" className="closed-beta-adaptation-return" onClick={dismiss}>{backLabel}</button>
        </header>
        <TrainingCheckContext.Provider key={visit} value={{ ...evidence, reportUnconfirmedSave: setUncertain }}>{children}</TrainingCheckContext.Provider>
      </div>
    </dialog>}
  </>;
}
