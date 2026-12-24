import { formatTrainingMinutes } from "./elapsedDuration";
import { useState } from "react";
import type { BaseBlockState } from "../domain/training/baseBlock";
import type { BaseWeekCheckAction } from "../domain/training/baseWeekCheck";
import type { DateOnly } from "../domain/training/dates";
import ThreeDayCalendarProposal from "./ThreeDayCalendarProposal";
import { latestOpeningPair, summarizeOpeningWeek } from "../domain/training/threeDayOpeningEvidence";

const showDate = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
const longOutcome = {
  changed_rhythm: "completed with different walk breaks",
  comfortable: "completed comfortably", difficult: "unusually hard", partial: "partly completed",
  travel_miss: "missed for travel", missed: "missed", unknown: "unconfirmed",
};

interface Props {
  block: BaseBlockState;
  today: DateOnly;
  savedRevision?: number;
  familiarLongMinutes: number | null;
  currentResults?: BaseWeekCheckAction["results"];
}

export default function ThreeDayOpeningReadiness({ block, today, savedRevision, familiarLongMinutes, currentResults }: Props) {
  const [expanded, setExpanded] = useState<"unopened" | "open" | "closed">("unopened");
  const showCalendar = expanded === "open";
  const weeks = block.reportedChecks.map(({ reviewedWeek, check }) =>
    summarizeOpeningWeek(reviewedWeek, check.action.results, familiarLongMinutes));
  if (currentResults) weeks.push(summarizeOpeningWeek(block.week, currentResults, familiarLongMinutes));
  const pair = latestOpeningPair(weeks);
  return (
    <>
      <details>
        <summary>Recent training and race timing</summary>
        <ul aria-label="Recent reported weeks">
          {weeks.slice(-4).map((week) => (
            <li key={week.date}>
              <time dateTime={week.date}>{showDate.format(new Date(week.date))}</time>
              {" · "}{week.comfortableCount} of 3 outings comfortable.
              {" "}The {formatTrainingMinutes(week.minutes)}-minute outing on your longer day was {week.outcome ? longOutcome[week.outcome] : "unconfirmed"}.
            </li>
          ))}
        </ul>
        {familiarLongMinutes !== null && <p>
          {pair
            ? `Your opening rhythm looks familiar. You reported all three outings comfortable in the longer week (${showDate.format(new Date(pair.longer.date))}) and the following lighter week (${showDate.format(new Date(pair.lighter.date))}).`
            : "Your reports have yet to show a comfortable longer week followed by a matching lighter week."}
        </p>}
      </details>
      <p>You can keep base building without a race date. Explore the complete schedule to see what it would ask of you.</p>
      <button type="button" aria-expanded={showCalendar} onClick={() => setExpanded(showCalendar ? "closed" : "open")}>
        {showCalendar ? "Hide full three-day calendar" : "Explore full three-day calendar"}
      </button>
      {expanded !== "unopened" && <div hidden={!showCalendar}>
        <ThreeDayCalendarProposal
          key={`${block.week.workouts[0].date}/${today}/${savedRevision ?? "preview"}`}
          block={block} today={today} savedRevision={savedRevision}
          familiarLongMinutes={familiarLongMinutes}
        />
      </div>}
    </>
  );
}
