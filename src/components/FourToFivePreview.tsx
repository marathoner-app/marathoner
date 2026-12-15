import { useState } from "react";
import { createDateOnly, type DateOnly } from "../domain/training/dates";
import type { FourToFiveStart, RaceComparison } from "../domain/training/fiveDayPersonalCalendar";
import { calendarDays, type FourDayFacts, type HistoryAnswer } from "../domain/training/fourDayPersonal";
import { compareFourToFive } from "../domain/training/fourToFive";
import type { FourDayIntakeValues } from "./FourDayIntake";
import { FiveDayCalendarPreview } from "./FiveDayMarathonReview";

export default function FourToFivePreview({ facts, history, inputs, unavailable, sourceRevision, onAccept }: {
  facts: FourDayFacts;
  history: HistoryAnswer[];
  inputs: FourDayIntakeValues;
  unavailable: DateOnly[];
  sourceRevision: number;
  onAccept: (choice: FourToFiveStart) => void;
}) {
  const [spacing, setSpacing] = useState(false);
  const [raceAvailable, setRaceAvailable] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const { fit, wednesdayLimit, raceDate } = inputs;
  const targets = calendarDays.map((day, i) => ({ day, miles: fit.usualMiles[i] }));
  const limits: RaceComparison["limits"] = {};
  calendarDays.forEach((day, i) => {
    const limit = fit.dayLimitsMinutes[i];
    if (limit !== null) limits[day] = limit;
  });
  if (wednesdayLimit != null) limits.wednesday = wednesdayLimit;
  const choice: FourToFiveStart = {
    kind: "split", digest: facts.digest, sourceRevision, history, usualMiles: fit.usualMiles,
    earliestStartDate: createDateOnly(fit.earliestStartDate),
    comparison: {
      weekly: fit.repeatableWeeklyMiles, easy: fit.repeatableEasyRunMiles, long: fit.repeatableLongRunMiles,
      raceDate: createDateOnly(raceDate), weeklyLongRun: fit.weeklyRhythmConfirmed, spacing, raceAvailable,
      limits, unavailable, pace: fit.elapsedSecondsPerMile ? fit.elapsedSecondsPerMile / 60 : null,
    },
  };
  const { calendar, reasons, ready } = compareFourToFive(facts, choice);
  if (!calendar || reasons.length) return <details>
    <summary>Why five days don’t fit</summary>
    <ul>{reasons.map(reason => <li key={reason}>{reason}</li>)}</ul>
  </details>;
  return <section className="five-day-account-week five-day-race" aria-label="Five-day option">
    <h3>Same 30 miles, one more day</h3>
    <p>Move two of Tuesday’s six easy miles to Wednesday. Thursday, Saturday and your 12-mile Sunday stay the same.</p>
    {!expanded ? <button type="button" onClick={() => setExpanded(true)}>Review five days</button> : <>
      <p>20 weeks · Race on {raceDate}. Start with five easy runs. Check in after week one before deciding whether to try faster stretches.</p>
      <FiveDayCalendarPreview calendar={calendar} targets={targets} pace={choice.comparison.pace} />
      <label><input type="checkbox" checked={spacing} onChange={event => setSpacing(event.target.checked)} />
        Running Tuesday through Thursday and Saturday through Sunday leaves me enough recovery time.</label>
      <label><input type="checkbox" checked={raceAvailable} onChange={event => setRaceAvailable(event.target.checked)} />
        I’m available on race day.</label>
      <button type="button" className="first-base-primary" disabled={!ready} onClick={() => onAccept(choice)}>
        Accept the five-day plan
      </button>
      <button type="button" onClick={() => {
        setExpanded(false);
        setSpacing(false);
        setRaceAvailable(false);
      }}>Keep comparing four days</button>
    </>}
  </section>;
}
