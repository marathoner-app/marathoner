import { createDateOnly, type DateOnly } from "../domain/training/dates";
import type { FourToFiveStart, RaceComparison } from "../domain/training/fiveDayPersonalCalendar";
import { calendarDays, type FourDayFacts, type HistoryAnswer } from "../domain/training/fourDayPersonal";
import { compareFourToFive } from "../domain/training/fourToFive";
import type { FourDayIntakeValues } from "./FourDayIntake";

export function fiveDayChoice(facts: FourDayFacts, history: HistoryAnswer[], inputs: FourDayIntakeValues,
  unavailable: DateOnly[], sourceRevision: number, spacing = false, raceAvailable = false) {
  const { fit, wednesdayLimit, raceDate } = inputs;
  const limits: RaceComparison["limits"] = {};
  calendarDays.forEach((day, i) => {
    const limit = fit.dayLimitsMinutes[i];
    if (limit !== null) limits[day] = limit;
  });
  if (wednesdayLimit != null) limits.wednesday = wednesdayLimit;
  const choice: FourToFiveStart = {
    kind: "split", ...(inputs.weeks ? { weeks: inputs.weeks } : {}), digest: facts.digest, sourceRevision, history, usualMiles: fit.usualMiles,
    earliestStartDate: createDateOnly(fit.earliestStartDate),
    comparison: {
      weekly: fit.repeatableWeeklyMiles, easy: fit.repeatableEasyRunMiles, long: fit.repeatableLongRunMiles,
      raceDate: createDateOnly(raceDate), weeklyLongRun: fit.weeklyRhythmConfirmed, spacing, raceAvailable,
      limits, unavailable, pace: fit.elapsedSecondsPerMile ? fit.elapsedSecondsPerMile / 60 : null,
    },
  };
  return { choice, ...compareFourToFive(facts, choice) };
}
