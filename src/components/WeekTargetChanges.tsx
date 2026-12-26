import { formatTrainingMinutes } from "./elapsedDuration";
import type { DateOnly } from "../domain/training/dates";
import type { Weekday } from "../domain/training/types";

type Target = { readonly date: DateOnly; readonly day: Weekday; readonly minutes: number };
const format = new Intl.DateTimeFormat("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
export default function WeekTargetChanges({ before, after }: { before: readonly Target[]; after: readonly Target[] }) {
  const changed = after.filter(run => before.find(previous => previous.day === run.day)?.minutes !== run.minutes);
  const removed = before.filter(run => !after.some(next => next.day === run.day));
  if (!changed.length && !removed.length) return <div className="check-change">
    <p><strong>Same days and minutes next week.</strong></p>
    <ul className="check-dates" aria-label="Next week’s outings">{after.map(run => <li key={run.date}>
      <time dateTime={run.date}>{format.format(new Date(run.date + "T12:00:00Z"))}</time> <strong>{formatTrainingMinutes(run.minutes)} min</strong>
    </li>)}</ul>
  </div>;
  return <ul className="check-dates" aria-label="What changes next week">
    {changed.map(next => {
      const previous = before.find(run => run.day === next.day);
      return <li key={next.date}><time dateTime={next.date}>{format.format(new Date(next.date + "T12:00:00Z"))}</time>
        {" · "}{previous ? formatTrainingMinutes(previous.minutes) + " → " : "New outing · "}<strong>{formatTrainingMinutes(next.minutes)} min</strong></li>;
    })}
    {removed.map(run => <li key={run.date}>{run.day} · No outing next week</li>)}
  </ul>;
}
