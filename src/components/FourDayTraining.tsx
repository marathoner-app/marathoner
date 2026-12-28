import { CheckProgress } from "./CheckControls";
import { useContext, useEffect, useRef, useState } from "react";
import { isDateOnly, type DateOnly } from "../domain/training/dates";
import { developmentWeekPlanIds as ids } from "../domain/training/developmentWeekIds";
import type { SavedFourDayPlan } from "../domain/training/fourDayAccountPlan";
import { recoveryCalendar, type FourDayHold } from "../domain/training/fourDayRecovery";
import FourDayRecoveryReview from "./FourDayRecoveryReview";
import FourDayDateReview from "./FourDayDateReview";
import { datedOuting, type FourDayDateChange } from "../domain/training/fourDayDateChange";
import { recentLoad, trackWeeks, weekIssue, type RecentWeek } from "../domain/training/fourDayHistory";
import { fourDayNames, trainingMiles, type FourRuns } from "../domain/training/fourDayCalendar";
import type { FourDayOption } from "../domain/training/fourDayFit";
import {
  baseIssue, baseOutings, baseStart, fourDayOutings, patternIssue, personalComparison,
  type BaseChoice, type FourDayFacts, type HistoryAnswer, type PersonalDecision,
} from "../domain/training/fourDayPersonal";
import type { FourDayPriority } from "../domain/training/fourDayWeekChange";
import { addDays } from "../domain/training/rehearsalWeekCalendar";
import type { Weekday } from "../domain/training/types";
import { loadFourDayTraining, saveFourDayTraining, type FourDayReview } from "../services/fourDayTrainingClient";
import { PublishWeekContext } from "../training/usePublishedWeek";
import type { FourToFiveStart } from "../domain/training/fiveDayPersonalCalendar";
import { publishedFiveDayRace, saveFiveDayRace } from "../services/fiveDayMarathonClient";
import { candidatePairs, compareFourToThree, type FourToThreeStart } from "../domain/training/fourToThree";
import { acceptFinishPlan } from "../services/fourToThreeClient";
import { marathonTargets } from "../services/threeDayCalendarClient";
import FourToThreePreview from "./FourToThreePreview";
import { currentComparison, fourDayMilestone, type GoalComparison, type GoalTarget } from "../domain/training/futurePlanGoal";
import PlanGoal from "./FuturePlanGoal";
import { usePlanGoal } from "./futureGoalContext";
import { fiveDayChoice } from "./fiveDayChoice";
import FourToFivePreview from "./FourToFivePreview";
import FourDayIntake, { type FourDayIntakeValues } from "./FourDayIntake";
import FourDayCalendarReview from "./FourDayCalendarReview";
import { FourDayOptions } from "./InternalFourDayPlanRehearsal";
import InternalFourDayWeekChange from "./InternalFourDayWeekChange";
import "./FirstBaseWeekRehearsal.css";
import "./InternalFourDayPlanRehearsal.css";

type Decision = PersonalDecision | FourToFiveStart | FourToThreeStart;
type Save = (decision: Decision) => void;
const name = (day: string) => day[0].toUpperCase() + day.slice(1);

export function BaseWeek({ facts, save }: { facts: FourDayFacts; save: Save }) {
  const [miles, setMiles] = useState<Partial<Record<Weekday, number>>>({});
  const [donor, setDonor] = useState<Weekday | null>(null);
  const long = facts.longDay;
  if (!long || !facts.available.includes(long) || facts.available.length < 4) {
    return <p>Choose four available days, including your preferred long day, in Edit runner profile.</p>;
  }
  const days = facts.available.filter(day => miles[day]);
  const base: BaseChoice = { kind: "base", start: baseStart(facts.today, days), days, miles: days.map(d => miles[d]!), donor };
  const issue = baseIssue(facts, base);
  const total = base.miles.reduce((sum, m) => sum + m, 0);
  return <>
    <h3>Keep your four days</h3>
    <p>Enter four familiar outings from a comfortable week. If you alternate long weeks, use your shorter week.</p>
    <div className="four-day-fields">
      {facts.available.map(day => <label key={day}>{name(day)} miles{day === long && " · Long run"}
        <input type="number" min="0" step="any" onChange={e => {
          setMiles({ ...miles, [day]: Number(e.target.value) });
          setDonor(null);
        }} /></label>)}
    </div>
    {days.length === 4 && days.includes(long) && <label>Move a mile to {name(long)} from
      <select value={donor ?? ""} onChange={e => setDonor(days.find(d => d === e.target.value) ?? null)}>
        <option value="">Keep my usual distances</option>
        {days.filter(day => day !== long && miles[day]! > 1).map(day => <option key={day} value={day}>{name(day)}</option>)}
      </select></label>}
    {issue ? <p>{issue}</p> : <>
      <p>Week of {base.start} · {Number(total.toFixed(2))} miles before and after</p>
      <ul>{baseOutings(base, long).map(run => <li key={run.day}>{name(run.day)} · {run.date} · {miles[run.day]} → {run.miles} mi</li>)}</ul>
      <button type="button" onClick={() => save(base)}>Accept this base week</button>
    </>}
  </>;
}

