import { foundingBeta } from "../training/runnerBuild";
import { CheckProgress } from "./CheckControls";
import { lazy, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import MinutesAndMiles from "./MinutesAndMiles";
import { developmentWeekPlanIds } from "../domain/training/developmentWeekIds";
import { maintenanceFit, maintenanceOutings, type SevenDayChoice, type SevenDayReview } from "../domain/training/sevenDayMaintenance";
import { milesToMeters } from "../domain/training/units";
import { loadMaintenance, saveMaintenance } from "../services/sevenDayMaintenanceClient";
import { PublishWeekContext } from "../training/usePublishedWeek";
import { assessmentKey, TrainingCheckContext, useTrainingCheck } from "./trainingCheckContext";
import "./FirstBaseWeekRehearsal.css";
import "./InternalFiveDayAccountWeek.css";

const dateLabel = new Intl.DateTimeFormat("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
const UsualWeek = foundingBeta ? lazy(() => import("./UsualWeek")) : null;
const dayName = (day: string) => day[0].toUpperCase() + day.slice(1);

export function Review({ ownerId, review, fiveDays, busy, accept, restarting }: {
  restarting?: boolean;
  ownerId: string;
  review: SevenDayReview; fiveDays: ReactNode; busy: boolean; accept: (choice: SevenDayChoice) => void;
}) {
  const check = useTrainingCheck();
  const { plan, start, digest } = review;
  const shortened = plan ? maintenanceOutings(plan.accepted.start).filter(run =>
    review.completed.includes(run.day) && check?.assessments?.get(run.date) === "shortened").length : 0;
  const [custom, setCustom] = useState(false);
  const [compare, setCompare] = useState(false);
  const [choice, setChoice] = useState<SevenDayChoice>({
    start, digest, confirmed: false, recovery: null, missedForTravel: false,
    pace: plan?.accepted.pace ?? null, limits: plan?.accepted.limits ?? {},
  });
  const { missed, days, ready, conflicts } = maintenanceFit(review, choice);
  const outings = maintenanceOutings(start);
  if (custom && UsualWeek && !plan) return <>
    <button type="button" onClick={() => setCustom(false)}>Back to example week</button>
    <UsualWeek ownerId={ownerId} />
  </>;
  if (compare && !plan) return <>
    <div className="first-base-week">
      <button type="button" onClick={() => setCompare(false)}>Back to seven days</button>
    </div>
    <TrainingCheckContext.Provider value={check && { ...check, dayLimits: choice.limits, pace: choice.pace }}>
      {fiveDays}
    </TrainingCheckContext.Provider>
  </>;
  return <section className="first-base-week five-day-account-week" aria-label="Seven-day training">
    <fieldset className="five-day-start" disabled={busy}>
      <legend>{plan ? "Your week in Track" : "Keep your seven days"}</legend>
      {plan ? <>
        <p><strong>{shortened ? `${review.completed.length - shortened} as planned, ${shortened} shortened` : `${review.completed.length}/7 runs completed`} · {review.actualMiles} mi recorded</strong></p>
        {missed.length > 0 && <p>Missing in Track · {missed.map(dayName).join(", ")}. Check your log first. No catch-up miles.</p>}
        {missed.length === 1 && <label><input type="checkbox" checked={choice.missedForTravel}
          onChange={e => setChoice({ ...choice, missedForTravel: e.target.checked })} /> I missed this run for travel.</label>}
      </> : <>
        <p>30 miles · 7 easy runs · 9 miles on Sunday</p>
        {review.longest > 9 && <p>Your longest recent run was {review.longest} miles. Use this week only if nine is your usual Sunday.</p>}
        {!restarting && UsualWeek && <button type="button" onClick={() => setCustom(true)}>Use my usual distances</button>}
        {fiveDays && <button type="button" onClick={() => setCompare(true)}>Compare five days</button>}
      </>}
      <label>{plan ? "How did you recover this week?" : "How do you feel running every day?"}
        <select value={choice.recovery ?? ""} onChange={e => setChoice({ ...choice, confirmed: false,
          recovery: e.target.value === "comfortable" ? "comfortable" : e.target.value === "hard" ? "hard" : null })}>
          <option value="">Choose an answer</option>
          <option value="comfortable">Comfortable and ready to repeat</option>
          <option value="hard">Unusually hard or still recovering</option>
        </select>
      </label>
      {choice.recovery !== "hard" && <>
        {plan && <h3>Repeat 30 miles</h3>}
        <MinutesAndMiles unit="miles" elapsedMinutesPerMile={choice.pace}
          outings={outings.map(({ date, miles }) => ({ date, amount: miles }))} />
        <table aria-label="Seven-day schedule">
          <thead><tr><th scope="col">Date</th><th scope="col">Run</th><th scope="col">Miles</th></tr></thead>
          <tbody>{outings.map(({ day, date, miles }) => <tr key={day}>
            <th scope="row"><time dateTime={date}>{dateLabel.format(new Date(date + "T12:00:00Z"))}</time></th>
            <td>{day === "sunday" ? "Long" : "Easy"}</td><td>{miles}</td>
          </tr>)}</tbody>
          <tfoot><tr><th scope="row" colSpan={2}>Weekly total</th><td>30 mi</td></tr></tfoot>
        </table>
        <details>
          <summary>Check time limits{Object.keys(choice.limits).length ? " (" + Object.keys(choice.limits).length + ")" : ""}</summary>
          <label>Elapsed pace in minutes per mile, including stops
            <input type="number" min="0" step="any" value={choice.pace ?? ""} onChange={e =>
              setChoice({ ...choice, confirmed: false, pace: e.target.value === "" ? null : Number(e.target.value) })} />
          </label>
          <p>Leave days without a limit blank. Enter 0 for an unavailable day.</p>
          <div className="first-base-grid">{days.map(({ day, estimatedMinutes }) => <label key={day}>
            {dayName(day)} limit (min)
            <input type="number" min="0" max="1440" value={choice.limits[day] ?? ""} onChange={e => {
              const limits = { ...choice.limits };
              if (e.target.value === "") delete limits[day];
              else limits[day] = Number(e.target.value);
              setChoice({ ...choice, confirmed: false, limits });
            }} />
            {estimatedMinutes !== null && <small>About {Math.ceil(estimatedMinutes)} min</small>}
          </label>)}</div>
        </details>
      </>}
      {conflicts.length ? <ul role="status">{conflicts.map(message => <li key={message}>{message}</li>)}</ul> : <>
        <label><input type="checkbox" checked={choice.confirmed} onChange={e => setChoice({ ...choice, confirmed: e.target.checked })} />
          {plan ? " These dates and distances still fit my routine." : " I’ve run 30 miles each of the last four weeks. These are my usual days and distances."}</label>
        <button className="first-base-primary" type="button" disabled={!ready} onClick={() => accept(choice)}>
          {plan ? "Accept another seven days" : "Accept my seven-day week"}
        </button>
      </>}
      {busy && <CheckProgress>Saving your week…</CheckProgress>}
    </fieldset>
  </section>;
}

export default function SevenDayTraining({ ownerId, fiveDays }: { ownerId: string; fiveDays: ReactNode }) {
  const publish = useContext(PublishWeekContext);
  const check = useTrainingCheck();
  const assessments = assessmentKey(check);
  const [attempt, setAttempt] = useState(0);
  const [review, setReview] = useState<SevenDayReview>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const saving = useRef(false);
  useEffect(() => {
    let active = true;
    loadMaintenance(ownerId).then(data => { if (active) setReview(data); },
      () => { if (active) setError("Couldn’t load your week."); });
    return () => { active = false; };
  }, [ownerId, attempt, assessments]);

  async function save(choice: SevenDayChoice) {
    if (!review || saving.current) return;
    saving.current = true;
    setBusy(true);
    try {
      await publish(() => saveMaintenance(ownerId, review.plan?.revision ?? 0, choice), plan => ({
        planId: developmentWeekPlanIds.sevenDay, phase: "base_building",
        outings: maintenanceOutings(plan.accepted.start).map(({ date, miles }) => ({ date, kind: "run", meters: milesToMeters(miles) })),
      }));
      check?.reportUnconfirmedSave?.(false);
    } catch {
      check?.reportUnconfirmedSave?.(true);
      setError("Couldn’t confirm the save. Check your calendar before trying again.");
      saving.current = false;
      setBusy(false);
    }
  }
  if (error) return <div className="first-base-week" role="alert">{error}
    <button type="button" onClick={() => {
      setReview(undefined); setError(""); setAttempt(n => n + 1);
    }}>Reload review</button>
  </div>;
  if (!review) return <CheckProgress>Loading your routine…</CheckProgress>;
  return <Review ownerId={ownerId} key={review.digest} review={review} fiveDays={fiveDays} busy={busy} accept={choice => void save(choice)} />;
}
