import { useEffect, useRef, useState, type ReactNode } from "react";
import { canonicalJson } from "../domain/materialCommands/contract";
import { developmentWeekPlanIds as ids } from "../domain/training/developmentWeekIds";
import { goalMilestone, type FuturePlanGoal, type GoalComparison, type GoalTarget, type SavedGoal } from "../domain/training/futurePlanGoal";
import type { UserProfile } from "../domain/training/types";
import { requestGoal } from "../services/futurePlanGoalClient";
import { GoalContext, usePlanGoal } from "./futureGoalContext";
import "./FuturePlanGoal.css";

export function FutureGoalProvider({ ownerId, profile, planId, children }: {
  ownerId: string; profile: UserProfile; planId?: string | null; children: ReactNode;
}) {
  const [attempt, setAttempt] = useState(0);
  const [saved, setSaved] = useState<SavedGoal | null>();
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  useEffect(() => {
    let active = true;
    requestGoal(ownerId).then(goal => { if (active) setSaved(goal); }, () => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [ownerId, attempt]);
  function reload() {
    setFailed(false);
    setSaved(undefined);
    setAttempt(n => n + 1);
  }
  async function save(mutation: FuturePlanGoal) {
    if (pending.current || failed || saved === undefined) return false;
    pending.current = true;
    setBusy(true);
    try {
      setSaved(await requestGoal(ownerId, { mutation, expectedRevision: saved?.revision ?? 0 }));
      return true;
    } catch {
      setFailed(true);
      return false;
    } finally {
      setBusy(false);
      pending.current = false;
    }
  }
  return <GoalContext.Provider value={{ saved, busy, failed, reload, save, profile, planId }}>{children}</GoalContext.Provider>;
}

const labels = { four: "Four days", five: "Five days" };

export default function PlanGoal({ comparison, next, children }: {
  comparison?: GoalComparison;
  next?: (target: GoalTarget) => string;
  children?: ReactNode;
}) {
  const state = usePlanGoal();
  const [edit, setEdit] = useState(false);
  const [target, setTarget] = useState<GoalTarget>("four");
  const [message, setMessage] = useState("");
  if (!state) return null;
  const { saved, profile, planId, busy, failed, reload, save } = state;
  if (failed) return <div role="alert">Couldn’t confirm your goal. Your calendar is unchanged.
    <button type="button" onClick={() => { setEdit(false); setMessage(""); reload(); }}>Reload goal</button>
  </div>;
  if (saved === undefined) return null;
  const current = saved?.target;
  const active = planId === ids.fourMarathon ? "four" : planId === ids.fiveDayMarathon ? "five" : null;
  const same = current === target && (!comparison || canonicalJson(comparison) === canonicalJson(saved?.comparison));
  const milestone = current && (active === current ? "You’re already following this plan. Keep reviewing your scheduled weeks."
    : next?.(current) ?? goalMilestone(current, profile.availableTrainingDays ?? [],
      profile.preferredLongRunDay, profile.currentRunningFrequencyDaysPerWeek));
  async function update(value: GoalTarget | null) {
    if (await save({ target: value, comparison: value ? comparison ?? null : null })) {
      setMessage(value ? "Goal saved. Your calendar is unchanged." : "Goal cleared. Your calendar is unchanged.");
      setEdit(false);
    }
  }
  return <section className="future-goal" aria-label="Future plan goal">
    {current && <>
      <h3>Future goal · {labels[current]} a week</h3>
      <p>{milestone}</p>
      {children}
    </>}
    {!edit ? <button type="button" className="goal-edit" onClick={() => {
      setTarget(current ?? "four"); setEdit(true); setMessage("");
    }}>{current ? "Edit future goal" : "Set a future marathon goal"}</button> :
      <fieldset disabled={busy}>
        <legend>Higher-mileage plan · 20 weeks</legend>
        <label>Running days per week
          <select value={target} onChange={e => setTarget(e.target.value === "five" ? "five" : "four")}>
            <option value="four">Four days</option>
            <option value="five">Five days</option>
          </select>
        </label>
        <small>{comparison && "Keep these comparison answers for your next review. "}Saving a goal leaves your race date and workouts alone.</small>
        <button type="button" className="first-base-primary" disabled={same} onClick={() => void update(target)}>
          {busy ? "Saving…" : "Save future goal"}
        </button>
        {current && <button type="button" onClick={() => void update(null)}>Clear future goal</button>}
        <button type="button" onClick={() => setEdit(false)}>Cancel</button>
      </fieldset>}
    {message && <small role="status">{message}</small>}
  </section>;
}
