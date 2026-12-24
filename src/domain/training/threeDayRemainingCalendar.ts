import { isDateOnly, type DateOnly } from "./dates.js";
import { addDays } from "./rehearsalWeekCalendar.js";
import {
  evaluateThreeDayCalendar, type ThreeDayCalendarInput, type ThreeDayCalendarWeek, type ThreeDayCalendarWorkout,
} from "./threeDayCalendar.js";
import type { ThreeDayTrainingOutcome, ThreeDayTrainingReport, ThreeDayTrainingState } from "./threeDayTrainingCheck.js";

interface BuildingSlot {
  readonly week: number;
  readonly date: DateOnly;
  readonly measured: boolean;
  readonly originalMinutes: number;
  readonly originalWeekTotal: number;
  readonly stepMinutes: number;
  readonly stepWeekTotal: number;
}

type TimedOuting = ThreeDayCalendarWorkout & { readonly minutes: number };
type SelectedOuting = { readonly date: DateOnly; readonly minutes: number };

export type RemainingCalendarComparison =
  | { readonly status: "unavailable"; readonly reason: string }
  | { readonly status: "waiting"; readonly reason: string; readonly selected: SelectedOuting;
      readonly nextOriginal?: SelectedOuting & { readonly week: number } }
  | { readonly status: "terminal"; readonly reason: string; readonly selected: SelectedOuting;
      readonly finalOuting: { readonly date: DateOnly; readonly targetMinutes: number; readonly outcome: ThreeDayTrainingOutcome };
      readonly taperStart: DateOnly; readonly raceDate: DateOnly }
  | {
    readonly status: "ready";
    readonly confirmed: TimedOuting;
    readonly familiar: TimedOuting;
    /** Most recent fully reported comfortable week, including both actual ordinary days. */
    readonly baseWeek: ThreeDayCalendarWeek;
    readonly remaining: readonly ThreeDayCalendarWeek[];
    readonly slots: readonly BuildingSlot[];
    readonly firstJumpMinutes: number;
    readonly raceDate: DateOnly;
    readonly taperStart: DateOnly;
    readonly daysToRace: number;
    readonly daysToTaper: number;
    readonly peakMinutes: number;
    readonly extraSlots: number;
    readonly extraDays: number;
    /** Calendar arithmetic only. These dates do not describe an available race or a validated replacement plan. */
    readonly laterPeakDate: DateOnly;
    readonly laterRaceDate: DateOnly;
  };

function longOuting(week: ThreeDayCalendarWeek | undefined): TimedOuting | undefined {
  return week?.workouts.find((run): run is TimedOuting => run.role === "long" && run.minutes !== null);
}

function calendarDays(from: DateOnly, to: DateOnly) {
  return (Date.parse(to) - Date.parse(from)) / 86_400_000;
}

function missingEvidence(week: ThreeDayCalendarWeek, report?: ThreeDayTrainingReport): string | null {
  const which = `week ${week.week}`;
  if (report?.safety === "concern") return `You reported a safety concern in ${which}. Pause training and follow up before considering a longer target.`;
  if (!report) return `Report what you actually completed in ${which} before comparing the remaining build.`;
  if (report.safety !== "clear") return `The safety check in ${which} is still unanswered.`;
  const outcomes = week.workouts.map(run => report.results.find(result => result.date === run.date)?.outcome);
  if (outcomes.includes("difficult")) return `A completed outing in ${which} felt unusually hard. It counts toward completion. Hold off on a new target and review recovery.`;
  if (outcomes.some(outcome => outcome === undefined || outcome === "unknown")) return `An outing in ${which} is still unreported. More evidence is needed for a longer target.`;
  if (outcomes.includes("changed_rhythm")) return `Your outings in ${which} count. Repeat the planned rhythm comfortably before adding time.`;
  if (outcomes.includes("planned_skip")) return `The planned skip in ${which} needs no make-up minutes. We need a full comfortable week before comparing longer targets.`;
  if (!outcomes.every(outcome => outcome === "comfortable")) return `The three scheduled outings in ${which} were not all completed comfortably. There are no make-up minutes to add.`;
  return null;
}

