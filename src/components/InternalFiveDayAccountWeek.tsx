import { CheckProgress } from "./CheckControls";
import { foundingBeta, pairedTestFlight } from "../training/runnerBuild";
import { OptionalRunChoices, OptionalSummary } from "./FiveDayOptionalRuns";
import MinutesAndMiles from "./MinutesAndMiles";
import { optionalConflicts, type OptionalDays } from "../domain/training/fiveDayOptional";
import { useTrainingCheck } from "./trainingCheckContext";
import { lazy, useEffect, useRef, useState, type ReactNode } from "react";
import {
  evaluateFiveDayAccountWednesday, firstFiveDayWeekStart, fitsFiveDayTrainingStart, fiveDayTrainingStartPreview, restoreFiveDayAccountWeek,
  type FiveDayTrainingStart, type FiveDayAccountFeedback, type FiveDayAccountMutation, type SavedFiveDayAccountWeek,
} from "../domain/training/fiveDayAccountWeek";
import { dateOnlyInTimeZone } from "../domain/training/dates";
import { developmentWeekPlanIds } from "../domain/training/developmentWeekIds";
import type { TrainingPlanId } from "../domain/training/identifiers";
import type { UserProfile } from "../domain/training/types";
import { scheduleWeekdays, weekdays } from "../domain/training/rehearsalWeekCalendar";
import type { FiveDayCheckPreview } from "../domain/training/fiveDayTrainingCheck";
import type { FiveDayAccountWeekClient } from "../services/fiveDayAccountWeekClient";
import type { FiveDayWeekEvidenceClient } from "../services/fiveDayWeekEvidenceClient";
import type { FiveDayNextWeekAnswers } from "../domain/training/fiveDayNextWeek";
import type { FiveDayNextWeekClient, SavedFiveDayNextWeek } from "../services/fiveDayNextWeekClient";
import InternalFiveDayNextWeek, { ActiveFiveDayNextWeek } from "./InternalFiveDayNextWeek";
import InternalFiveDayWeekCheck from "./InternalFiveDayWeekCheck";
import "./InternalPlanProposalRehearsal.css";
import "./FirstBaseWeekRehearsal.css";
import "./InternalFiveDayAccountWeek.css";

const customerBuild = foundingBeta || pairedTestFlight;
const FiveDayMarathonReview = foundingBeta || import.meta.env.MODE === "internal-plan-rehearsal"
  ? lazy(() => import("./FiveDayMarathonReview")) : null;

