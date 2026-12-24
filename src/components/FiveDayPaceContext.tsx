import type { DateOnly } from "../domain/training/dates";
import { raceContext, validPacingToday, type PaceContext } from "../domain/training/fiveDayPacing";

export default function FiveDayPaceContext({ value, today, onChange }: {
  value: PaceContext; today: DateOnly; onChange: (context: PaceContext) => void;
}) {
  function observation(key: "first" | "second" | "race", title: string) {
    const update = (change: { date?: string; pace?: string }) =>
      onChange({ ...value, [key]: { ...value[key], ...change }, ...(key !== "race" && { comparable: false }) });
    return <fieldset>
      <legend>{title}</legend>
      <label>Date<input type="date" max={today} value={value[key].date} onChange={e => update({ date: e.target.value })} /></label>
      <label>Pace per mile<input type="text" placeholder="m:ss" maxLength={5} value={value[key].pace}
        onChange={e => update({ pace: e.target.value })} /></label>
    </fieldset>;
  }
  const race = raceContext(value, today);
  return <details>
    <summary>Goal and pace references (optional)</summary>
    <p>Saved with this report. Your goal and race pace never set workout speed.</p>
    <label>Marathon goal (hours and minutes)<input type="text" placeholder="h:mm" maxLength={5}
      value={value.goal} onChange={e => onChange({ ...value, goal: e.target.value })} /></label>
    <p>Use the measured pace of the 20-second stretches only. We compare two different days within eight weeks of the workout.</p>
    {observation("first", "First pickup session")}
    {observation("second", "Second pickup session")}
    {value.first.date && value.second.date && <label>
      <input type="checkbox" checked={value.comparable} onChange={e => onChange({ ...value, comparable: e.target.checked })} />
      Both sessions felt controlled and were comparable.
    </label>}
    {observation("race", "Representative race in the last eight weeks")}
    {race && <p>{race}</p>}
    {!validPacingToday(value, today) && <p role="alert">Use h:mm for your goal and m:ss for pace. Pair each pace with a past or current date. Use separate days for the sessions.</p>}
  </details>;
}
