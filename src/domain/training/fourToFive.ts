import { buildFiveDayMarathonCalendar } from "./fiveDayMarathonCalendar.js";
import { evaluateFiveDayMarathonFit } from "./fiveDayMarathonFit.js";
import type { FourToFiveStart } from "./fiveDayPersonalCalendar.js";
import { recentLoad, trackWeeks, weekIssue } from "./fourDayHistory.js";
import { patternIssue, type FourDayFacts } from "./fourDayPersonal.js";

// Reverse the authored Wednesday split to check the familiar week. A different
// distribution needs its own comparison before promising unchanged distances.
export function compareFourToFive(facts: FourDayFacts, request: FourToFiveStart) {
  const { comparison, usualMiles, history, earliestStartDate } = request;
  const calendar = buildFiveDayMarathonCalendar(comparison.raceDate);
  const pattern = patternIssue(facts);
  if (facts.hold) return { reasons: [facts.hold] };
  if (pattern) return { reasons: [pattern] };
  if (!facts.available.includes("wednesday")) {
    return { reasons: ["The fifth run is on Wednesday. Keep your four days if Wednesday is unavailable."] };
  }
  if (!calendar) return { reasons: ["The five-day calendar needs a Sunday race."] };
  const weeks = request.weeks ?? trackWeeks(facts);
  const problem = weekIssue(facts, history, weeks);
  if (problem) return { reasons: [problem] };
  if (!comparison.weeklyLongRun) {
    return { reasons: ["Build a comfortable weekly long run before adding a fifth day."] };
  }
  const [tue, wed, thu, sat, sun] = calendar.weeks[0].workouts;
  const familiar = [tue.miles + wed.miles, thu.miles, sat.miles, sun.miles];
  if (familiar.some((miles, index) => miles !== usualMiles[index])) {
    return { reasons: ["This split starts from 6 miles on Tuesday, Thursday and Saturday and 12 on Sunday. Keep your own distances and compare the four-day options."] };
  }
  if (Object.values(comparison.limits).some(minutes => !Number.isInteger(minutes) || minutes > 1440 || minutes < 0)) {
    return { reasons: ["Enter time limits in whole minutes between 0 and 1,440 to compare the five-day schedule."] };
  }
  const earliest = earliestStartDate > facts.today ? earliestStartDate : facts.today;
  const reasons: string[] = [];
  if (calendar.startDate < earliest) reasons.push("There isn’t time for the full 20 weeks before this race.");
  const { long, high } = recentLoad(weeks, history);
  if (Math.min(facts.weekly, high ?? Infinity) < calendar.weeks[0].trainingMiles ||
      Math.min(facts.longest, long ?? Infinity) < sun.miles) {
    reasons.push("Your saved weekly or long-run distance is below the opening week. Keep building your base.");
  }
  const { findings } = evaluateFiveDayMarathonFit(calendar, {
    repeatableWeeklyMiles: comparison.weekly, repeatableLongRunMiles: comparison.long,
    repeatableEasyMiles: comparison.easy, regularWeeklyLongRun: comparison.weeklyLongRun,
    spacingConfirmed: comparison.spacing || null, longRunDay: facts.longDay, availableTrainingDays: facts.available,
    unavailableDates: comparison.unavailable, earliestStartDate: earliest,
    raceDayAvailable: comparison.raceAvailable || null,
    elapsedMinutesPerMile: comparison.pace, dayLimitsMinutes: comparison.limits,
  });
  // The preview collects the two remaining confirmations. Dated conflicts
  // (including race day) must stay visible even before either confirmation.
  const confirmations = findings.filter(f => f.kind === "unknown" && (f.code === "spacing" || f.code === "race-day"));
  reasons.push(...findings.filter(f => !confirmations.includes(f)).map(f => f.message));
  return { calendar, reasons, ready: !reasons.length && !confirmations.length };
}