function comparisonStep(facts: FourDayFacts, review: GoalComparison, target: GoalTarget) {
  const { fit, history, raceDate, unavailable, sourceRevision } = review;
  if (target === "four") return fourDayMilestone(personalComparison(facts, fit, raceDate, history, unavailable, review.weeks));
  const five = fiveDayChoice(facts, history, review, unavailable, sourceRevision);
  return five.reasons[0] ?? "Review recovery between the five days and confirm race day before choosing.";
}

function Compare({ facts, history, weeks, save, revision, initial }: { weeks: RecentWeek[]; initial?: GoalComparison; revision: number; facts: FourDayFacts; history: HistoryAnswer[]; save: Save }) {
  const [inputs, setInputs] = useState<FourDayIntakeValues | undefined>(initial);
  const [finish, setFinish] = useState(false);
  const [option, setOption] = useState<FourDayOption>();
  const [priority, setPriority] = useState<FourDayPriority | "">("");
  const [unavailable, setUnavailable] = useState<DateOnly[]>(initial?.unavailable ?? []);
  const [exception, setException] = useState("");
  const [confirmed, confirm] = useState<FourRuns[]>([]);
  const comparison = inputs && isDateOnly(inputs.raceDate) ? {
    digest: facts.digest, sourceRevision: revision, history, weeks, unavailable, raceDate: inputs.raceDate,
    fit: inputs.fit, wednesdayLimit: inputs.wednesdayLimit ?? null,
  } : null;
  const result = inputs && personalComparison(facts, inputs.fit, inputs.raceDate, history, unavailable, weeks, confirmed);
  return <>
    <div hidden={Boolean(inputs)}>
      <h3>How does your week fit?</h3>
      <p>Your profile shows {facts.weekly} miles a week. Your longest recent run was {facts.longest} miles. Use a distance you can repeat below.</p>
      <details><summary>Mark dates unavailable {unavailable.length > 0 && "(" + unavailable.length + ")"}</summary>
        <label>Unavailable date<input type="date" min={facts.today} value={exception} onChange={e => setException(e.target.value)} /></label>
        <button type="button" disabled={!isDateOnly(exception) || exception < facts.today || unavailable.length >= 140} onClick={() => {
          if (isDateOnly(exception)) setUnavailable([...new Set([...unavailable, exception])]);
          setException("");
        }}>Add date</button>
        {unavailable.map(date => <button key={date} type="button"
          onClick={() => setUnavailable(unavailable.filter(d => d !== date))}>Remove {date}</button>)}
        {unavailable.length >= 140 && <p>Remove a date before adding another.</p>}
        {exception && <p>Add or clear the date before comparing.</p>}
      </details>
      <fieldset disabled={Boolean(exception)} className="four-day-workspace">
        <FourDayIntake initial={initial} accountToday={facts.today} personal={facts} onCompare={values => { confirm([]); setInputs(values); }} onEdit={() => setInputs(undefined)} />
      </fieldset>
    </div>
    {inputs && result && <section hidden={Boolean(option)} aria-label="Marathon plan comparison">
      {!finish && <button type="button" onClick={() => setInputs(undefined)}>Edit distances and dates</button>}
      <div className={finish ? undefined : "marathon-openings"}>
        {isDateOnly(inputs.raceDate) && new Date(inputs.raceDate + "T00:00:00Z").getUTCDay() === 0 &&
          <FourToThreePreview facts={facts} history={history} inputs={inputs}
            sourceRevision={revision} unavailable={unavailable} expanded={finish} expand={setFinish} onAccept={save} />}
        <div hidden={finish}>
          {result.pending.length > 0 && <section aria-label="Check the opening distances">
            <h4>Could you repeat this week?</h4>
            <p>Your highest usual week here was {recentLoad(weeks, history).high} miles. Confirm a full week below to include it in the comparison. Your plan stays the same.</p>
            {result.pending.map(({ calendar }) => {
              const first = calendar.weeks[0];
              return <div key={calendar.opening + calendar.split}>
                <p>{first.miles.map((m, i) => fourDayNames[i] + " " + m + " mi").join(" · ")}</p>
                <button type="button" onClick={() => confirm([...confirmed, first.miles])}>
                  I can repeat {trainingMiles(first)} miles ({first.miles.join("/")})
                </button>
              </div>;
            })}
          </section>}
          <FourDayOptions personal comparison={{ result, inputs }} reviewOption={choice => {
            setPriority(choice.priority ?? ""); setOption(choice);
          }} />
          {!result.pending.length && !result.recommended.length && <p>For four days, keep your base week or review the dates and limits. Your calendar is unchanged.</p>}
        </div>
      </div>
      {!finish && comparison && <PlanGoal comparison={comparison} next={target => comparisonStep(facts, comparison, target)} />}
      {!finish && facts.available.includes("wednesday") && !result.inputIssues.length &&
        <FourToFivePreview facts={facts} history={history} inputs={{ ...inputs, weeks }}
          unavailable={unavailable} sourceRevision={revision} onAccept={save} />}
    </section>}
    {inputs && option && <section aria-label="Calendar preview">
      <button type="button" onClick={() => setOption(undefined)}>Back to openings</button>
      <h3>20 weeks · Race on {inputs.raceDate}</h3>
      <FourDayCalendarReview calendar={option.calendar} pace={inputs.fit.elapsedSecondsPerMile} />
      <label>Priority when a week gets busy
        <select value={priority} onChange={e => setPriority(e.target.value as FourDayPriority | "")}>
          <option value="">Choose your priority</option>
          <option value="weeklyMiles">Try to keep the weekly mileage</option>
          <option value="longRun">Protect Sunday and favor a swap</option>
        </select></label>
      <p>Both choices keep your Sunday distance. You review each change before it goes on your calendar.</p>
      <button type="button" disabled={!priority} onClick={() => {
        if (priority) save({ kind: "race", unavailable, history, weeks,
          ...(confirmed.some(row => row.every((m, i) => m === option.calendar.weeks[0].miles[i]))
            ? { confirmedOpening: option.calendar.weeks[0].miles } : {}),
          choice: { kind: "accept", raceDate: inputs.raceDate,
          fit: inputs.fit, opening: option.calendar.opening, split: option.calendar.split, priority } });
      }}>Accept the 20-week plan</button>
    </section>}
  </>;
}

