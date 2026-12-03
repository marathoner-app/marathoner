import { useId, useState } from "react";
import { checkMeasuredOuting, compareMeasuredOutings, cutoffPace, showElapsedPace, type MeasuredOuting } from "../domain/training/threeDayCutoff";

interface Props {
  cutoffMinutes: number;
  measuredOutings: ReadonlyArray<{ date: string; week: number }>;
  asOf: string;
}

export function ThreeDayCutoffEvidence({ cutoffMinutes, measuredOutings, asOf }: Props) {
  const [outings, setOutings] = useState<MeasuredOuting[]>([]);
  const [date, setDate] = useState("");
  const [miles, setMiles] = useState("");
  const [minutes, setMinutes] = useState("");
  const [effort, setEffort] = useState<MeasuredOuting["effort"]>("easy");
  const [error, setError] = useState("");
  const [alternative, setAlternative] = useState("");
  const id = useId();
  const { rows, required, gap, comparableCount } = compareMeasuredOutings(cutoffMinutes, outings, asOf);
  function record() {
    const outing = { date, miles: Number(miles), elapsedMinutes: Number(minutes), effort };
    const problem = checkMeasuredOuting(outing, asOf);
    if (problem) { setError(problem); return; }
    setOutings(current => [...current.filter(row => row.date !== date), outing]);
    setDate(""); setMiles(""); setMinutes(""); setEffort("easy"); setError("");
  }
  return <section aria-labelledby={id}>
    <h4 id={id}>Measured outings and the course cutoff</h4>
    <p>A {cutoffMinutes}-minute marathon requires an average of <strong>{showElapsedPace(required)} per mile</strong>, including walk breaks and stops. Check when your event starts its clock and whether it has earlier checkpoint cutoffs.</p>
    {measuredOutings.length > 0 && <p>Record distance and elapsed time during the longer outings in {measuredOutings.map(row => `week ${row.week} (${row.date})`).join(", ")}. Keep your usual rhythm. These are already on your calendar.</p>}
    <details>
      <summary>Compare an outing you have completed</summary>
      <p>Use a measured route and the time from start to finish, including all pauses. These manual comparisons stay in this view. They do not create a logged run. Entering the same date again replaces its observation.</p>
      <label>Measured outing date<input type="date" max={asOf} value={date} onChange={e => setDate(e.target.value)} /></label>
      <label>Measured miles<input type="number" min="0" step="any" value={miles} onChange={e => setMiles(e.target.value)} /></label>
      <label>Elapsed minutes including stops<input type="number" min="0" step="any" value={minutes} onChange={e => setMinutes(e.target.value)} /></label>
      <label>How comparable was this outing?<select value={effort} onChange={e => setEffort(e.target.value as MeasuredOuting["effort"])}>
        <option value="easy">Easy effort or different conditions</option>
        <option value="representative">Intended race effort with representative terrain and stops</option>
      </select></label>
      <button type="button" onClick={record}>Compare measured outing</button>
      {error && <p role="alert">{error}</p>}
    </details>
    {rows.length > 0 && <ul aria-label="Measured comparisons">{rows.map(row => <li key={row.date}>
      <time dateTime={row.date}>{row.date}</time> · {row.miles} mi in {row.elapsedMinutes} elapsed min · <strong>{showElapsedPace(row.pace)}/mi</strong>
      {" · "}{row.effort === "easy" ? "Easy or different conditions" : "Representative race effort"}{!row.recent && " · older than eight weeks"}
    </li>)}</ul>}
    <p aria-live="polite">{gap !== null
      ? `Your two latest comparable outings both averaged slower than the course requires. Together they were ${gap === 0 ? "less than one second" : gap + " seconds"} per mile slower. You can keep this race and reassess after the next measured outing, or compare a more generous cutoff below.`
      : comparableCount === 0
        ? "There is no recent race-effort comparison yet. Easy runs show the distance you covered at that effort."
        : comparableCount === 1
          ? "One comparable outing shows what you sustained on that day. Compare another before drawing a pattern."
          : "Your latest comparable outings do not show a repeated gap behind this cutoff."}</p>
    <p>These outings cannot establish whether you can sustain the required pace for the whole marathon.</p>
    {gap !== null && <details>
      <summary>Compare a more generous cutoff</summary>
      <label>Alternative cutoff in minutes<input type="number" min={cutoffMinutes + 1} max={1440} step={1} value={alternative} onChange={e => setAlternative(e.target.value)} /></label>
      {Number.isInteger(Number(alternative)) && Number(alternative) > cutoffMinutes && Number(alternative) <= 1440
        ? <p>That event would require {showElapsedPace(cutoffPace(Number(alternative)))}/mi. Your current race date and cutoff are unchanged.</p>
        : <p>Enter the longer time allowed by the other event. Comparing leaves your current race in place.</p>}
    </details>}
  </section>;
}

export default ThreeDayCutoffEvidence;
