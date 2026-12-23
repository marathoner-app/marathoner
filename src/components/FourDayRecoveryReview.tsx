import { useState } from "react";
import type { FourDayCalendar } from "../domain/training/fourDayCalendar";
import { datedWeek, type FourDayDateChange } from "../domain/training/fourDayDateChange";
import type { FourDayHold, RecoveryReview } from "../domain/training/fourDayRecovery";
import { formatDate } from "./workoutFormatting";

export default function FourDayRecoveryReview({ review, calendar, changes, save }: {
  review: RecoveryReview; calendar: FourDayCalendar; changes: FourDayDateChange[]; save: (choice: FourDayHold) => void;
}) {
  const [kept, setKept] = useState(false);
  if (review.kind === "missing") {
    return <p>Your week stays as planned. You can add perceived effort in Track for {review.dates.map(formatDate).join(", ")} to check again.</p>;
  }
  if (review.kind === "steady") return <p>Your recent effort ratings don’t suggest a change. Your schedule stays the same.</p>;
  const { decision, dates } = review;
  const week = calendar.weeks[decision.weekNumber - 1];
  const outings = datedWeek(week, changes);
  const before = outings.reduce((sum, run) => sum + (run.skipped ? 0 : run.miles), 0);
  const after = outings.reduce((sum, run, i) => sum + (run.skipped ? 0 : decision.miles[i]), 0);
  if (kept) return <p role="status">Week {week.number} stays at {before} mi. Your schedule hasn’t changed.</p>;

  return <article className="marathon-opening" aria-label="Review a lighter week">
    <h3>Try {after} miles next week?</h3>
    <p>You rated {dates.length} of your last four runs harder than expected ({dates.map(formatDate).join(", ")}). You can keep each run within the distance you just completed for one more week.</p>
    <ul>
      {outings.map((run, i) => run.miles !== decision.miles[i] && <li key={run.date}>
        <strong>{formatDate(run.date)}</strong><span>{run.miles} → {decision.miles[i]} mi</span>
      </li>)}
      <li><strong>Week {week.number}</strong><strong>{before} → {after} mi</strong></li>
    </ul>
    <p>Your dates and later weeks stay the same. Check in again after your {formatDate(week.dates[3])} run.</p>
    <button type="button" className="first-base-primary" onClick={() => save(decision)}>Use the lighter week</button>
    <button type="button" onClick={() => setKept(true)}>Keep my {before}-mile week</button>
  </article>;
}
