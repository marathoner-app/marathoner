import { CheckProgress } from "./CheckControls";
import FiveDayPaceContext from "./FiveDayPaceContext";
import { pickupReference, savedPacing, validPacingToday, type PaceContext } from "../domain/training/fiveDayPacing";
import FiveDayDateReview from "./FiveDayDateReview";
import { fiveDayHold } from "../domain/training/fiveDayAdjustments";
import { assessmentKey, useTrainingCheck } from "./trainingCheckContext";
import { useContext, useEffect, useRef, useState } from "react";
import { isDateOnly, type DateOnly } from "../domain/training/dates";
import {
  compareFiveDayRace, splitRepeatPreview, reviewFirstPickups, pendingPickups, pickupNotes, pickupPreview, reviewNumber, type PickupFeedback,
  type FiveDayRaceAction, type RaceComparison, type RaceReview, type ReviewFacts, type WeekReport,
} from "../domain/training/fiveDayPersonalCalendar";
import type { FiveDayMarathonCalendar } from "../domain/training/fiveDayMarathonCalendar";
import type { FiveDayNextWeekAnswers } from "../domain/training/fiveDayNextWeek";
import { fiveDayReviewMiles } from "../domain/training/fiveDayWeekEvidence";
import { addDays } from "../domain/training/rehearsalWeekCalendar";
import { loadFiveDayRace, publishedFiveDayRace, saveFiveDayRace } from "../services/fiveDayMarathonClient";
import { PublishWeekContext } from "../training/usePublishedWeek";
import MinutesAndMiles from "./MinutesAndMiles";
import "./InternalFiveDayAccountWeek.css";