/**
 * Rebuild the comparison from the most recently approved longer duration.
 * The original authored steps are used in order, one per existing building date. This is
 * a conditional timing comparison, never a prediction that the runner will tolerate those steps.
 * Replay owns validation of persisted training history and returns the effective dated calendar.
 */
export function compareThreeDayRemainingCalendar(
  input: ThreeDayCalendarInput, state: ThreeDayTrainingState, today: DateOnly, legacyReplay = false,
): RemainingCalendarComparison {
  const firstResumption = state.reviews.findIndex(({ action }) => action.kind === "resume");
  const choiceReview = firstResumption < 0 ? undefined : state.reviews.slice(firstResumption).reverse().find(
    ({ action }) => legacyReplay ? action.kind === "resume" : "targetDate" in action);
  const choice = choiceReview?.action;
  if (!choiceReview || !choice || !("targetDate" in choice) || !isDateOnly(input.raceDate) || !isDateOnly(today)) {
    return { status: "unavailable", reason: "A dated calendar and a saved choice after the first repeat are needed for this comparison." };
  }
  const selected = { date: choice.targetDate, minutes: choice.minutes };
  const chosenWeek = state.calendar.weeks.find(week => longOuting(week)?.date === selected.date);
  const confirmed = longOuting(chosenWeek);
  const lighter = chosenWeek && state.calendar.weeks[chosenWeek.week];
  const familiar = longOuting(lighter);
  const original = evaluateThreeDayCalendar(input);
  // Use the accepted easy dates and skips. Only the progression of long
  // durations below comes from the original plan.
  const remaining = state.calendar.weeks.slice(lighter?.week ?? state.calendar.weeks.length);
  const building = remaining.filter(week => week.phase === "building");
  const next = longOuting(building[0]);
  const futureWeek = building.find(week => {
    const run = longOuting(week);
    return run && run.date > today && !state.reviews.some(({ action }) => "targetDate" in action && action.targetDate === run.date);
  });
  const futureOuting = longOuting(futureWeek);
  const waiting = (reason: string): RemainingCalendarComparison => ({ status: "waiting", selected, reason,
    ...(futureWeek && futureOuting && { nextOriginal: { week: futureWeek.week, date: futureOuting.date, minutes: futureOuting.minutes } }) });
  if (!chosenWeek || chosenWeek.phase !== "building" || confirmed?.minutes !== selected.minutes || original.status !== "fits") {
    return waiting("The calendar no longer contains the saved longer outing. Review the latest schedule.");
  }
  if ((state.reviews.at(-1)?.reviewDate ?? "") > today) return waiting("This history contains a later check-in. Review it on its actual date.");
  const taperStart = original.weeks.find(week => week.phase === "taper")?.startDate;
  if (!taperStart) return waiting("The calendar has no taper date to compare.");
  // A runner can correct an older report after approving this date. Count a
  // newly reported concern until that report itself has been corrected.
  const sinceChoice = state.reviews.slice(state.reviews.indexOf(choiceReview) + 1);
  const concern = state.reports.some(r => r.safety === "concern" && (r.week >= chosenWeek.week ||
    (!legacyReplay && sinceChoice.some(({ action }) => action.kind === "report" && action.report.week === r.week))));
  if (today >= taperStart || !next) {
    const finalWeek = state.calendar.weeks.filter(week => week.phase === "building").at(-1);
    const finalRun = longOuting(finalWeek);
    if (!finalWeek || !finalRun) return waiting("There is no final building date to review.");
    const finalReport = state.reports.find(report => report.week === finalWeek.week);
    const outcome = finalReport?.results.find(row => row.date === finalRun.date)?.outcome ?? "unknown";
    const timing = today > input.raceDate ? "The scheduled race date has passed." :
      today === input.raceDate ? "Today is the scheduled race date." :
      today >= taperStart ? "Taper has started." : "You have selected the final building outing before taper.";
    const reason = (concern ? "You reported a safety concern. Pause training and follow up. " : "") +
      timing +
      " There is no further longer date to change. Do not add missed minutes to taper or race week. The race date stays in place.";
    return { status: "terminal", selected, reason, taperStart, raceDate: input.raceDate,
      finalOuting: { date: finalRun.date, targetMinutes: finalRun.minutes, outcome } };
  }
  if (!lighter || lighter.phase !== "lighter" || !familiar) {
    return waiting("The calendar no longer contains the following lighter week. Review the latest schedule.");
  }
  // An older report cannot resurrect a comparison after its date passed, a newer
  // concern was raised, or an explicit decision already changed the next target.
  if (concern) {
    return waiting("There is a reported safety concern. Pause training and follow up before choosing another longer outing.");
  }
  if (state.reviews.some(({ action }) => "targetDate" in action && action.targetDate >= next.date)) {
    return waiting("A later outing has an approved change. Use the saved calendar to see its target.");
  }
  if (next.date <= today) {
    const week = building[0].week;
    const report = state.reports.find(r => r.week === week);
    const nextStep = !report || report.results.some(row => row.outcome === "unknown")
      ? `Record the three actual outings for week ${week} in Training Check.`
      : `Your outcomes for week ${week} are recorded. Review whether to keep a familiar base or consider a later event before using the remaining printed targets.`;
    return waiting(`The longer date on ${next.date} is no longer ahead. ${nextStep} No catch-up minutes or replacement target are scheduled.`);
  }
  const chosenReport = state.reports.find(r => r.week === chosenWeek.week);
  const lighterReport = state.reports.find(r => r.week === lighter.week);
  const missing = missingEvidence(chosenWeek, chosenReport) ?? missingEvidence(lighter, lighterReport);
  if (missing) return waiting(missing);
  if (today < lighter.workouts[lighter.workouts.length - 1].date) return waiting("Complete the lighter week before reviewing recovery.");
  if (lighterReport?.recovered !== true) return waiting(lighterReport?.recovered === false
    ? "You reported that recovery still feels different from usual. Hold off on increasing the longer outing."
    : "After the lighter week, confirm whether you feel back to usual before comparing longer targets.");

  const authored = original.weeks.filter(week => week.phase === "building").map(week => longOuting(week)!);
  const confirmedIndex = authored.findIndex(run => run.minutes === confirmed.minutes);
  const steps = authored.slice(confirmedIndex + 1);
  if (confirmedIndex < 0 || steps.length < building.length || steps[0].minutes >= next.minutes) {
    return waiting("The current schedule does not match this comparison of the original longer outings.");
  }
  const slots = building.map((week, i) => {
    const run = longOuting(week)!;
    const stepMinutes = steps[i].minutes;
    return { week: week.week, date: run.date, measured: run.measured, originalMinutes: run.minutes,
      originalWeekTotal: week.totalMinutes, stepMinutes, stepWeekTotal: week.totalMinutes - run.minutes + stepMinutes };
  });
  // Each candidate changes only a longer outing and asks for no more than the
  // already checked limits on that day. Dated weekday swaps and lighter weeks stay put.
  if (slots.some(slot => slot.stepMinutes > slot.originalMinutes ||
      slot.stepMinutes > (input.dayLimitsMinutes[input.longDay] ?? Infinity))) {
    return waiting("The proposed durations exceed the available time on a longer day.");
  }
  const peak = authored[authored.length - 1];
  const spacingDays = calendarDays(authored[authored.length - 2].date, peak.date);
  const extraSlots = steps.length - slots.length;
  let laterPeakDate: DateOnly;
  let laterRaceDate: DateOnly;
  try {
    laterPeakDate = addDays(peak.date, extraSlots * spacingDays);
    laterRaceDate = addDays(laterPeakDate, calendarDays(peak.date, input.raceDate));
  } catch {
    return waiting("There is no representable later date for this calendar comparison.");
  }
  return { status: "ready", confirmed, familiar, baseWeek: lighter, remaining, slots,
    firstJumpMinutes: next.minutes - confirmed.minutes, raceDate: input.raceDate, taperStart,
    daysToRace: calendarDays(today, input.raceDate), daysToTaper: calendarDays(today, taperStart),
    peakMinutes: peak.minutes, extraSlots, extraDays: extraSlots * spacingDays, laterPeakDate, laterRaceDate };
}
