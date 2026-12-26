import { pairedTestFlight } from "../training/runnerBuild";
import { useTrainingCheck } from "./trainingCheckContext";
import { formatTrainingMinutes } from "./elapsedDuration";
import { useState } from "react";
import { COMPLETION_LONG_MINUTES, evaluateBaseBlockCheck, SECOND_DAY_TARGET_MINUTES, type BaseBlockState } from "../domain/training/baseBlock";
import {
  evaluateBaseWeekCheck, missedBaseCheckWindow,
  type BaseWeekOpening,
  type BaseWeekCheckAction,
  type SavedBaseWeekCheck,
} from "../domain/training/baseWeekCheck";
import type { DateOnly } from "../domain/training/dates";
import { addDays } from "../domain/training/rehearsalWeekCalendar";
import type { Weekday } from "../domain/training/types";
import BasePlanOpeningComparison from "./BasePlanOpeningComparison";
import { useThreeDayCalendarAccount } from "../services/threeDayCalendarClient";
import { threeDayAcceptanceHold } from "../domain/training/threeDayCalendarAccount";
import ThreeDayCalendarProposal from "./ThreeDayCalendarProposal";
import ThreeDayOpeningComparison from "./ThreeDayOpeningComparison";
import MinutesAndMiles from "./MinutesAndMiles";

type Outcome = BaseWeekCheckAction["results"][number]["outcome"];
const outcomes: Record<Outcome, string> = {
  comfortable: "Completed comfortably",
  changed_rhythm: "Completed with different walk breaks",
  difficult: "Completed, but felt unusually hard",
  partial: "Shortened",
  travel_miss: "Missed for travel",
  missed: "Missed for another reason",
  unknown: "Unsure",
};
const choiceLabels: Record<BaseWeekCheckAction["choice"], string> = {
  resume: "Resume on new dates",
  start_bridge_familiar: "Try a lighter week",
  repeat: "Repeat this week’s duration",
  build: "Add two easy minutes",
  ease: "Return to your familiar duration",
  build_second: "Add two easy minutes",
  ease_second: "Return to a familiar duration",
  build_second_toward_30: "Work toward the 30-minute easy outing",
  build_bridge_easy: "Build the remaining easy outing",
  build_bridge_long: "Build the longer outing",
  ease_bridge_easy: "Take a lighter easy outing",
  ease_bridge_long: "Take a lighter long day",
  return_bridge_familiar: "Return to your familiar week",
  repeat_bridge_long: "Repeat your comfortable longer outing",
};
const dates = new Intl.DateTimeFormat("en-US", {
  weekday: "long",
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});
const showDate = (date: DateOnly) => dates.format(new Date(`${date}T00:00:00Z`));
const dayName = (day: string) => day[0].toUpperCase() + day.slice(1);

function ordinaryTravelMiss(opening: BaseWeekOpening, results: BaseWeekCheckAction["results"]) {
  const missed = results.find(({ outcome }) => outcome === "travel_miss");
  const outing = opening.workouts.find(({ date }) => date === missed?.date);
  return outing && !outing.longer ? dayName(outing.day) : undefined;
}

function runningApproach(mode: BaseWeekOpening["mode"]) {
  return mode.kind === "run_walk"
    ? `Keep your intervals of ${mode.runSeconds} seconds running and ${mode.walkSeconds} seconds walking.`
    : "Run at an easy effort.";
}

interface WeekComparisonProps {
  steady: SavedBaseWeekCheck["week"];
  extended: SavedBaseWeekCheck["week"];
  day: Weekday;
  comparePlanOpenings?: boolean;
}