type Save = (action: FiveDayRaceAction) => void;
const name = (day: string) => day[0].toUpperCase() + day.slice(1);
const format = new Intl.DateTimeFormat("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
const label = (date: DateOnly) => format.format(new Date(date + "T12:00:00Z"));

export function FiveDayCalendarPreview({ calendar, targets, pace }: {
  calendar: FiveDayMarathonCalendar;
  targets: ReviewFacts["targets"];
  pace: number | null;
}) {
  const time = (miles: number) => pace ? " · about " + Math.ceil(miles * pace) + " min" : "";
  return <>
      <MinutesAndMiles unit="miles" elapsedMinutesPerMile={pace}
        outings={calendar.weeks[0].workouts.map(({ date, miles }) => ({ date, amount: miles }))} />
      <table aria-label="Opening week comparison">
        <thead><tr><th>Day</th><th>Current</th><th>Week 1</th></tr></thead>
        <tbody>{calendar.weeks[0].workouts.map(run => <tr key={run.date}>
          <th scope="row">{label(run.date)}</th>
          <td>{targets.find(t => t.day === run.day)?.miles ?? 0} mi</td><td>{run.miles} mi</td>
        </tr>)}</tbody>
        <tfoot><tr><th>Weekly total</th><td>{targets.reduce((sum, t) => sum + t.miles, 0)} mi</td><td>{calendar.weeks[0].trainingMiles} mi</td></tr></tfoot>
      </table>
      <p>Busiest week · Week {calendar.busiestWeek.week} · {calendar.busiestWeek.trainingMiles} mi</p>
      <p>Longest weekday · {label(calendar.longestWeekday.date)} · {calendar.longestWeekday.miles} mi{time(calendar.longestWeekday.miles)}</p>
      <p>Longest run · {label(calendar.peakLongRun.date)} · {calendar.peakLongRun.miles} mi{time(calendar.peakLongRun.miles)}</p>
      <details><summary>See all 20 weeks</summary>
        {calendar.weeks.map(w => <details key={w.week}><summary>Week {w.week} · {w.trainingMiles} mi{w.phase === "race" && " plus the marathon"}</summary>
          {w.workouts.map(run => <p key={run.date}>{label(run.date)} · {run.kind === "race" ? "Marathon" : run.miles + " mi"}</p>)}
        </details>)}
      </details>
  </>;
}

function RacePreview({ facts, today, save, answers }: { facts: ReviewFacts; answers?: FiveDayNextWeekAnswers; today: DateOnly; save: Save }) {
  const [race, setRace] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [exception, setException] = useState("");
  const [form, setForm] = useState<Omit<RaceComparison, "raceDate">>({
    weekly: 0, easy: 0, long: 0, unavailable: [],
    pace: answers?.elapsedMinutesForFourMiles ? answers.elapsedMinutesForFourMiles / 4 : facts.pace,
    limits: answers?.growDay && answers.timeLimitMinutes !== null ? { [answers.growDay]: answers.timeLimitMinutes } : {},
    weeklyLongRun: false, spacing: false, raceAvailable: false,
  });
  function change(patch: Partial<typeof form>) {
    setForm({ ...form, ...patch });
    setConfirmed(false);
  }
  const input = isDateOnly(race) ? { ...form, raceDate: race } : null;
  const result = input ? compareFiveDayRace(facts, input, today) : null;
  const calendar = result?.calendar;
  const opening = calendar?.weeks[0];
  const answered = form.weekly > 0 && form.long > 0 && form.easy > 0;
  const toggles = [
    ["weeklyLongRun", "I do a long run every week."],
    ["spacing", "Tuesday through Thursday and Saturday through Sunday leave me enough recovery time."],
    ["raceAvailable", "I’m available on race day."],
  ] as const;
  return <>
    <h3>Does the marathon plan fit?</h3>
    <p>20 weeks · 5 runs a week · All easy. This draft still needs independent review.</p>
    <label>Marathon date
      <input type="date" value={race} onChange={e => { setRace(e.target.value); setConfirmed(false); }} />
    </label>
    <small>A Sunday race on {addDays(facts.start, 146)} would follow your current week without a gap.</small>
    {input && calendar && opening && <>
      <FiveDayCalendarPreview calendar={calendar} targets={facts.targets} pace={form.pace} />
      <fieldset><legend>What can you comfortably repeat?</legend>
        <small>Use your usual distances, even if you’ve gone farther once.</small>
        {([["weekly", "Weekly miles"], ["easy", "Easy run miles"], ["long", "Sunday long run miles"]] as const).map(([key, text]) =>
          <label key={key}>{text}<input type="number" min="0" step="any" value={form[key] || ""}
            onChange={e => change({ [key]: Number(e.target.value) })} /></label>)}
        {toggles.map(([key, text]) => <label key={key}><input type="checkbox" checked={form[key]}
          onChange={e => change({ [key]: e.target.checked })} /> {text}</label>)}
      </fieldset>
      {answers?.growDay && answers.timeLimitMinutes !== null && <p>We carried over your {name(answers.growDay)} limit. Check it below if it only applies next week.</p>}
      <details><summary>Check time limits and unavailable dates</summary>
        <label>Elapsed minutes per mile, including stops
          <input type="number" min="0" step="any" value={form.pace ?? ""}
            onChange={e => change({ pace: e.target.value ? Number(e.target.value) : null })} /></label>
        {opening.workouts.map(({ day }) => <label key={day}>{name(day)} limit in minutes
          <input type="number" min="0" max="1440" value={form.limits[day] ?? ""} onChange={e => {
            const limits = { ...form.limits };
            if (e.target.value) limits[day] = Number(e.target.value); else delete limits[day];
            change({ limits });
          }} /></label>)}
        <label>Unavailable date<input type="date" value={exception} min={calendar.startDate} max={calendar.raceDate}
          onChange={e => setException(e.target.value)} /></label>
        <button type="button" disabled={!isDateOnly(exception) || exception < calendar.startDate || exception > calendar.raceDate}
          onClick={() => {
            if (isDateOnly(exception)) change({ unavailable: [...new Set([...form.unavailable, exception])] });
            setException("");
          }}>Add date</button>
        {form.unavailable.map(date => <button type="button" key={date}
          onClick={() => change({ unavailable: form.unavailable.filter(d => d !== date) })}>Remove {date}</button>)}
      </details>
    </>}
    {result && (!calendar || answered) && result.reasons.length > 0 && <>
      <p>Your current plan stays in place.</p>
      <ul aria-label="Schedule conflicts">{result.reasons.map(reason => <li key={reason}>{reason}</li>)}</ul>
    </>}
    {input && result && !result.reasons.length && !exception && <>
      <label><input type="checkbox" checked={confirmed} onChange={e => setConfirmed(e.target.checked)} />
        This week felt comfortable and repeatable. I’m ready to switch from base training to this schedule.</label>
      <button type="button" className="first-base-primary" disabled={!confirmed} onClick={() =>
        save({ kind: "accept", comparison: input, comfortable: true, digest: facts.digest })}>Accept the 20-week plan</button>
    </>}
  </>;
}

function PickupOffer({ preview, report, save, context }: {
  context: PaceContext;
  preview: NonNullable<ReturnType<typeof pickupPreview>>; report: WeekReport; save: Save;
}) {
  const { count, source, target } = preview;
  const card = <article className="marathon-opening" aria-label="Pickup preview">
    <h4>{label(target.runs[0].date)} · {source.runs[0].miles} miles</h4>
    <p>{count === 4 ? "Your week felt repeatable. Try short, relaxed pickups."
      : count === 5 ? "All four felt repeatable. Try one more at the same effort."
      : "Four felt like too much. Try two or keep the run easy."}</p>
    <p>{count} × 20 seconds at a controlled effort. Jog easily for at least 90 seconds between. Start and finish easy.</p>
    <p>{pickupReference(context, target.runs[0].date) || "Go by feel. No pace target."}</p>
    <p>Week {target.week} · {source.total} miles instead of {target.total}. Only Tuesday changes effort.</p>
    {target.runs.map((run, i) => run.miles !== source.runs[i].miles &&
      <p key={run.date}>{label(run.date)} · {run.miles} → {source.runs[i].miles} mi</p>)}
    <p>Review again on {label(target.runs[4].date)}. Later weeks stay the same.</p>
    <button type="button" className="first-base-primary" onClick={() => {
      if (count === 4) save({ ...report, intro: { version: 1 } });
      else if (report.pickup) save({ ...report, pickup: { ...report.pickup, approved: count } });
    }}>Save and try {count} pickups at {source.total} miles</button>
  </article>;
  return count === 4 ? <details><summary>Try faster running</summary>{card}</details> : card;
}

function Check({ review, today, save, receipt, answers }: { answers?: FiveDayNextWeekAnswers; review: RaceReview; today: DateOnly; save: Save; receipt?: FiveDayRaceAction }) {
  const { plan, facts } = review;
  const [feel, setFeel] = useState<WeekReport["feel"] | "">("");
  const [repeat, setRepeat] = useState("");
  const pending = plan && pendingPickups(plan, today);
  const [pickup, setPickup] = useState<PickupFeedback>();
  const [edited, setEdited] = useState<PaceContext>();
  const pacing = edited ?? savedPacing(plan?.reports ?? []);
  const valid = feel === "concern" || validPacingToday(pacing, today);
  const week = plan && reviewNumber(plan, today);
  const reviewPickup = plan && week && reviewFirstPickups(plan, week) && feel !== "concern";
  const report: WeekReport | null = valid && week && feel && (repeat || feel === "concern") ? {
    kind: "report", week, feel, repeatable: feel !== "concern" && repeat === "yes", digest: facts.digest,
    ...(reviewPickup && pickup && { pickup }),
    ...(edited && feel !== "concern" && { pacing: edited }),
  } : null;
  const easyRepeat = plan && report && splitRepeatPreview(plan, facts, report, today);
  const preview = plan && report && pickupPreview(plan, facts, report, today);
  const end = addDays(facts.start, 6);
  const early = plan && today < end;
  const moved = facts.targets.some(run => run.day === "friday");
  const dates = plan && <FiveDayDateReview plan={plan} today={today} digest={facts.digest} save={save} />;
  const hold = plan && feel === "hard" && repeat && (facts.difficultDates?.length ?? 0) >= 2
    ? fiveDayHold(plan, reviewNumber(plan, today)) : null;
  const offer = hold && today < hold.target.runs[0].date ? hold : null;
  if (receipt && !pending) return <p role="status">{receipt.kind === "report"
    ? receipt.hold || receipt.intro || receipt.pickup?.approved ? "Updating your calendar…" : receipt.feel === "concern" ? "Report saved. Pause running and follow up on your symptoms."
    : receipt.feel === "hard" || !receipt.repeatable
      ? "Report saved. Keep your runs easy. No extra miles or faster stretches were added."
      : "Report saved. Your schedule is unchanged."
    : receipt.kind === "choice" && !receipt.pickups ? "All five runs stay easy." : "Updating your calendar…"}</p>;
  const heading = <h3>{plan ? "Week " + reviewNumber(plan, today) : "Your base week"} · {label(facts.start)}</h3>;
  if (early) return <>
    {heading}
    <p>Check in after your run on {label(end)}.</p>
    {dates}
  </>;
  return <>
    {heading}
    {plan?.accepted.kind === "split" && facts.targets.length === 5 && !plan.reports.length && <p>Wednesday was your new day. {moved ? "How did the change to Friday feel?" : "How did running Tuesday through Thursday feel?"}</p>}
    <p>{facts.completed}/{facts.targets.length} prescribed runs · {fiveDayReviewMiles.format(facts.actualMiles)} recorded miles · {fiveDayReviewMiles.format(facts.optionalMiles)} optional miles</p>
    {facts.targets.length < 5 && <p>{5 - facts.targets.length} planned skip{facts.targets.length === 4 ? "" : "s"}. No make-up miles.</p>}
    {plan && facts.blocked && !offer && !preview && <p role="status">{facts.blocked}</p>}
    {!plan && facts.blocked ? <p role="status">{facts.blocked}</p> : !plan ? <RacePreview answers={answers} facts={facts} today={today} save={save} /> : pending ? <>
      <h3>Keep Tuesday easy or try short pickups?</h3>
      <p>Both options keep Tuesday at 4 miles, Sunday at 12 and the week at 30. The rest of the plan stays easy.</p>
      <button type="button" onClick={() => save({ kind: "choice", pickups: false, digest: facts.digest })}>Keep every run easy</button>
      {!facts.blocked && facts.digest === plan.reports[0].digest && <>
        <p>{pickupNotes}</p>
        <p>{pickupReference(savedPacing(plan.reports), addDays(facts.start, 8)) || "Go by feel. No pace target."}</p>
        <button type="button" onClick={() => save({ kind: "choice", pickups: true, digest: facts.digest })}>Add pickups to Tuesday</button>
      </>}
    </> : <>
      <label>{facts.targets.length === 5 ? "How did these five days feel?" : "How did this week feel?"}
        <select value={feel} onChange={e => setFeel(e.target.value as WeekReport["feel"] | "")}>
          <option value="">Choose an answer</option><option value="comfortable">Comfortable</option>
          <option value="hard">Unusually hard</option><option value="concern">Pain or concerning symptoms</option>
        </select></label>
      {feel === "concern" ? <p>Pause running and follow up on your symptoms.</p> :
        <label>Could you repeat this week?
          <select value={repeat} onChange={e => setRepeat(e.target.value)}>
            <option value="">Choose an answer</option><option value="yes">Yes</option><option value="no">No</option>
          </select></label>}
      {reviewPickup && <>
        <label>How did Tuesday’s four pickups feel?
          <select value={pickup?.feel ?? ""} onChange={event => {
            const value = event.target.value as PickupFeedback["feel"] | "";
            setPickup(value ? { version: 1, feel: value, repeatable: null } : undefined);
          }}>
            <option value="">Not reported</option>
            <option value="controlled">All four felt controlled</option>
            <option value="hard">Too hard</option>
            <option value="partial">I did some of them</option>
            <option value="easy">I kept it easy</option>
          </select>
        </label>
        {pickup && (pickup.feel === "controlled" || pickup.feel === "hard") &&
          <label>Could you comfortably repeat the pickups?
            <select value={pickup.repeatable === null ? "" : pickup.repeatable ? "yes" : "no"}
              onChange={e => setPickup({ ...pickup, repeatable: e.target.value ? e.target.value === "yes" : null })}>
              <option value="">Not sure</option><option value="yes">Yes</option><option value="no">No</option>
            </select>
          </label>}
      </>}
      {feel !== "concern" && <FiveDayPaceContext value={pacing} today={today} onChange={setEdited} />}
      {!valid && <p role="status">Check your goal and pace references before saving.</p>}
      {easyRepeat && report && <article className="marathon-opening" aria-label="Compare easy weeks">
        <h4>Keep 32 miles or repeat 30?</h4>
        <p>Five days felt manageable. Week 3 adds a mile to each of these runs. Both choices stay easy.</p>
        {easyRepeat.changes.map(c => <p key={c.date}>{label(c.date)} · {c.before} mi scheduled or {c.after} mi to repeat</p>)}
        <p>Check in on {label(easyRepeat.target.runs[4].date)}. Your lighter week stays in place.</p>
        <button type="button" onClick={() => save({ ...report, hold: easyRepeat.decision })}>Save and repeat 30 easy miles</button>
      </article>}
      {preview && report ? <PickupOffer context={pacing} preview={preview} report={report} save={save} /> : offer && report ? <article className="marathon-opening" aria-label="Easier week preview">
        <h4>Try {offer.total} miles next week?</h4>
        <p>These runs felt harder than expected.</p>
        <p>{facts.difficultDates?.map(label).join(" · ")}</p>
        <p>Week {offer.target.week} would go from {offer.target.total} to {offer.total} mi.</p>
        {offer.changes.map(c => <p key={c.date}>{label(c.date)} · {c.before} → {c.after} mi</p>)}
        <p>Check in again on {label(offer.target.runs[4].date)}. Later weeks stay the same.</p>
        <button type="button" className="first-base-primary" onClick={() => save({ ...report, hold: offer.decision })}>Save report and ease next week</button>
      </article> : <p>{reviewPickup ? "Saving your report keeps next week easy. Logged miles alone don’t tell us how the pickups felt."
        : "Saving your report leaves all workouts in place."}</p>}
      <button type="button" disabled={!report} onClick={() => report && save(report)}>
        {easyRepeat ? "Save and keep 32 miles easy" : preview && preview.count !== 4 ? `Save and keep ${preview.target.total} miles easy` : offer ? "Save report and keep my schedule" : "Save weekly report"}
      </button>
    </>}
    {plan && !pending && reviewNumber(plan, today) < 19 && <details><summary>Adjust an upcoming date</summary>{dates}</details>}
  </>;
}

export default function FiveDayMarathonReview({ ownerId, today, answers }: { answers?: FiveDayNextWeekAnswers; ownerId: string; today: DateOnly }) {
  const assessments = assessmentKey(useTrainingCheck());
  const publish = useContext(PublishWeekContext);
  const [attempt, setAttempt] = useState(0);
  const [review, setReview] = useState<RaceReview>();
  const [receipt, setReceipt] = useState<FiveDayRaceAction>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const saving = useRef(false);
  useEffect(() => {
    let active = true;
    loadFiveDayRace(ownerId).then(data => { if (active) setReview(data); },
      () => { if (active) setError("Couldn’t load your current schedule."); });
    return () => { active = false; };
  }, [ownerId, attempt, assessments]);

  async function save(action: FiveDayRaceAction) {
    if (!review || saving.current) return;
    saving.current = true;
    setBusy(true);
    try {
      const id = crypto.randomUUID();
      const submit = () => saveFiveDayRace(ownerId, review.plan?.revision ?? 0, action, id);
      const plan = action.kind === "accept" || action.kind === "date" || (action.kind === "report" && (action.hold || action.intro || action.pickup?.approved)) || (action.kind === "choice" && action.pickups)
        ? await publish(submit, publishedFiveDayRace) : await submit();
      setReview({ ...review, plan });
      setReceipt(action);
    } catch {
      setError("The schedule or your recent activity may have changed. Reopen your review to check the latest saved decision.");
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }
  return <section className="first-base-week five-day-account-week five-day-race" aria-label="Five-day marathon review">
    {error ? <div role="alert">{error}<button type="button" onClick={() => {
      setError(""); setReview(undefined); setReceipt(undefined); setAttempt(a => a + 1);
    }}>Reload review</button></div> : !review ? <CheckProgress>Loading your training week…</CheckProgress> :
      <fieldset disabled={busy}>{busy && <CheckProgress>Saving your check…</CheckProgress>}<Check answers={answers} review={review} today={today} receipt={receipt} save={action => void save(action)} /></fieldset>}
  </section>;
}
