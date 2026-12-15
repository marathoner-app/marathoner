import type { DateOnly } from "../domain/training/dates";
import { optionalOutings, optionalRunMiles, optionalWeekdays, type OptionalDays } from "../domain/training/fiveDayOptional";
import { addDays } from "../domain/training/rehearsalWeekCalendar";
import { useTrainingCheck } from "./trainingCheckContext";

const shortDate = new Intl.DateTimeFormat("en-US", { weekday: "long", month: "short", day: "numeric", timeZone: "UTC" });
const label = (date: DateOnly) => shortDate.format(new Date(date + "T12:00:00Z"));

export function OptionalSummary({ start, selection, required, increase }: {
  start: DateOnly; selection?: OptionalDays; required: number; increase?: number;
}) {
  const extra = optionalOutings(start, selection);
  if (!extra.length) return null;
  const miles = extra.length * optionalRunMiles;
  return <div>
    {extra.map(run => <p key={run.day}>Optional · {label(run.date)} · {run.miles} mi</p>)}
    <p><strong>{required} mi required · {required + miles} mi with extras</strong></p>
    {increase !== undefined && <p>With the increase · {increase} mi required · {increase + miles} mi with extras</p>}
  </div>;
}

export function OptionalRunChoices({ start, today, selection, change }: {
  start: DateOnly; today: DateOnly; selection?: OptionalDays; change: (selection?: OptionalDays) => void;
}) {
  const check = useTrainingCheck();
  if (!check) return null;
  return <details>
    <summary>Optional easy runs{selection && " (" + Object.keys(selection).length + ")"}</summary>
    <p>Choose either or both for this week. Skipping them keeps full credit for the five required runs.</p>
    {optionalWeekdays.map(day => {
      const date = addDays(start, day === "monday" ? 0 : 4);
      const reason = date < today ? "Date passed" : !check.days.includes(day) ? "Unavailable" : "";
      const limit = selection?.[day];
      return <div key={day}>
        <label><input type="checkbox" disabled={!!reason && limit === undefined} checked={limit !== undefined} onChange={e => {
          const updated = { ...selection };
          if (e.target.checked) updated[day] = check.dayLimits?.[day] ?? null;
          else delete updated[day];
          change(Object.keys(updated).length ? updated : undefined);
        }} /> {label(date)} · {optionalRunMiles} mi{reason && " · " + reason}</label>
        {limit !== undefined && <label>{day === "monday" ? "Monday" : "Friday"} limit in minutes (optional)
          <input type="number" min="0" max="1440" step="1" value={limit ?? ""} onChange={e =>
            change({ ...selection, [day]: e.target.value === "" ? null : Number(e.target.value) })} />
        </label>}
      </div>;
    })}
  </details>;
}