function savedThreeDayOpening(facts: FourDayFacts, previous: GoalComparison) {
  const { raceDate, fit, unavailable, history } = previous;
  const first = addDays(raceDate, -138);
  if (new Date(raceDate + "T00:00:00Z").getUTCDay() !== 0 || first < facts.today ||
    first < fit.earliestStartDate || unavailable.includes(raceDate) || !candidatePairs(facts, history).length) return null;
  return <p>Three-day opening · Tuesday 30 min · Thursday 30 min · Sunday 60 min. Check your lighter week and calendar before choosing.</p>;
}

function Start({ facts, save, revision }: { revision: number; facts: FourDayFacts; save: Save }) {
  const goal = usePlanGoal();
  const previous = currentComparison(goal?.saved ?? null, facts, revision);
  const [initial, setInitial] = useState<GoalComparison>();
  const [step, setStep] = useState<"history" | "base" | "compare">("history");
  const [edits, setHistory] = useState<HistoryAnswer[]>();
  const history = edits ?? previous?.history ?? [];
  const [distances, setDistances] = useState<RecentWeek[]>();
  const weeks = distances ?? previous?.weeks ?? trackWeeks(facts);
  const problem = weekIssue(facts, history, weeks);
  const issue = patternIssue(facts);
  if (step !== "history") return <>
    <button type="button" onClick={() => { setStep("history"); setInitial(undefined); }}>Back to my routine</button>
    {step === "base" ? <BaseWeek facts={facts} save={save} /> : <Compare weeks={weeks} initial={initial} revision={revision} facts={facts} history={history} save={save} />}
  </>;
  return <>
    <h3>Your four-day routine</h3>
    <p>Keep a base week without a race date, or compare 20 weeks of training for a marathon.</p>
    <PlanGoal comparison={previous ?? undefined} next={previous ? target => comparisonStep(facts, previous, target) : undefined}>
      {previous ? <>
        {savedThreeDayOpening(facts, previous)}
        <button type="button" onClick={() => {
          setInitial(previous);
          setDistances(previous.weeks);
          setHistory(previous.history);
          setStep("compare");
        }}>Review saved comparison</button>
      </> : goal?.saved?.comparison && <p>Your training or dates changed. Review your routine again.</p>}
    </PlanGoal>
    {issue ? <p>{issue}</p> : previous && !edits ?
      <button type="button" onClick={() => setHistory(previous.history)}>Update my recent Sundays</button> : <>
      <p>How did your last four Sundays go? Include runs before signup. A planned recovery run counts. Leave unknown miles blank.</p>
      {facts.history.map((week, i) => <div key={week.date}><label>Sunday {week.date}
        {week.longMiles !== null && " · " + week.longMiles + " mi in Track"}
        {week.completedLong && " · Completed as planned"}
        <select value={history[i] ?? ""} onChange={e => {
          const answers = [...history];
          answers[i] = e.target.value as HistoryAnswer;
          setHistory(answers);
        }}>
          <option value="">Choose an answer</option>
          <option value="usual">Comfortable long run</option>
          <option value="recovery">Planned shorter long run felt good</option>
          <option value="travel">Missed for travel after a regular routine</option>
          <option value="building">No weekly long run yet or still recovering</option>
        </select></label>
        <details>
          <summary>Week {weeks[i].miles ?? "?"} mi · Sunday {weeks[i].longMiles ?? "?"} mi</summary>
          {(["miles", "longMiles"] as const).map(field => <label key={field}>
            {field === "miles" ? "Weekly total" : "Sunday distance"} · {week.date} (mi)
            <input type="number" inputMode="decimal" min="0" step="any" value={weeks[i][field] ?? ""}
              onChange={event => {
                const n = event.target.valueAsNumber;
                setHistory(history);
                setDistances(weeks.map((w, j) => i === j ? { ...w, [field]: Number.isFinite(n) ? n : null } : w));
              }} />
          </label>)}
        </details>
      </div>)}
      {!problem
        ? <button type="button" onClick={() => {
          if (previous) setInitial({ ...previous, history, weeks });
          setStep("compare");
        }}>Compare a marathon date</button>
        : history.filter(Boolean).length === 4 && <p>{problem}</p>}
    </>}
    <button type="button" onClick={() => setStep("base")}>Preview a base week</button>
  </>;
}

