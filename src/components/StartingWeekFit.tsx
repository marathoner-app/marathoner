import { lazy, Suspense, useState } from "react";
import { foundingBeta } from "../training/runnerBuild";
import type { UserProfile } from "../domain/training/types";
import { fitsFiveDayTrainingStart, startingMiles } from "../domain/training/fiveDayAccountWeek";
import { weekdays } from "../domain/training/rehearsalWeekCalendar";
import { displayDay } from "./threeDayCalendarLabels";

const UsualWeek = foundingBeta ? lazy(() => import("./UsualWeek")) : null;
const required = [...weekdays.slice(1), weekdays[0]].filter(day => startingMiles(day, 24) > 0);

export default function StartingWeekFit({ profile, onEdit }: { profile: UserProfile; onEdit: () => void }) {
  const [custom, setCustom] = useState(false);
  const five = (profile.currentRunningFrequencyDaysPerWeek ?? 0) >= 5;
  const preferred = profile.preferredLongRunDay;
  const sundayFits = five && fitsFiveDayTrainingStart({ ...profile, preferredLongRunDay: "sunday" }, 24);
  const missing = required.filter(day => !profile.availableTrainingDays?.includes(day));
  if (custom && UsualWeek) return <section aria-label="Your own schedule">
    <button type="button" onClick={() => setCustom(false)}>Back to comparison</button>
    <Suspense fallback={<p role="status">Loading your routine…</p>}>
      <UsualWeek ownerId={profile.id} />
    </Suspense>
  </section>;
  return <section className="first-base-week" aria-label="Starting schedule">
    <h2>{sundayFits ? "Could Sunday work for your long run?" : "Your starting point is saved"}</h2>
    {five ? <>
      {preferred && preferred !== "sunday" &&
        <p>You chose {displayDay(preferred)}. This five-day week puts the long run on Sunday.</p>}
      <strong>Example week · 24 miles</strong>
      <ul className="first-base-schedule" aria-label="Example 24-mile starting week">
        {required.map(day => <li key={day}>
          <span>{displayDay(day)}{day === "sunday" && " · Long run"}</span>
          <strong>{startingMiles(day, 24)} mi</strong>
        </li>)}
      </ul>
      {missing.length > 0 && <p>Outside your available days: {missing.map(displayDay).join(", ")}.</p>}
      <p>{sundayFits
        ? "If Sunday works, change your preferred day in setup and save. You can then review the dates before accepting."
        : "This schedule needs five available days, at least 24 miles per week and a recent long run of at least 9 miles."}</p>
    </> : <p>We don’t have a starting week that fits both your current running frequency and available days yet.</p>}
    <p>Your preferences are unchanged. Keep tracking runs if this schedule doesn’t fit. No race date is required.</p>
    {UsualWeek && sundayFits && (profile.availableTrainingDays?.length ?? 0) >= (profile.currentRunningFrequencyDaysPerWeek ?? 0) &&
      <button type="button" onClick={() => setCustom(true)}>Keep my usual days and distances</button>}
    <button type="button" onClick={() => onEdit()}>Review my preferences</button>
  </section>;
}
