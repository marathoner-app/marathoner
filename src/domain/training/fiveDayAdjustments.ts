import type { DateOnly } from "./dates.js";
import { buildFiveDayMarathonCalendar } from "./fiveDayMarathonCalendar.js";
import { fiveDayEffortDraft } from "./fiveDayTrainingCheck.js";
import type { SavedFiveDayRace } from "./fiveDayPersonalCalendar.js";
import type { FiveDayWeekEvidence } from "./fiveDayWeekEvidence.js";
import { datedOuting, type FourDayDateChange as DateChange } from "./fourDayDateChange.js";
import { addDays } from "./rehearsalWeekCalendar.js";

export interface FiveDayHold {
  version: 1;
  miles: number[];
}

// Keep the original weekday as the slot for comparing successive weeks.
// A Friday replacement still belongs to the Thursday slot.
export function fiveDaySchedule(plan: SavedFiveDayRace) {
  const calendar = buildFiveDayMarathonCalendar(plan.accepted.comparison.raceDate)!;
  return calendar.weeks.map(week => {
    const previous = plan.reports[week.week - 2];
    // A follow-up changes effort inside the same 30 miles. Use the
    // introductory week's distances without copying its travel dates.
    const followUp = week.week === 3 ? previous?.pickup?.approved : undefined;
    const count = followUp ?? (plan.pickups && week.week === 2 ? fiveDayEffortDraft.repetitions : 0);
    const runs = week.workouts.map((run, i) => ({
      ...run, ...datedOuting(run.date, plan.dateChanges ?? []),
      miles: followUp ? calendar.weeks[1].workouts[i].miles : previous?.hold?.miles[i] ?? run.miles,
      faster: count > 0 && run.day === "tuesday",
      pickups: run.day === "tuesday" ? count : 0,
    }));
    return { ...week, runs, total: runs.reduce((sum, run) => sum + (run.skipped || run.kind === "race" ? 0 : run.miles), 0) };
  });
}

type Week = ReturnType<typeof fiveDaySchedule>[number];

export function editableRuns(week: Week) {
  return week.runs.filter(run => week.phase !== "race" && run.kind === "easy" && !run.changed && !run.faster);
}

export function fiveDayDatePreview(plan: SavedFiveDayRace, week: Week, date: DateOnly) {
  const source = editableRuns(week).find(run => run.date === date);
  if (!source) return null;
  const { raceDate, unavailable, limits, pace } = plan.accepted.comparison;
  const friday = addDays(week.startDate, 4);
  const limit = limits.friday;
  // Friday is the only later rest day. Wednesday to Friday would create
  // four consecutive days, beyond the three the runner agreed to.
  const reason = source.day !== "thursday" ? "There’s no later opening that keeps your usual spacing."
    : friday > addDays(raceDate, -21) ? "Friday falls inside the last three weeks before the race."
    : unavailable.includes(friday) ? "You marked Friday unavailable."
    : limit !== undefined && (!pace || Math.ceil(source.miles * pace) > limit) ? "We can’t fit this run into your Friday time limit."
    : null;
  return { source, reason, replacement: reason ? null : friday };
}

export function validateDateChange(plan: SavedFiveDayRace, change: DateChange) {
  const week = fiveDaySchedule(plan).find(w => w.runs.some(run => run.originalDate === change.date));
  const preview = week && fiveDayDatePreview(plan, week, change.date);
  if (!preview || (change.kind === "move" && change.to !== preview.replacement)) {
    throw new Error("That change no longer fits. Review your upcoming easy runs.");
  }
}

// An extra run never stands in for a prescribed run. Only linked outings
// with a known effort can explain an offer. Pain anywhere takes priority.
export function difficultDates(evidence: FiveDayWeekEvidence) {
  const dates: DateOnly[] = [];
  if (evidence.optionalRuns.some(run => run.unusualPain)) return [];
  for (const day of evidence.days) {
    const run = day.candidates.find(candidate => candidate.runId === day.creditedRunId);
    if (day.candidates.some(r => r.unusualPain) || !run?.recordedEffort || day.needsReview ||
        day.workoutAssessment === "shortened" || (!day.workoutAssessment && Math.round(run.miles * 100) < day.plannedMiles * 100)) return [];
    if (run.recordedEffort === "harder_than_expected" || run.recordedEffort === "much_harder_than_expected") dates.push(day.date);
  }
  return dates;
}

// Provisional five-day rehearsal. Never add miles, replace an easier
// target or the week 17 peak, or use a skipped slot as a mileage baseline.
export function fiveDayHold(plan: SavedFiveDayRace, number: number) {
  const weeks = fiveDaySchedule(plan);
  const source = weeks[number - 1];
  const target = weeks[number];
  if (!source || target?.phase !== "build" || number < 2 || target.week === 17) return null;
  const miles = target.runs.map((run, i) => source.runs[i].skipped || run.skipped
    ? run.miles : Math.min(source.runs[i].miles, run.miles));
  const changes = target.runs.flatMap((run, i) => miles[i] < run.miles
    ? [{ date: run.date, before: run.miles, after: miles[i] }] : []);
  if (!changes.length) return null;
  const decision: FiveDayHold = { version: 1, miles };
  return { decision, changes, target, total: target.total - changes.reduce((n, c) => n + c.before - c.after, 0) };
}