function Scheduling({ plan, facts, save, changes = [], unavailable = [], holds = [] }: {
  plan: SavedFourDayPlan; facts: FourDayFacts; save: Save; changes?: FourDayDateChange[]; unavailable?: DateOnly[]; holds?: FourDayHold[];
}) {
  const [away, setAway] = useState(false);
  const issue = patternIssue(facts);
  const calendar = recoveryCalendar(plan, holds, changes);
  const future = calendar.weeks.filter(w => !w.race && w.dates[0] > facts.today &&
    !holds.some(hold => hold.weekNumber === w.number) && !changes.some(edit => w.dates.includes(edit.date)));
  const [number, setNumber] = useState(future[0]?.number);
  const week = future.find(w => w.number === number);
  if (plan.priority !== "weeklyMiles" && plan.priority !== "longRun") {
    return <p>No scheduling preference is saved. Your week stays as planned.</p>;
  }
  if (issue) return <p>Your available days or preferred long day have changed. Review your profile before adjusting the accepted calendar.</p>;
  const scheduling = <>
    <h3>{plan.priority === "weeklyMiles" ? "Keep weekly mileage where possible" : "Protect Sunday and favor a swap"}</h3>
    <details><summary>Recent training in Track</summary>
      {facts.history.map(w => <p key={w.date}>Week ending {w.date} · {w.miles} mi{w.completedLong && " · Long run complete"}</p>)}
    </details>
    <label>What changed?
      <select value={away ? "away" : "time"} onChange={e => setAway(e.target.value === "away")}>
        <option value="time">I have less time for a run</option>
        <option value="away">I can’t run on a specific date</option>
      </select>
    </label>
    {away ? <FourDayDateReview calendar={calendar} today={facts.today} changes={changes} unavailable={unavailable}
      secondsPerMile={plan.elapsedSecondsPerMile} save={save} cancel={() => setAway(false)} /> : <>
      {week ? <>
        <label>Week to check
          <select value={number} onChange={e => setNumber(Number(e.target.value))}>
            {future.map(w => <option key={w.number} value={w.number}>Week {w.number} · {w.dates[0]} · {trainingMiles(w)} mi</option>)}
          </select></label>
        <InternalFourDayWeekChange key={week.number} week={week} priority={plan.priority} accountMode keepOriginalLimits
          secondsPerMile={plan.elapsedSecondsPerMile} minuteLimits={plan.dayLimitsMinutes} currentDate={() => facts.today}
          onApply={save} />
      </> : <p>No full weeks left for mileage changes. Race week stays as planned.</p>}
      <PlanGoal />
    </>}
  </>;
  if (!facts.recovery) return scheduling;
  return <>
    <FourDayRecoveryReview review={facts.recovery} calendar={calendar} changes={changes} save={save} />
    <details><summary>Review a schedule conflict</summary>{scheduling}</details>
  </>;
}

