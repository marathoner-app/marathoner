import { useState } from "react";

type Comparison = {
  outings: readonly { date: string; amount: number }[];
  unit: "minutes" | "miles";
  elapsedMinutesPerMile?: number | null;
  familiar?: boolean;
};

const show = new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 });
const day = new Intl.DateTimeFormat("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });

// This is a reading aid. Never convert a target, submit form data or infer elapsed time from moving time.
export default function MinutesAndMiles({ outings, unit, elapsedMinutesPerMile, familiar }: Comparison) {
  const [distance, setDistance] = useState("");
  const [duration, setDuration] = useState("");
  const timed = unit === "minutes";
  const total = outings.reduce((sum, run) => sum + run.amount, 0);
  const positive = (text: string) => /^\d*\.?\d+$/.test(text.trim()) && Number(text) > 0 && Number.isFinite(Number(text));
  const entered = positive(distance) && positive(duration) ? Number(duration) / Number(distance) : null;
  const pace = elapsedMinutesPerMile ?? entered;
  const estimate = (amount: number) => {
    if (!pace || pace <= 0 || !Number.isFinite(pace)) return null;
    const value = timed ? amount / pace : amount * pace;
    if (!Number.isFinite(value) || value <= 0) return null;
    return (value < 0.05 ? "under 0.1" : "about " + show.format(value)) + (timed ? " mi" : " min");
  };
  const comparison = estimate(total);
  return <>
    {(!timed || comparison) && <p>
      {show.format(total)} {unit}{familiar ? " in your usual week" : " scheduled"}{comparison && " · " + comparison + " at your easy pace"}.
      {!timed && !comparison && " Allow time for walk breaks and stops."}
    </p>}
    <details>
      <summary>Minutes and miles</summary>
      <p>A time target ends when your timer does. A distance target ends when you finish the route.
        {timed ? " Keep using minutes if you need a predictable finish time." : " Use the miles to choose a route."}</p>
      {!elapsedMinutesPerMile && <>
        <p>Use a recent easy outing to compare. Include walk breaks and stops. If you only know moving time, leave this blank.</p>
        <div className="first-base-grid">
          <label>Easy outing distance (mi)
            <input type="text" inputMode="decimal" value={distance} onChange={e => setDistance(e.target.value)} />
          </label>
          <label>Total elapsed minutes
            <input type="text" inputMode="decimal" value={duration} onChange={e => setDuration(e.target.value)} />
          </label>
        </div>
      </>}
      {comparison ? <>
        <p>Estimates use {show.format(pace ?? 0)} elapsed minutes per mile. Your targets stay the same.</p>
        <ul>{outings.map(({ date, amount }) => <li key={date}>
          {day.format(new Date(date + "T12:00:00Z"))} · {show.format(amount)} {timed ? "min" : "mi"} · {estimate(amount)}
        </li>)}</ul>
      </> : <p>Use a timer for minutes or a measured route for miles. You can continue without an estimate.</p>}
    </details>
  </>;
}