function WeekComparison({ steady, extended, day, comparePlanOpenings }: WeekComparisonProps) {
  const chosen = steady.workouts.find((outing) => outing.day === day)!;
  const updated = extended.workouts.find((outing) => outing.day === day)!;
  return (
    <>
      <table className="base-week-comparison">
        <caption>Compare next week</caption>
        <thead>
          <tr>
            <th scope="col">Outing</th>
            <th scope="col">Keep this week</th>
            <th scope="col">Add to {dayName(day)}</th>
          </tr>
        </thead>
        <tbody>
          {steady.workouts.map((run) => (
            <tr key={run.date}>
              <th scope="row">
                <time dateTime={run.date}>{showDate(run.date)}</time>
                {run.longer && <small>Longer day</small>}
              </th>
              <td>{formatTrainingMinutes(run.minutes)} min</td>
              <td>{run.day === day ? <strong>{formatTrainingMinutes(updated.minutes)} min</strong> : `${formatTrainingMinutes(run.minutes)} min`}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row">Weekly total</th>
            <td>{formatTrainingMinutes(steady.totalMinutes)} min</td>
            <td>{formatTrainingMinutes(extended.totalMinutes)} min</td>
          </tr>
        </tfoot>
      </table>
      <p>{runningApproach(steady.mode)}</p>
      {comparePlanOpenings && (
        <BasePlanOpeningComparison usualMinutes={chosen.minutes} proposedMinutes={updated.minutes} dayName={dayName(day)} />
      )}
    </>
  );
}

/** Compare the following lighter week before accepting the week with the longer outing. */
function FollowingFamiliarWeek({ week, minutes }: { week: SavedBaseWeekCheck["week"]; minutes: number }) {
  const longer = week.workouts.find((run) => run.longer)!;
  return (
    <div>
      <p>
        After {showDate(longer.date)} at {formatTrainingMinutes(longer.minutes)} minutes, your next check-in returns the longer day
        to {formatTrainingMinutes(minutes)} familiar minutes.
      </p>
      <ul aria-label="Following familiar week" className="first-base-schedule">
        {week.workouts.map((outing) => {
          const date = addDays(outing.date, 7);
          return <li key={date}><time dateTime={date}>{showDate(date)}</time> <strong>{formatTrainingMinutes(outing.longer ? minutes : outing.minutes)} min</strong></li>;
        })}
      </ul>
      <p><strong>{formatTrainingMinutes(week.totalMinutes - longer.minutes + minutes)} minutes in the familiar week</strong></p>
    </div>
  );
}

interface CheckFormProps {
  savedRevision?: number;
  opening: BaseWeekOpening;
  block?: BaseBlockState;
  today: DateOnly;
  review(action: BaseWeekCheckAction): void;
  cancel(): void;
  onReviewRoutine?: () => void;
}

export function BaseWeekCheckForm({ savedRevision, opening, block, today, review, cancel, onReviewRoutine }: CheckFormProps) {
  const { linkedMinutes: recorded, assessments } = useTrainingCheck() ?? {};
  const account = useThreeDayCalendarAccount();
  const personal = account?.personal;
  const [compareRace, setCompareRace] = useState(false);
  const [shorterMinutes, setShorterMinutes] = useState<number | null>(null);
  const [answers, setByDate] = useState<Partial<Record<DateOnly, Outcome>>>({});
  const [safety, setSafety] = useState<BaseWeekCheckAction["safety"] | "">("");
  const [choice, setChoice] = useState<BaseWeekCheckAction["choice"] | "">("");
  const [repeat, setRepeat] = useState("");
  const [compareDay, setCompareDay] = useState<Weekday>();
  const [optIn, setOptIn] = useState(false);
  const compareTarget = Boolean(block?.secondDayTargetMinutes) || optIn;
  const week = block?.week ?? opening;
  const byDate: Partial<Record<DateOnly, Outcome>> = { ...answers };
  for (const { date } of week.workouts) {
    const answer = assessments?.get(date);
    if (answer === "shortened") byDate[date] = "partial";
    if (answer === "matched" || (answer === "as_planned" && answers[date] === "partial")) delete byDate[date];
  }
  const longer = week.workouts.find((outing) => outing.longer)!;
  const results = week.workouts.map(({ date }) => ({ date, outcome: byDate[date] ?? "unknown" }));
  const safetyHold = safety === "concern" || safety === "unknown";
  const answered = week.workouts.every(({ date }) => Boolean(byDate[date]));
  const showOptions = answered && safety === "clear";
  // Ask about repeatability only after a runner sees and chooses a supported schedule.
  const evidence: Omit<BaseWeekCheckAction, "choice"> = { results, safety: safety || "unknown", repeatable: true };
  const bridge = block?.completionBridge;
  const actions: BaseWeekCheckAction[] = [{ ...evidence, choice: "repeat" }];
  const late = missedBaseCheckWindow(week, today);
  const offerLighterWeek = !late && bridge && !bridge.longCycle && showOptions &&
    results.every(row => row.outcome === "comfortable") &&
    week.workouts.every(run => run.minutes >= (run.longer ? COMPLETION_LONG_MINUTES : SECOND_DAY_TARGET_MINUTES));
  if (late) {
    actions[0] = { ...evidence, choice: "resume" };
  } else if (bridge) {
    if (offerLighterWeek && shorterMinutes !== null) {
      actions.push({ ...evidence, choice: "start_bridge_familiar", familiarMinutes: shorterMinutes });
    }
    for (const choice of ["build_bridge_easy", "build_bridge_long", "return_bridge_familiar", "repeat_bridge_long", "ease_bridge_easy", "ease_bridge_long"] as const) {
      actions.push({ ...evidence, choice });
    }
    const previousTarget = week.workouts.find((run) => run.day === block.secondDay);
    if (previousTarget && ["difficult", "travel_miss"].includes(byDate[previousTarget.date] ?? "")) {
      actions.push({ ...evidence, choice: "ease_second" });
    }
  } else {
    actions.push({ ...evidence, choice: "build" }, { ...evidence, choice: "ease" });
    if (block?.secondDay) {
      actions.push({ ...evidence, choice: "ease_second" }, { ...evidence, choice: "build_second_toward_30" });
    } else if (block?.reviewOtherDays) {
      for (const outing of week.workouts.filter((run) => !run.longer)) {
        actions.push({ ...evidence, choice: "build_second", secondDay: outing.day });
      }
    }
  }
  const offers = actions.map((action) => ({
    action,
    decision: block ? evaluateBaseBlockCheck(block, action, today) : evaluateBaseWeekCheck(opening, action, today),
  }));
  const options = offers.flatMap(({ action, decision }) => {
    if (decision.kind === "hold") return [];
    const datedWeek = decision.check.week.workouts;
    const next = datedWeek.find((run, index) => run.minutes !== week.workouts[index].minutes) ??
      datedWeek.find((run) => run.longer)!;
    return [{ action, next, week: decision.check.week }];
  });
  const extensions = options.filter((option) => option.action.choice === "build_second");
  const extension = extensions.find((option) => option.next.day === compareDay) ?? extensions[0];
  const steady = options.find((option) => option.action.choice === "repeat");
  const holdDecision = !late && bridge?.longCycle?.phase === "long"
    ? offers.find(({ action }) => action.choice === "return_bridge_familiar")!.decision
    : offers[0].decision;
  const towardTarget = options.find((option) => option.action.choice === "build_second_toward_30");
  const selectable = options.filter((option) => {
    if (option.action.choice === "build_second") return option === extension;
    if (option.action.choice === "build_second_toward_30") return compareTarget;
    return true;
  });
  const selected = late ? selectable[0] : selectable.find((option) => option.action.choice === choice);
  const missedDay = ordinaryTravelMiss(week, results);
  const easier = options.find(({ action }) => action.choice === "ease");
  const comfortableWeek = showOptions && options.length > 0 && results.every(({ outcome }) => outcome === "comfortable");
  const weeklyChoice = Boolean(late || extension || block?.secondDay || bridge);
  const secondRelief = options.find((option) => option.action.choice === "ease_second");
  const extendedOuting = week.workouts.find((outing) => outing.day === block?.secondDay);
  const extendedOutcome = extendedOuting && byDate[extendedOuting.date];
  const bridgeEasy = options.find(({ action }) => action.choice === "build_bridge_easy");
  const bridgeLong = options.find(({ action }) => action.choice === "build_bridge_long");
  const familiarNext = options.find(({ action }) => action.choice === "return_bridge_familiar");
  const repeatLong = options.find(({ action }) => action.choice === "repeat_bridge_long");
  function clearChoice() {
    setChoice("");
    setRepeat("");
  }
  const familiar = bridge?.longCycle?.familiarMinutes;
  const eligible = !pairedTestFlight && personal && block && savedRevision && familiar &&
    !threeDayAcceptanceHold(block, familiar, today);
  const readyForRace = eligible && !safetyHold && !Object.values(byDate).some(Boolean);
  if (!pairedTestFlight && readyForRace && compareRace) return <>
    <button type="button" onClick={() => setCompareRace(false)}>Back to base training</button>
    <ThreeDayCalendarProposal block={block} today={today} savedRevision={savedRevision} familiarLongMinutes={familiar} />
  </>;
  return (
    <section aria-label={block ? "Base week check-in" : "First base week check-in"}>
      <h2>{block ? "How did this base week feel?" : "How did your first base week feel?"}</h2>
      {readyForRace && <div className="first-base-form">
        {account?.futureGoal ? <>
          <p>Your longer and lighter weeks match the three-day opening.</p>
          <div className="goal-opening" role="group" aria-label="Three-day opening">
            {week.workouts.map(run => <span key={run.day}>
              <small>{dayName(run.day)}</small> <strong>{run.longer ? 60 : 30} min</strong>
            </span>)}
          </div>
        </> : <p>Your saved weeks include a comfortable hour and a lighter week. You can compare a marathon date or keep building your base.</p>}
        <button type="button" onClick={() => setCompareRace(true)}>Compare a marathon date</button>
      </div>}
      {block && !safetyHold && !Object.values(byDate).some(Boolean) && account?.futureGoal}
      {late && <p>The next week has already started. Review these outings to resume on your usual days. There’s nothing to make up.</p>}
      <fieldset>
        <legend>Your three outings</legend>
        {week.mode.kind === "run_walk" && <p>Run {week.mode.runSeconds} sec, walk {week.mode.walkSeconds} sec.
          If your breaks changed, the full outing still counts. Repeat your rhythm comfortably before adding time.</p>}
        {extendedOuting && !bridge && <p>
          How did the full {formatTrainingMinutes(extendedOuting.minutes)} minutes on {dayName(extendedOuting.day)} feel?
        </p>}
        {week.workouts.map(({ date, day, minutes, longer: isLonger }) => (
          <label key={date}>
            {showDate(date)} · {formatTrainingMinutes(minutes)} min{recorded?.has(date) && " · " + Math.round(recorded.get(date)!) + " min logged"}{isLonger && " · Longer outing"}{block?.secondDay === day && " · Extended outing"}
            <select
              disabled={assessments?.get(date) === "shortened" || assessments?.get(date) === "matched"}
              value={byDate[date] ?? ""}
              onChange={({ target }) => {
                setByDate({ ...answers, [date]: target.value as Outcome });
                clearChoice();
              }}
            >
              <option value="">{assessments?.get(date) === "matched" ? "Review the match above" : "Choose an outcome"}</option>
              {Object.entries(outcomes).filter(([value]) => value !== "changed_rhythm" || week.mode.kind === "run_walk")
                .filter(([value]) => assessments?.get(date) !== "as_planned" ||
                ["comfortable", "changed_rhythm", "difficult", "unknown"].includes(value)).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
        ))}
      </fieldset>
      <label>
        Any unusual pain or concerning symptoms affecting running?
        <select
          value={safety}
          onChange={({ target }) => {
            setSafety(target.value as typeof safety);
            clearChoice();
          }}
        >
          <option value="">Choose an answer</option>
          <option value="clear">No</option>
          <option value="concern">Yes</option>
          <option value="unknown">Unsure</option>
        </select>
      </label>
      {!pairedTestFlight && !late && block && bridge && !eligible && <ThreeDayOpeningComparison block={block}
        today={today} results={results} offerLighterWeek={Boolean(offerLighterWeek)}
        onShorterChange={minutes => {
          setShorterMinutes(minutes);
          clearChoice();
        }} />}
      {(safetyHold || (showOptions && options.length === 0)) && holdDecision.kind === "hold" && (
        <p role="status">{holdDecision.reason}</p>
      )}
      {showOptions && !options.length && onReviewRoutine && (
        <button type="button" onClick={onReviewRoutine}>
          Review my usual routine
        </button>
      )}
      {showOptions && !options.length && block && !onReviewRoutine && (
        <p>You can review your recent training in Runner profile on Home. Your saved week stays available here.</p>
      )}
      {showOptions && options.length > 0 && missedDay && !block?.secondDay && (
        <p>
          You missed {missedDay} for travel. There’s nothing to make up. On {dayName(longer.day)}, you can
          repeat {formatTrainingMinutes(longer.minutes)} minutes{easier && ` or return to your familiar ${formatTrainingMinutes(easier.next.minutes)}`}.
        </p>
      )}
      {comfortableWeek && block?.suggestEasierWeek && !block.reviewOtherDays && easier && (
        <p>
          You’ve increased your {dayName(longer.day)} outing three times. We suggest an easier week
          at {formatTrainingMinutes(easier.next.minutes)} minutes. You can also repeat {formatTrainingMinutes(longer.minutes)} minutes. Check in after
          that week to decide whether to add time again.
        </p>
      )}
      {showOptions && extension && steady && (
        <>
          <label>
            Compare adding time on
            <select value={extension.next.day} onChange={({ target }) => {
              setCompareDay(target.value as Weekday);
              clearChoice();
            }}>
              {extensions.map(({ next }) => (
                <option key={next.day} value={next.day}>{showDate(next.date)}</option>
              ))}
            </select>
          </label>
          <WeekComparison steady={steady.week} extended={extension.week} day={extension.next.day} comparePlanOpenings />
        </>
      )}
      {showOptions && towardTarget && steady && extendedOuting && (
        <>
          {!block?.secondDayTargetMinutes && (
            <div className="first-base-days">
              <label>
                <input type="checkbox" checked={optIn} onChange={(event) => {
                  setOptIn(event.target.checked);
                  clearChoice();
                }} />
                Work toward the three-day completion plan’s {SECOND_DAY_TARGET_MINUTES}-minute easy outing
              </label>
            </div>
          )}
          {compareTarget && (
            <>
              <p>
                Your target is {SECOND_DAY_TARGET_MINUTES} easy minutes on {dayName(extendedOuting.day)}.
                You can keep this outing at {formatTrainingMinutes(extendedOuting.minutes)} minutes or try {formatTrainingMinutes(towardTarget.next.minutes)}.
              </p>
              <WeekComparison steady={steady.week} extended={towardTarget.week} day={extendedOuting.day} />
            </>
          )}
        </>
      )}
      {comfortableWeek && extendedOuting && block?.suggestEasierSecondWeek && secondRelief &&
        extendedOuting.minutes < SECOND_DAY_TARGET_MINUTES && (
        <p>
          After three comfortable increases on {dayName(extendedOuting.day)}, try a lighter
          week at {formatTrainingMinutes(secondRelief.next.minutes)} minutes or repeat {formatTrainingMinutes(extendedOuting.minutes)}.
          Check in after that week before building toward 30 again.
        </p>
      )}
      {comfortableWeek && extendedOuting?.minutes === SECOND_DAY_TARGET_MINUTES && block?.secondDayTargetMinutes &&
        block.previousComfortableSecondPeak !== SECOND_DAY_TARGET_MINUTES && (
        <p>
          You’ve comfortably completed the three-day plan’s 30-minute easy outing on {dayName(extendedOuting.day)}.
          You can keep this week.
        </p>
      )}
      {comfortableWeek && bridgeEasy && (
        <p>
          We suggest building {dayName(bridgeEasy.next.day)} first so both easy outings feel familiar at 30 minutes.
          {bridgeLong && ` You can build your longer ${dayName(bridgeLong.next.day)} outing instead.`}
          {" "}Only the outing you choose changes.
        </p>
      )}
      {comfortableWeek && !bridgeEasy && bridgeLong && (
        <p>You can keep this week or build your longer {dayName(bridgeLong.next.day)} outing toward the draft opening.</p>
      )}
      {showOptions && familiarNext && (
        <p>
          Your next {dayName(familiarNext.next.day)} is the familiar {formatTrainingMinutes(familiarNext.next.minutes)}-minute outing.
          Check in after that week before choosing another longer outing.
        </p>
      )}
      {showOptions && repeatLong && (
        <p>You can repeat your comfortable {formatTrainingMinutes(repeatLong.next.minutes)}-minute {dayName(repeatLong.next.day)} on the next longer week.</p>
      )}
      {comfortableWeek && bridge?.suggestEasierWeek && !familiarNext && (
        <p>After three comfortable increases, hold this week’s durations or choose a lighter outing before building again.</p>
      )}
      {showOptions && bridge && options.filter(({ action }) => action.choice === "ease_bridge_easy" ||
        action.choice === "ease_bridge_long").map(({ action, next }) => {
        const run = week.workouts.find((outing) => outing.day === next.day)!;
        const outcome = byDate[run.date];
        const dayProgress = bridge.days.find((outing) => outing.day === next.day);
        let note = "";
        if (outcome === "travel_miss") note = `You missed ${dayName(run.day)} for travel.`;
        else if (outcome === "difficult") note = `The ${formatTrainingMinutes(run.minutes)}-minute outing on ${dayName(run.day)} felt unusually hard.`;
        else if (comfortableWeek && !bridge.suggestEasierWeek && dayProgress?.suggestEasierWeek) note = `After three comfortable increases on ${dayName(run.day)}, try a lighter week or hold.`;
        return note && <p key={action.choice}>{note} You can return to {formatTrainingMinutes(next.minutes)} minutes on that day.</p>;
      })}
      {showOptions && secondRelief && (extendedOutcome === "travel_miss" || extendedOutcome === "difficult") && (
        <p>
          {extendedOutcome === "travel_miss" ? "You missed the extended outing for travel." : "The extended outing felt unusually hard."}
          {" "}Try your familiar {formatTrainingMinutes(secondRelief.next.minutes)} minutes on {dayName(secondRelief.next.day)}.
          Your other outings keep their durations.
        </p>
      )}
      {late && showOptions && selected && <ul className="first-base-schedule" aria-label="Resume on these dates">
        {selected.week.workouts.map(run => <li key={run.date}>
          <time dateTime={run.date}>{showDate(run.date)}</time>
          <strong>{formatTrainingMinutes(run.minutes)} min</strong>
        </li>)}
      </ul>}
      {!late && showOptions && options.length > 0 && (
        <label>
          {weeklyChoice ? "Schedule for next week" : "Longer outing next week"}
          <select
            value={selected?.action.choice ?? ""}
            onChange={({ target }) => {
              setChoice(target.value as typeof choice);
              setRepeat("");
            }}
          >
            <option value="">{weeklyChoice ? "Choose a schedule" : "Choose a duration"}</option>
            {selectable.map(({ action, next, week: proposed }) => {
              let label = choiceLabels[action.choice];
              const priorPeak = action.choice === "build" ? block?.previousComfortablePeak
                : action.choice === "build_second_toward_30" ? block?.previousComfortableSecondPeak : null;
              if (priorPeak != null && next.minutes <= priorPeak) label = "Return to a previously comfortable duration";
              const description = weeklyChoice && action.choice === "repeat"
                ? `Keep this week · ${formatTrainingMinutes(proposed.totalMinutes)} min total`
                : `${dayName(next.day)} · ${formatTrainingMinutes(next.minutes)} min · ${label}`;
              return <option key={action.choice} value={action.choice}>{description}</option>;
            })}
          </select>
        </label>
      )}
      {showOptions && steady && selected && (selected.action.choice === "build_bridge_easy" || selected.action.choice === "build_bridge_long" || selected.action.choice === "repeat_bridge_long") && (
        <WeekComparison steady={steady.week} extended={selected.week} day={selected.next.day} />
      )}
      {showOptions && selected && (selected.action.choice === "build_bridge_long" || selected.action.choice === "repeat_bridge_long") && (
        <FollowingFamiliarWeek week={selected.week} minutes={bridge?.longCycle?.familiarMinutes ?? longer.minutes} />
      )}
      {showOptions && selected && (
        <label>
          {late
            ? "Have you kept running and could you comfortably repeat these outings now?"
            : weeklyChoice
            ? `Could you comfortably repeat this schedule of ${formatTrainingMinutes(selected.week.totalMinutes)} easy minutes?`
            : selected.action.choice === "build"
              ? `Could you comfortably repeat your completed week and try ${formatTrainingMinutes(selected.next.minutes)} minutes on ${dayName(longer.day)}?`
              : `Could you comfortably repeat ${formatTrainingMinutes(selected.next.minutes)} minutes on ${dayName(longer.day)} and your two usual outings?`}
          <select value={repeat} onChange={({ target }) => setRepeat(target.value)}>
            <option value="">Choose an answer</option>
            <option value="yes">Yes</option>
            <option value="no">No</option>
            <option value="unknown">Unsure</option>
          </select>
        </label>
      )}
      {selected && (repeat === "no" || repeat === "unknown") && (
        <p role="status">{late ? "Keep your saved week for now. Resume when these outings feel manageable." : "Choose a duration that feels manageable or keep your saved week and check back."}</p>
      )}
      <div className="first-base-actions">
        {showOptions && selected && repeat === "yes" && (
          <button type="button" className="first-base-primary" onClick={() => review(selected.action)}>
            Preview next week
          </button>
        )}
        <button type="button" onClick={cancel}>
          Back to saved week
        </button>
      </div>
    </section>
  );
}

export function BaseWeekFollowUpSchedule({ block, today, savedRevision }: { block: BaseBlockState; today: DateOnly; savedRevision?: number }) {
  const { reviewedWeek: opening, lastCheck: check } = block;
  const { workouts, totalMinutes, mode } = check.week;
  const longer = opening.workouts.find((outing) => outing.longer)!;
  const approvedLonger = workouts.find((outing) => outing.longer)!;
  const day = dayName(longer.day);
  const outcome = check.action.results.find(({ date }) => date === longer.date)!.outcome;
  const missedDay = ordinaryTravelMiss(opening, check.action.results);
  const priorTotal = opening.workouts.reduce((sum, outing) => sum + outing.minutes, 0);
  const targetOuting = !block.completionBridge && block.secondDayTargetMinutes && workouts.find((outing) => outing.day === block.secondDay);
  let reason = "You chose to repeat the same three easy outings.";
  if (check.action.choice === "resume") {
    reason = "You chose fresh dates for your three outings. Check in again after this week before building.";
  } else if (check.action.choice === "start_bridge_familiar") {
    reason = `Your lighter ${day} is ${formatTrainingMinutes(approvedLonger.minutes)} minutes. Check in after all three outings to confirm how the lighter week felt.`;
  } else if (check.action.choice === "build_second") {
    const day = dayName(check.action.secondDay!);
    reason = `You chose to add two easy minutes on ${day}. Check in after this week to report how the extra time felt.`;
  } else if (check.action.choice === "build_second_toward_30") {
    const changed = workouts.find((run) => run.day === block.secondDay)!;
    reason = `You chose ${formatTrainingMinutes(changed.minutes)} easy minutes on ${dayName(changed.day)} toward the completion plan’s 30-minute outing. Check in after that week.`;
  } else if (check.action.choice === "ease_second") {
    const changed = workouts.find((run, i) => opening.workouts[i].minutes !== run.minutes)!;
    reason = `Your next ${dayName(changed.day)} returns to ${formatTrainingMinutes(changed.minutes)} easy minutes. The other two days keep their durations.`;
  } else if (check.action.choice === "build_bridge_easy" || check.action.choice === "ease_bridge_easy") {
    const chosen = workouts.find((run) => run.day === block.completionBridge?.easyDay)!;
    reason = `You chose ${formatTrainingMinutes(chosen.minutes)} easy minutes on ${dayName(chosen.day)}. The other two outings keep their durations.`;
  } else if (check.action.choice === "build_bridge_long" || check.action.choice === "repeat_bridge_long") {
    reason = `Your longer ${day} is scheduled for ${formatTrainingMinutes(approvedLonger.minutes)} easy minutes. Check in afterward to confirm how it felt.`;
  } else if (check.action.choice === "return_bridge_familiar" || check.action.choice === "ease_bridge_long") {
    reason = `This is your familiar week. Your ${day} is ${formatTrainingMinutes(approvedLonger.minutes)} easy minutes.`;
  } else if (outcome === "travel_miss") {
    reason = `You missed ${day} for travel. Your next ${day} is ${formatTrainingMinutes(approvedLonger.minutes)} easy minutes.`;
  } else if (outcome === "difficult") {
    reason = `The longer outing felt unusually hard. Your next ${day} is ${formatTrainingMinutes(approvedLonger.minutes)} easy minutes.`;
  } else if (check.action.choice === "ease") {
    reason = `You chose your familiar ${formatTrainingMinutes(approvedLonger.minutes)} minutes on ${day}. Both other outings keep their usual durations.`;
  } else if (check.action.choice === "build") {
    reason = approvedLonger.minutes <= block.previousComfortablePeak
      ? `All three outings felt comfortable. Your next ${day} returns to a familiar ${formatTrainingMinutes(approvedLonger.minutes)} minutes.`
      : `All three outings felt comfortable. This adds two easy minutes on ${day}.`;
  }
  return (
    <>
      {missedDay && (
        <p>{missedDay} stays recorded as missed for travel. There’s nothing to make up next week.</p>
      )}
      <p>{reason}</p>
      {check.action.choice === "return_bridge_familiar" && (outcome === "difficult" || outcome === "travel_miss") && (
        <p>
          {outcome === "travel_miss"
            ? `You reported missing ${showDate(longer.date)} for travel.`
            : `You reported that ${showDate(longer.date)} felt unusually hard.`}
          {" "}Check in after this familiar week before repeating a longer outing.
        </p>
      )}
      {targetOuting && check.action.choice !== "build_second_toward_30" && (
        <p>
          Your target is {block.secondDayTargetMinutes} easy minutes on {dayName(targetOuting.day)}.
          This week schedules {formatTrainingMinutes(targetOuting.minutes)} minutes on that day.
        </p>
      )}
      <ul className="first-base-schedule" aria-label="Your next three outings">
        {workouts.map(({ date, day, minutes, longer: isLonger }) => {
          const previous = opening.workouts.find((outing) => outing.day === day)!.minutes;
          return (
            <li key={date}>
              <span>
                <time dateTime={date}>{showDate(date)}</time>
                {isLonger && <small>Chosen longer day</small>}
                {block.secondDay === day && <small>Extended outing</small>}
              </span>
              <span>
                <strong>{formatTrainingMinutes(minutes)} min</strong>
                <small>{previous === minutes ? "Same duration" : `Previously ${formatTrainingMinutes(previous)} min`}</small>
              </span>
            </li>
          );
        })}
      </ul>
      <p>
        <strong>{formatTrainingMinutes(totalMinutes)} minutes this week</strong> · Previous week planned {formatTrainingMinutes(priorTotal)} minutes.
      </p>
      <p>{runningApproach(mode)}</p>
      {(check.action.choice === "build_bridge_long" || check.action.choice === "repeat_bridge_long") && block.completionBridge?.longCycle && (
        <FollowingFamiliarWeek week={check.week} minutes={block.completionBridge.longCycle.familiarMinutes} />
      )}
      {!pairedTestFlight && block.completionBridge && (
        <details>
          <summary>Compare with the three-day opening</summary>
          <ThreeDayOpeningComparison block={block} today={today} savedRevision={savedRevision} />
        </details>
      )}
      <details>
        <summary>Your reported outings</summary>
        {check.action.results.map(({ date, outcome }) => (
          <p key={date}>
            <time dateTime={date}>{showDate(date)}</time> · {outcomes[outcome]}
          </p>
        ))}
      </details>
      <MinutesAndMiles unit="minutes" outings={workouts.map(({ date, minutes }) => ({ date, amount: minutes }))} />
    </>
  );
}
