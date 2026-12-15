import MarathonOpening from "./MarathonOpening";
import { useState } from "react";
import { createDateOnly, type DateOnly } from "../domain/training/dates";
import { isFirstBaseRunningMode } from "../domain/training/firstBaseWeek";
import type { FourDayFacts, HistoryAnswer } from "../domain/training/fourDayPersonal";
import { candidatePairs, compareFourToThree, type FourToThreeStart } from "../domain/training/fourToThree";
import { addDays } from "../domain/training/rehearsalWeekCalendar";
import { isFamiliarLongMinutes } from "../domain/training/threeDayCalendar";
import type { FourDayIntakeValues } from "./FourDayIntake";
import { displayCalendarDate } from "./threeDayCalendarLabels";
import ThreeDayCalendarSchedule from "./ThreeDayCalendarSchedule";

export default function FourToThreePreview({ facts, history, inputs, unavailable, sourceRevision, expanded, expand, onAccept }: {
  facts: FourDayFacts; history: HistoryAnswer[]; inputs: FourDayIntakeValues; unavailable: DateOnly[];
  sourceRevision: number; expanded: boolean; expand: (value: boolean) => void; onAccept: (choice: FourToThreeStart) => void;
}) {
  const pairs = candidatePairs(facts, history);
  const [longer, setLonger] = useState("");
  const [lighter, setLighter] = useState("");
  const [growingDay, setGrowingDay] = useState<"tuesday" | "thursday">("thursday");
  const [walk, setWalk] = useState(false);
  const [runSeconds, setRunSeconds] = useState("");
  const [walkSeconds, setWalkSeconds] = useState("");
  const [cutoff, setCutoff] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const { fit, raceDate } = inputs;
  const first = addDays(createDateOnly(raceDate), -138);
  const pair = pairs.find(p => p.longer.date === longer);
  const mode: FourToThreeStart["mode"] = walk
    ? { kind: "run_walk", runSeconds: Number(runSeconds), walkSeconds: Number(walkSeconds) }
    : { kind: "continuous" };
  const choice: FourToThreeStart | null = pair && isFamiliarLongMinutes(Number(lighter)) ? {
    kind: "finish", sourceRevision, digest: facts.digest, fit, history, unavailable, raceDate: createDateOnly(raceDate),
    longerDate: pair.longer.date, familiarLongMinutes: Number(lighter), growingDay,
    cutoffMinutes: cutoff === "" ? null : Number(cutoff),
    mode, confirmed,
  } : null;
  const result = choice && compareFourToThree(facts, choice);
  const earlier = first < fit.earliestStartDate || first < facts.today;
  if (!expanded) return <MarathonOpening title="Three days · Finish focused"
    note={"Drop Saturday’s " + fit.usualMiles[2] + " miles. Alternate longer and lighter Sundays."}
    runs={[0, 1, 3].map(i => ({ date: addDays(first, i === 3 ? 5 : i * 2), usual: fit.usualMiles[i],
      target: i === 3 ? "60 min" : "30 min" }))}
    weekday="55 min" sunday="210 min">
    {earlier ? <p>Week 1 needs {first}. Keep your base or compare a later race.</p>
      : !pairs.length ? <p>We need a comfortable longer Sunday followed by a familiar lighter Sunday. Review your recent weeks.</p>
      : <button type="button" onClick={() => expand(true)}>Review three days</button>}
  </MarathonOpening>;
  return <section aria-label="Review three days">
    <button type="button" onClick={() => expand(false)}>Back to openings</button>
    <h3>Three easy runs a week</h3>
    <p>20 weeks · Race on {displayCalendarDate(raceDate)}</p>
    <p>Start with 30 easy minutes each on Tuesday and Thursday, then 60 on Sunday. You can keep your walk breaks.</p>
    <fieldset onChange={() => setConfirmed(false)}>
      <legend>Two familiar weeks</legend>
      <label>Longer Sunday followed by a lighter Sunday
        <select value={longer} onChange={e => { setLonger(e.target.value); setLighter(""); }}>
          <option value="">Choose the weeks you ran</option>
          {pairs.map(p => <option key={p.longer.date} value={p.longer.date}>{p.longer.date} and {p.lighter.date}</option>)}
        </select>
      </label>
      <label>Minutes on the lighter Sunday
        <input type="number" min="0" step="any" value={lighter} onChange={e => setLighter(e.target.value)} />
      </label>
      {lighter && !isFamiliarLongMinutes(Number(lighter)) && <p>Use your actual lighter outing from 1 to under 60 minutes.</p>}
      <label>Day that can grow to 55 minutes
        <select value={growingDay} onChange={e => setGrowingDay(e.target.value === "tuesday" ? "tuesday" : "thursday")}>
          <option value="tuesday">Tuesday</option><option value="thursday">Thursday</option>
        </select>
      </label>
      <label>How you ran those weeks
        <select value={walk ? "walk" : "continuous"} onChange={e => setWalk(e.target.value === "walk")}>
          <option value="continuous">Continuous running</option><option value="walk">Run/walk</option>
        </select>
      </label>
      {walk && <div className="four-day-fields">
        <label>Run seconds<input type="number" min="1" value={runSeconds} onChange={e => setRunSeconds(e.target.value)} /></label>
        <label>Walk seconds<input type="number" min="1" value={walkSeconds} onChange={e => setWalkSeconds(e.target.value)} /></label>
      </div>}
      {walk && !isFirstBaseRunningMode(mode) && <p>Enter both intervals in whole seconds.</p>}
      <label>Course cutoff (minutes, optional)
        <input type="number" min="1" max="1440" value={cutoff} onChange={e => setCutoff(e.target.value)} />
      </label>
    </fieldset>
    {pair && choice && result && <>
      {result.reasons.map(reason => <p key={reason}>{reason}</p>)}
      {result.reasons.length === 0 && isFirstBaseRunningMode(choice.mode) && <>
        <ThreeDayCalendarSchedule calendar={result.calendar} mode={choice.mode} undated={false} compact />
        <label><input type="checkbox" checked={confirmed} onChange={e => setConfirmed(e.target.checked)} />
          I comfortably ran at least 30 minutes on Tuesday and Thursday both weeks, at least 60 minutes on {pair.longer.date}
          {" "}and {lighter} minutes on {pair.lighter.date} at this rhythm. I feel recovered and can repeat it. Race day works for me.</label>
        <button type="button" className="first-base-primary" disabled={!result.plan} onClick={() => onAccept(choice)}>Accept the three-day plan</button>
      </>}
    </>}
  </section>;
}