export default function FourDayTraining({ ownerId }: { ownerId: string }) {
  const publish = useContext(PublishWeekContext);
  const [attempt, setAttempt] = useState(0);
  const [review, setReview] = useState<FourDayReview>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const saving = useRef(false);
  useEffect(() => {
    let active = true;
    loadFourDayTraining(ownerId).then(data => { if (active) setReview(data); },
      () => { if (active) setError("Couldn’t load your four-day routine."); });
    return () => { active = false; };
  }, [ownerId, attempt]);

  async function save(decision: Decision) {
    if (!review || saving.current) return;
    saving.current = true;
    setBusy(true);
    try {
      if (decision.kind === "finish") {
        const { plan } = compareFourToThree(review.facts, decision);
        if (!plan) throw new Error("Review the three-day plan again.");
        await publish(() => acceptFinishPlan(ownerId, decision, plan), marathonTargets);
        return;
      }
      if (decision.kind === "split") {
        await publish(() => saveFiveDayRace(ownerId, 0, decision, crypto.randomUUID()), publishedFiveDayRace);
        return;
      }
      await publish(() => saveFourDayTraining(ownerId, review, decision), plan => {
        const outings = plan.race ? fourDayOutings(plan.race, plan.holds, plan.dateChanges) : baseOutings(plan.base!, review.facts.longDay!);
        return { planId: plan.race ? ids.fourMarathon : ids.fourBase, phase: plan.race ? "marathon_training" : "base_building",
          outings: outings.map(run => ({ ...datedOuting(run.date, plan.dateChanges ?? []), kind: run.kind, meters: run.targetDistance })) };
      });
    } catch {
      setError("Your routine or calendar may have changed. Reload before reviewing the latest week.");
      saving.current = false;
      setBusy(false);
    }
  }
  return <section className="first-base-week four-day-rehearsal four-day-personal" aria-label="Four-day training">
    {error ? <div role="alert">{error}<button type="button" onClick={() => {
      setReview(undefined); setError(""); setAttempt(n => n + 1);
    }}>Reload review</button></div> : !review ? <CheckProgress>Loading your routine…</CheckProgress> :
      <fieldset disabled={busy} className="four-day-workspace">
        {review.facts.hold ? <p role="status">{review.facts.hold}</p> : review.plan?.race
          ? <Scheduling plan={review.plan.race} holds={review.plan.holds} changes={review.plan.dateChanges} unavailable={review.plan.unavailable}
            facts={review.facts} save={decision => void save(decision)} />
          : <Start revision={review.plan?.revision ?? 0} facts={review.facts} save={decision => void save(decision)} />}
        {busy && <CheckProgress>Updating your calendar…</CheckProgress>}
      </fieldset>}
  </section>;
}
