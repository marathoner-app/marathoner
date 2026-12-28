import { useContext, useEffect, useRef, useState } from "react";
import { developmentWeekPlanIds } from "../domain/training/developmentWeekIds";
import { scheduleWeekdays } from "../domain/training/rehearsalWeekCalendar";
import type { Weekday } from "../domain/training/types";
import { routineOutings, routineProblem, routineScale, type RoutineReview, type UsualRun } from "../domain/training/usualWeek";
import { loadRoutine, saveRoutine } from "../services/usualWeekClient";
import { PublishWeekContext } from "../training/usePublishedWeek";
import { CheckProgress, QuickAnswer } from "./CheckControls";
import { useTrainingCheck } from "./trainingCheckContext";
import { formatDate } from "./workoutFormatting";
import "./UsualWeek.css";

export function Editor({ review, save, busy }: {
  review: RoutineReview; save: (runs: UsualRun[]) => void; busy: boolean;
}) {
  const { previous, available, count, unit } = review;
  const scale = routineScale(unit);
  const distance = (meters: number) => Number((meters / scale).toFixed(2)) + (unit === "mile" ? " mi" : " km");
  const [values, setValues] = useState<Partial<Record<Weekday, string>>>({});
  const [confirmed, setConfirmed] = useState(false);
  const [feel, setFeel] = useState("");
  const days = scheduleWeekdays(review.start, previous ? previous.runs.map(run => run.day) : available);
  const runs = previous?.runs ?? days.filter(({ day }) => values[day]).map(({ day }) =>
    ({ day, meters: Math.round(Number(values[day]) * scale) }));
  const total = runs.reduce((sum, run) => sum + run.meters, 0);
  const problem = routineProblem(review, runs);
  if (review.hold) return <p role="status">{review.hold}</p>;
  if (available.length < count || previous?.runs.some(r => !available.includes(r.day))) {
    return <p role="status">Your usual runs need more available days. Review your days in Edit runner profile before scheduling.</p>;
  }
  if (previous && problem) {
    return <p role="status">Your saved routine no longer fits your profile. Review your usual distances and running frequency in Edit runner profile.</p>;
  }
  return <fieldset className="first-base-week usual-week" disabled={busy}>
    <legend>Your usual week</legend>
    {previous && <QuickAnswer label="How did this week feel?" value={feel}
      choices={[["comfortable", "Comfortable"], ["hard", "Unusually hard"], ["concern", "Pain or unusual symptoms"]]}
      change={value => { setConfirmed(false); setFeel(value); }} />}
    {previous && feel !== "comfortable" ? feel &&
      <p role="status">{feel === "concern" ? "Pause and follow up on your symptoms before running again."
        : "Take time to recover. Come back when this routine feels manageable again."}</p> :
      <>
        <p>{previous ? "Repeat these easy runs without adding distance or making up missed runs."
          : "Enter the distance you normally run on " + (count === 1 ? "one day." : count + " days.") +
            (days.length > count ? " Leave the others blank." : "")}</p>
        <strong aria-live="polite">{distance(total)} planned · {distance(review.weekly)} usual</strong>
        {days.map(({ day, date }) => {
          const label = day[0].toUpperCase() + day.slice(1);
          return <label className="usual-day" key={day}>
            <span>{formatDate(date)}</span>
            {previous ? <strong>{distance(previous.runs.find(r => r.day === day)!.meters)}</strong>
              : <input aria-label={label + " distance"} type="number" inputMode="decimal" min="0.01" step="0.01"
                placeholder={unit === "mile" ? "mi" : "km"} value={values[day] ?? ""}
                onChange={e => { setConfirmed(false); setValues({ ...values, [day]: e.target.value }); }} />}
          </label>;
        })}
        {problem ? <p role="status">{problem}</p> :
          <label><input type="checkbox" checked={confirmed} onChange={e => setConfirmed(e.target.checked)} />
            {" "}These are my usual runs and I feel comfortable repeating them.</label>}
        <button type="button" className="first-base-primary" disabled={!!problem || !confirmed}
          onClick={() => save(runs)}>{previous ? "Repeat my week" : "Accept my usual week"}</button>
        {busy && <CheckProgress>Saving your week…</CheckProgress>}
      </>}
  </fieldset>;
}

export default function UsualWeek({ ownerId }: { ownerId: string }) {
  const publish = useContext(PublishWeekContext);
  const check = useTrainingCheck();
  const [attempt, setAttempt] = useState(0);
  const [review, setReview] = useState<RoutineReview>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const saving = useRef(false);
  useEffect(() => {
    let active = true;
    loadRoutine(ownerId).then(data => { if (active) setReview(data); },
      () => { if (active) setError("Couldn’t load your routine. Check your profile and connection."); });
    return () => { active = false; };
  }, [ownerId, attempt]);

  async function save(runs: UsualRun[]) {
    if (!review || saving.current) return;
    saving.current = true;
    setBusy(true);
    try {
      await publish(() => saveRoutine(ownerId, review, {
        start: review.start, runs, confirmed: true, comfortable: !!review.previous, digest: review.digest,
      }), plan => ({ planId: developmentWeekPlanIds.usual, phase: "base_building", outings: routineOutings(plan) }));
      check?.reportUnconfirmedSave?.(false);
    } catch {
      check?.reportUnconfirmedSave?.(true);
      setError("Couldn’t confirm this week. Reload your routine before trying again.");
      saving.current = false;
      setBusy(false);
    }
  }
  if (error) return <div role="alert">{error}
    <button type="button" onClick={() => { setReview(undefined); setError(""); setAttempt(n => n + 1); }}>Reload routine</button>
  </div>;
  return review ? <Editor key={review.digest} review={review} save={save} busy={busy} />
    : <CheckProgress>Loading your routine…</CheckProgress>;
}