interface Props {
  allowOptional?: boolean;
  allowMarathon?: boolean;
  ownerId: string;
  client: FiveDayAccountWeekClient;
  evidenceClient?: FiveDayWeekEvidenceClient;
  nextWeekClient?: FiveDayNextWeekClient;
  surface: "home" | "plan";
  trainingProfile?: UserProfile | null;
  approval?: string;
  activePlanId?: TrainingPlanId | null;
  children?: (panel: ReactNode, reviewAvailable: boolean) => ReactNode;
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

const openingDate = new Intl.DateTimeFormat("en-US", {
  weekday: "long", month: "short", day: "numeric", timeZone: "UTC",
});

export function FiveDayStart({ profile, busy, save, allowMarathon, allowOptional }: {
  allowOptional?: boolean;
  allowMarathon?: boolean;
  profile: UserProfile; busy: boolean; save: (mutation: FiveDayTrainingStart) => void;
}) {
  const direct = useTrainingCheck();
  const [open, setOpen] = useState(Boolean(direct));
  const [weeklyMiles, setWeeklyMiles] = useState<24 | 25 | 30>(24);
  const [usualMinutes, setUsualMinutes] = useState(() => direct?.pace ? String(direct.pace * 4) : "");
  const [optionalDays, setOptionalDays] = useState<OptionalDays>();
  const today = dateOnlyInTimeZone(new Date(), profile.timeZone);
  const [confirmed, setConfirmed] = useState(false);
  const [start, setStart] = useState(() => firstFiveDayWeekStart(dateOnlyInTimeZone(new Date(), profile.timeZone)));
  const minutes = usualMinutes === "" ? null : Number(usualMinutes);
  const choice: FiveDayTrainingStart = { kind: "startTraining", reviewedWeekStart: start, weeklyMiles,
    ...(optionalDays && { optionalDays }), elapsedMinutesPerMile: minutes === null ? null : minutes / 4 };
  const conflicts = optionalConflicts(start, optionalDays, choice.elapsedMinutesPerMile, today, profile.availableTrainingDays);
  if (!open) return <button type="button" onClick={() => {
    setStart(firstFiveDayWeekStart(dateOnlyInTimeZone(new Date(), profile.timeZone)));
    setOpen(true);
  }}>Compare a five-day starting week</button>;
  const week = fiveDayTrainingStartPreview(choice);
  const canRetain = allowMarathon && fitsFiveDayTrainingStart(profile, 30);
  return <fieldset disabled={busy} className="five-day-start">
    <legend>Your five-day starting week</legend>
    <p>Five easy runs with a nine-mile Sunday. Monday and Friday are optional. Any miles you log count toward your total.</p>
    {canRetain && <label>How much of your weekly mileage would you like to keep?
      <select value={weeklyMiles === 30 ? "retain" : "usual"} onChange={e => {
        setWeeklyMiles(e.target.value === "retain" ? 30 : 24); setConfirmed(false);
      }}>
        <option value="usual">Keep the shorter outings · 24 or 25 mi</option>
        <option value="retain">Keep 30 mi across five days</option>
      </select>
    </label>}
    {weeklyMiles === 30 ? <p>Compared with 24 miles, Tuesday and Thursday each gain 2 miles, Wednesday and Saturday each gain 1. Sunday stays at 9.</p> : <>
    <label>Wednesday distance
      <select value={weeklyMiles} onChange={e => { setWeeklyMiles(e.target.value === "25" ? 25 : 24); setConfirmed(false); }}>
        <option value={24}>3 miles · 24-mile week</option>
        {fitsFiveDayTrainingStart(profile, 25) && <option value={25}>4 miles · 25-mile week</option>}
      </select>
    </label>
    </>}
    <MinutesAndMiles unit="miles" elapsedMinutesPerMile={choice.elapsedMinutesPerMile}
      outings={week.days.filter(day => day.kind !== "off").map(({ date, miles }) => ({ date, amount: miles }))} />
    <table aria-label="Your five-day starting schedule">
      <tbody>{week.days.filter(day => day.kind !== "off").map(day => (
        <tr key={day.date}>
          <th scope="row"><time dateTime={day.date}>{openingDate.format(new Date(day.date + "T12:00:00Z"))}</time></th>
          <td>{day.kind === "long" && "Long run · "}{day.miles} mi</td>
        </tr>
      ))}</tbody>
      <tfoot><tr><th scope="row">Weekly total</th><td>{week.totalMiles} mi</td></tr></tfoot>
    </table>
    {allowOptional && <OptionalRunChoices start={start} today={today} selection={optionalDays}
      change={days => { setOptionalDays(days); setConfirmed(false); }} />}
    <OptionalSummary start={start} selection={optionalDays} required={weeklyMiles} />
    <label>Usual elapsed minutes for four easy miles (optional)
      <input type="number" min="0" step="any" value={usualMinutes} onChange={e => { setUsualMinutes(e.target.value); setConfirmed(false); }} />
    </label>
    {conflicts.map(message => <p role="status" key={message}>{message}</p>)}
    <label><input type="checkbox" checked={confirmed} onChange={e => setConfirmed(e.target.checked)} />
      These five days, distances and recovery time fit my usual running.</label>
    {!direct && <button type="button" onClick={() => { setOpen(false); setConfirmed(false); }}>Cancel</button>}
    <button type="button" className="first-base-primary" disabled={!confirmed || !!conflicts.length || (minutes !== null && (!Number.isFinite(minutes) || minutes <= 0))}
      onClick={() => save(choice)}>Accept my {weeklyMiles}-mile week</button>
  </fieldset>;
}

function AccountWeek({ approval, allowMarathon, allowOptional, ownerId, client, evidenceClient, nextWeekClient, surface, children, trainingProfile, activePlanId }: Props) {
  const [state, setState] = useState<Loaded>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const saving = useRef(false);
  const [busy, setBusy] = useState(false);
  const showPersonalStart = trainingProfile && !activePlanId && fitsFiveDayTrainingStart(trainingProfile, 24);
  const fiveDayActive = activePlanId === developmentWeekPlanIds.fiveDay;
  const loadWeek = !foundingBeta || Boolean(showPersonalStart || fiveDayActive);
  useEffect(() => {
    if (!loadWeek) return;
    let current = true;
    void client.load().then(async week => {
      const nextWeek = week?.accepted && nextWeekClient ? await nextWeekClient.load() : null;
      if (current) setState({ status: "ready", week, nextWeek });
    }).catch(() => {
      if (current) setState({ status: "error", message: "Could not load your saved week. Check your connection and try again." });
    });
    return () => { current = false; };
  }, [client, nextWeekClient, attempt, loadWeek, approval]);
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
      let message = "The save could not be confirmed. Reload your week to see what was saved.";
      if (error instanceof Error && "code" in error) {
        if (error.code === "functions/aborted") message = "Your week changed. Reload it before choosing again.";
        if (error.code === "functions/failed-precondition" || error.code === "functions/invalid-argument") message = error.message;
      }
      setState({ status: "error", message });
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }
  const saved = state.status === "ready" ? state.week : null;
  const week = saved ? restoreFiveDayAccountWeek(saved) : null;
  const credit = !customerBuild && saved && saved.version !== "five-day-training-start@1" ? evaluateFiveDayAccountWednesday(saved, initialFeedback).credit : null;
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
  const personal = customerBuild || trainingProfile !== undefined;
  const startingWeek = state.status === "ready" && !saved && showPersonalStart && (
    <FiveDayStart allowOptional={allowOptional} allowMarathon={allowMarathon} profile={trainingProfile} busy={busy} save={mutation => void save(mutation)} />
  );
  if (children && surface === "home" && startingWeek) {
    return children(<section className="first-base-week five-day-account-week" aria-label="Five-day training">
      {startingWeek}
      {busy && <CheckProgress>Saving your week…</CheckProgress>}
    </section>, true);
  }
  const liveWeek = saved?.version === "five-day-training-start@1";
  const raceReview = allowMarathon && FiveDayMarathonReview && liveWeek && fiveDayActive && trainingProfile && surface === "home"
    ? (answers: FiveDayNextWeekAnswers) => <FiveDayMarathonReview answers={answers} ownerId={ownerId} today={dateOnlyInTimeZone(new Date(), trainingProfile.timeZone)} /> : null;
  const current = state.status === "ready" && foundingBeta && liveWeek ? state.nextWeek : null;
  const reviewStart = current?.week.startDate ?? week?.startDate;
  const weeklyCheck = surface === "home" && reviewStart && evidenceClient && <InternalFiveDayWeekCheck
    key={reviewStart} weekStart={reviewStart} client={evidenceClient}
    renderDecision={nextWeekClient && ((evidence, editingOuting) => <InternalFiveDayNextWeek
      previousRevision={current?.revision} allowOptional={allowOptional} raceReview={raceReview}
      client={nextWeekClient} evidence={evidence} editingOuting={editingOuting}
      today={liveWeek && trainingProfile ? dateOnlyInTimeZone(new Date(), trainingProfile.timeZone) : undefined}
      reload={reload} onAccepted={nextWeek => setState({ status: "ready", week: saved, nextWeek })} />)} />;
  const hidePanel = personal && ((activePlanId && !fiveDayActive) || (!saved && !showPersonalStart && !fiveDayActive)
    || (surface === "plan" && (liveWeek || fiveDayActive)));
  const panel = hidePanel ? null : <section className={customerBuild ? "five-day-account-week" : "internal-plan-rehearsal five-day-account-week"} aria-label={(customerBuild || (personal && (!saved || liveWeek))) ? "Five-day training" : "Saved five-day rehearsal"}>
    {(customerBuild || (personal && (!saved || liveWeek))) ? <header><h2>Five-day training</h2></header> : <header><p className="internal-plan-rehearsal-eyebrow">Development account rehearsal · {surface === "home" ? "Home" : "Plan"}</p>
      <h2>Saved five-day rehearsal</h2></header>}
    {state.status === "loading" && <CheckProgress>Loading your saved week…</CheckProgress>}
    {state.status === "error" && <>
      <p role="alert">{state.message}</p>
      <button type="button" onClick={reload}>Reload saved week</button>
    </>}
    {startingWeek}
    {state.status === "ready" && !saved && !personal && <>
      <p>This example starts with five familiar runs totaling 24 miles, including a nine-mile Sunday. The weekly goal is 30 miles. No race is selected.</p>
      <p>Starting the rehearsal saves a practice week and an example log on your development account. Your real plan and logged runs stay unchanged.</p>
      {surface === "home" ? <button type="button" disabled={busy} onClick={() => void save({ kind: "start" })}>Save the 24-mile practice week</button>
        : <p>Start the practice week from Home when you’re ready.</p>}
    </>}
    {state.status === "ready" && state.nextWeek && <>
      {current ? <><details><summary>See the saved schedule</summary>
        <ActiveFiveDayNextWeek saved={current} /></details>{weeklyCheck}</>
        : raceReview ? <>{raceReview(state.nextWeek.answers)}<details><summary>See the preceding base week</summary>
        <ActiveFiveDayNextWeek saved={state.nextWeek} /></details></> : <ActiveFiveDayNextWeek saved={state.nextWeek} />}
      {openingActivity}
    </>}
    {state.status === "ready" && !state.nextWeek && saved && week && (credit || liveWeek) && <>
      <h3>{liveWeek ? "Week" : "Practice week"} of {dateText(week.startDate)}</h3>
      {!liveWeek && <p>This worked example runs through {dateText(week.days[6].date)}.</p>}
      <p>Weekly goal {saved.goalWeeklyMiles} mi · {liveWeek ? "" : "No race selected · "}Sunday long run</p>
      <details open={!liveWeek || surface === "plan"}><summary>See the saved schedule</summary>
        <OptionalSummary start={week.startDate} selection={week.optionalDays} required={week.totalMiles} />
        <WeekTable title={liveWeek ? "Your approved training week" : "Saved practice week"} week={week} />
      </details>
      {openingActivity}
      {saved.accepted ? <>
        <p>{!liveWeek && "The extra mile on Wednesday is saved. "}Review the five outings to decide what comes next.</p>
        {weeklyCheck}
      </>
        : !customerBuild && surface === "home" ? <Review key={saved.revision} week={saved} busy={busy} onSave={save} />
        : <p>You can compare a change to Wednesday from Home.</p>}
    </>}
    {busy && <CheckProgress>Saving your week…</CheckProgress>}
  </section>;
  return children ? children(panel, state.status !== "ready" || !state.nextWeek || Boolean(raceReview)) : panel;
}

export default function InternalFiveDayAccountWeek({ ownerId, ...props }: Props) {
  return <AccountWeek key={ownerId} ownerId={ownerId} {...props} />;
}
