import { useState } from "react";
import type { BaseBlockState } from "../domain/training/baseBlock";
import type { BaseWeekCheckAction } from "../domain/training/baseWeekCheck";
import { isDateOnly } from "../domain/training/dates";
import { latestOpeningPair, summarizeOpeningWeek } from "../domain/training/threeDayOpeningEvidence";

const showDate = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
const longOutcome = {
  comfortable: "completed comfortably", difficult: "unusually hard", partial: "partly completed",
  travel_miss: "missed for travel", missed: "missed", unknown: "unconfirmed",
};

interface Props {
  block: BaseBlockState;
  familiarLongMinutes: number | null;
  currentResults?: BaseWeekCheckAction["results"];
}

export default function ThreeDayOpeningReadiness({ block, familiarLongMinutes, currentResults }: Props) {
  const [raceDate, setRaceDate] = useState("");
  const weeks = block.reportedChecks.map(({ reviewedWeek, check }) =>
    summarizeOpeningWeek(reviewedWeek, check.action.results, familiarLongMinutes));
  if (currentResults) weeks.push(summarizeOpeningWeek(block.week, currentResults, familiarLongMinutes));
  const pair = latestOpeningPair(weeks);
  // The rehearsal runs Monday–Sunday. Compare civil dates in UTC, including across daylight saving changes.
  const finalOuting = new Date(block.week.workouts[2].date + "T00:00:00Z");
  const nextMonday = new Date(finalOuting);
  nextMonday.setUTCDate(finalOuting.getUTCDate() + 7 - (finalOuting.getUTCDay() + 6) % 7);
  const daysAvailable = isDateOnly(raceDate) ? (Date.parse(raceDate) - nextMonday.getTime()) / 86_400_000 : null;
  return (
    <details>
      <summary>Recent training and race timing</summary>
      <ul aria-label="Recent reported weeks">
        {weeks.slice(-4).map((week) => (
          <li key={week.date}>
            <time dateTime={week.date}>{showDate.format(new Date(week.date))}</time>
            {" · "}{week.comfortableCount} of 3 outings comfortable.
            {" "}The {week.minutes}-minute outing on your longer day was {week.outcome ? longOutcome[week.outcome] : "unconfirmed"}.
          </li>
        ))}
      </ul>
      {familiarLongMinutes !== null && <p>
        {pair
          ? `Your opening rhythm looks familiar. You reported all three outings comfortable in the longer week (${showDate.format(new Date(pair.longer.date))}) and the following lighter week (${showDate.format(new Date(pair.lighter.date))}).`
          : "Your reports have yet to show a comfortable longer week followed by a matching lighter week."}
      </p>}
      <label>
        Compare a race date (optional)
        <input type="date" value={raceDate} onChange={(event) => setRaceDate(event.target.value)} />
      </label>
      {daysAvailable !== null && <p role="status">{daysAvailable < 14
        ? `Starting after your displayed base week on ${showDate.format(nextMonday)} would leave too little time for even the two opening weeks before this race.`
        : `${Math.floor(daysAvailable / 7)} full weeks would be available from ${showDate.format(nextMonday)} to the race. The two opening weeks fit in that time.`}</p>}
      <p>You can continue base building without a race date. Starting marathon training also requires room for the full build, recovery and taper. The full three-day calendar is still in development.</p>
    </details>
  );
}
