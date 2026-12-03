import { useState } from "react";
import { evaluateBaseBlockCheck, SECOND_DAY_TARGET_MINUTES, type BaseBlockState } from "../domain/training/baseBlock";
import {
  evaluateBaseWeekCheck,
  type BaseWeekOpening,
  type BaseWeekCheckAction,
  type SavedBaseWeekCheck,
} from "../domain/training/baseWeekCheck";
import type { DateOnly } from "../domain/training/dates";
import type { Weekday } from "../domain/training/types";
import BasePlanOpeningComparison from "./BasePlanOpeningComparison";
import MinutesAndMiles from "./MinutesAndMiles";

type Outcome = BaseWeekCheckAction["results"][number]["outcome"];
const outcomes: Record<Outcome, string> = {
  comfortable: "Completed comfortably",
  difficult: "Completed, but felt unusually hard",
  partial: "Did part of the outing",
  travel_miss: "Missed for travel",
  missed: "Missed for another reason",
  unknown: "Unsure",
};
const choiceLabels: Record<BaseWeekCheckAction["choice"], string> = {
  repeat: "Repeat this week’s duration",
  build: "Add two easy minutes",
  ease: "Return to your familiar duration",
  build_second: "Add two easy minutes",
  ease_second: "Return to a familiar duration",
  build_second_toward_30: "Work toward the 30-minute easy outing",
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
              <td>{run.minutes} min</td>
              <td>{run.day === day ? <strong>{updated.minutes} min</strong> : `${run.minutes} min`}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row">Weekly total</th>
            <td>{steady.totalMinutes} min</td>
            <td>{extended.totalMinutes} min</td>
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

interface CheckFormProps {
  opening: BaseWeekOpening;
  block?: BaseBlockState;
  today: DateOnly;
  review(action: BaseWeekCheckAction): void;
  cancel(): void;
  onReviewRoutine?: () => void;
}

export function BaseWeekCheckForm({ opening, block, today, review, cancel, onReviewRoutine }: CheckFormProps) {
  const [byDate, setByDate] = useState<Partial<Record<DateOnly, Outcome>>>({});
  const [safety, setSafety] = useState<BaseWeekCheckAction["safety"] | "">("");
  const [choice, setChoice] = useState<BaseWeekCheckAction["choice"] | "">("");
  const [repeat, setRepeat] = useState("");
  const [compareDay, setCompareDay] = useState<Weekday>();
  const [optIn, setOptIn] = useState(false);
  const compareTarget = Boolean(block?.secondDayTargetMinutes) || optIn;
  const week = block?.week ?? opening;
  const longer = week.workouts.find((outing) => outing.longer)!;
  const results = week.workouts.map(({ date }) => ({ date, outcome: byDate[date] ?? "unknown" }));
  const safetyHold = safety === "concern" || safety === "unknown";
  const answered = week.workouts.every(({ date }) => Boolean(byDate[date]));
  const showOptions = answered && safety === "clear";
  // Ask about repeatability only after a runner sees and chooses a supported schedule.
  const evidence: Omit<BaseWeekCheckAction, "choice"> = { results, safety: safety || "unknown", repeatable: true };
  const actions: BaseWeekCheckAction[] = [
    { ...evidence, choice: "repeat" },
    { ...evidence, choice: "build" },
    { ...evidence, choice: "ease" },
  ];
  if (block?.secondDay) {
    actions.push({ ...evidence, choice: "ease_second" }, { ...evidence, choice: "build_second_toward_30" });
  } else if (block?.reviewOtherDays) {
    for (const outing of week.workouts.filter((run) => !run.longer)) {
      actions.push({ ...evidence, choice: "build_second", secondDay: outing.day });
    }
  }
  const offers = actions.map((action) => ({
    action,
    decision: block ? evaluateBaseBlockCheck(block, action, today) : evaluateBaseWeekCheck(opening, action, today),
  }));
  const options = offers.flatMap(({ action, decision }) => {
    if (decision.kind === "hold") return [];
    const targetDay = action.choice === "build_second" ? action.secondDay
      : action.choice === "ease_second" || action.choice === "build_second_toward_30" ? block?.secondDay : longer.day;
    const next = decision.check.week.workouts.find((outing) => outing.day === targetDay)!;
    return [{ action, next, week: decision.check.week }];
  });
  const extensions = options.filter((option) => option.action.choice === "build_second");
  const extension = extensions.find((option) => option.next.day === compareDay) ?? extensions[0];
  const steady = options.find((option) => option.action.choice === "repeat");
  const towardTarget = options.find((option) => option.action.choice === "build_second_toward_30");
  const selectable = options.filter((option) => {
    if (option.action.choice === "build_second") return option === extension;
    if (option.action.choice === "build_second_toward_30") return compareTarget;
    return true;
  });
  const selected = selectable.find((option) => option.action.choice === choice);
  const missedDay = ordinaryTravelMiss(week, results);
  const easier = options.find(({ action }) => action.choice === "ease");
  const comfortableWeek = showOptions && options.length > 0 && results.every(({ outcome }) => outcome === "comfortable");
  const weeklyChoice = Boolean(extension || block?.secondDay);
  const secondRelief = options.find((option) => option.action.choice === "ease_second");
  const extendedOuting = week.workouts.find((outing) => outing.day === block?.secondDay);
  const extendedOutcome = extendedOuting && byDate[extendedOuting.date];
  function clearChoice() {
    setChoice("");
    setRepeat("");
  }
  return (
    <section aria-label={block ? "Base week check-in" : "First base week check-in"}>
      <h2>{block ? "How did this base week feel?" : "How did your first base week feel?"}</h2>
      <fieldset>
        <legend>Your three outings</legend>
        {extendedOuting && <p>
          How did the full {extendedOuting.minutes} minutes on {dayName(extendedOuting.day)} feel?
        </p>}
        {week.workouts.map(({ date, day, minutes, longer: isLonger }) => (
          <label key={date}>
            {showDate(date)} · {minutes} min{isLonger && " · Longer outing"}{block?.secondDay === day && " · Extended outing"}
            <select
              value={byDate[date] ?? ""}
              onChange={({ target }) => {
                setByDate({ ...byDate, [date]: target.value as Outcome });
                clearChoice();
              }}
            >
              <option value="">Choose an outcome</option>
              {Object.entries(outcomes).map(([value, label]) => (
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
      {(safetyHold || (showOptions && options.length === 0)) && offers[0].decision.kind === "hold" && (
        <p role="status">{offers[0].decision.reason}</p>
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
          repeat {longer.minutes} minutes{easier && ` or return to your familiar ${easier.next.minutes}`}.
        </p>
      )}
      {comfortableWeek && block?.suggestEasierWeek && !block.reviewOtherDays && easier && (
        <p>
          You’ve increased your {dayName(longer.day)} outing three times. We suggest an easier week
          at {easier.next.minutes} minutes. You can also repeat {longer.minutes} minutes. Check in after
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
                You can keep this outing at {extendedOuting.minutes} minutes or try {towardTarget.next.minutes}.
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
          week at {secondRelief.next.minutes} minutes or repeat {extendedOuting.minutes}.
          Check in after that week before building toward 30 again.
        </p>
      )}
      {comfortableWeek && extendedOuting?.minutes === SECOND_DAY_TARGET_MINUTES && block?.secondDayTargetMinutes && (
        <p>
          You’ve comfortably completed the three-day plan’s 30-minute easy outing on {dayName(extendedOuting.day)}.
          You can keep this week. The opening also calls for another 30-minute outing and a familiar longer day.
        </p>
      )}
      {showOptions && secondRelief && (extendedOutcome === "travel_miss" || extendedOutcome === "difficult") && (
        <p>
          {extendedOutcome === "travel_miss" ? "You missed the extended outing for travel." : "The extended outing felt unusually hard."}
          {" "}Try your familiar {secondRelief.next.minutes} minutes on {dayName(secondRelief.next.day)}.
          Your other outings keep their durations.
        </p>
      )}
      {showOptions && options.length > 0 && (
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
                ? `Keep this week · ${proposed.totalMinutes} min total`
                : `${dayName(next.day)} · ${next.minutes} min · ${label}`;
              return <option key={action.choice} value={action.choice}>{description}</option>;
            })}
          </select>
        </label>
      )}
      {showOptions && selected && (
        <label>
          {weeklyChoice
            ? `Could you comfortably repeat this schedule of ${selected.week.totalMinutes} easy minutes?`
            : selected.action.choice === "build"
              ? `Could you comfortably repeat your completed week and try ${selected.next.minutes} minutes on ${dayName(longer.day)}?`
              : `Could you comfortably repeat ${selected.next.minutes} minutes on ${dayName(longer.day)} and your two usual outings?`}
          <select value={repeat} onChange={({ target }) => setRepeat(target.value)}>
            <option value="">Choose an answer</option>
            <option value="yes">Yes</option>
            <option value="no">No</option>
            <option value="unknown">Unsure</option>
          </select>
        </label>
      )}
      {selected && (repeat === "no" || repeat === "unknown") && (
        <p role="status">Choose a duration that feels manageable or keep your saved week and check back.</p>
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

export function BaseWeekFollowUpSchedule({ block }: { block: BaseBlockState }) {
  const { reviewedWeek: opening, lastCheck: check } = block;
  const { workouts, totalMinutes, mode } = check.week;
  const longer = opening.workouts.find((outing) => outing.longer)!;
  const approvedLonger = workouts.find((outing) => outing.longer)!;
  const day = dayName(longer.day);
  const outcome = check.action.results.find(({ date }) => date === longer.date)!.outcome;
  const missedDay = ordinaryTravelMiss(opening, check.action.results);
  const priorTotal = opening.workouts.reduce((sum, outing) => sum + outing.minutes, 0);
  const targetOuting = block.secondDayTargetMinutes && workouts.find((outing) => outing.day === block.secondDay);
  let reason = "You chose to repeat the same three easy outings.";
  if (check.action.choice === "build_second") {
    const day = dayName(check.action.secondDay!);
    reason = `You chose to add two easy minutes on ${day}. Check in after this week to report how the extra time felt.`;
  } else if (check.action.choice === "build_second_toward_30") {
    const changed = workouts.find((run) => run.day === block.secondDay)!;
    reason = `You chose ${changed.minutes} easy minutes on ${dayName(changed.day)} toward the completion plan’s 30-minute outing. Check in after that week.`;
  } else if (check.action.choice === "ease_second") {
    const changed = workouts.find((run, i) => opening.workouts[i].minutes !== run.minutes)!;
    reason = `Your next ${dayName(changed.day)} returns to ${changed.minutes} easy minutes. The other two days keep their durations.`;
  } else if (outcome === "travel_miss") {
    reason = `You missed ${day} for travel. Your next ${day} is ${approvedLonger.minutes} easy minutes.`;
  } else if (outcome === "difficult") {
    reason = `The longer outing felt unusually hard. Your next ${day} is ${approvedLonger.minutes} easy minutes.`;
  } else if (check.action.choice === "ease") {
    reason = `You chose your familiar ${approvedLonger.minutes} minutes on ${day}. Both other outings keep their usual durations.`;
  } else if (check.action.choice === "build") {
    reason = approvedLonger.minutes <= block.previousComfortablePeak
      ? `All three outings felt comfortable. Your next ${day} returns to a familiar ${approvedLonger.minutes} minutes.`
      : `All three outings felt comfortable. This adds two easy minutes on ${day}.`;
  }
  return (
    <>
      {missedDay && (
        <p>{missedDay} stays recorded as missed for travel. There’s nothing to make up next week.</p>
      )}
      <p>{reason}</p>
      {targetOuting && check.action.choice !== "build_second_toward_30" && (
        <p>
          Your target is {block.secondDayTargetMinutes} easy minutes on {dayName(targetOuting.day)}.
          This week schedules {targetOuting.minutes} minutes on that day.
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
                <strong>{minutes} min</strong>
                <small>{previous === minutes ? "Same duration" : `Previously ${previous} min`}</small>
              </span>
            </li>
          );
        })}
      </ul>
      <p>
        <strong>{totalMinutes} minutes this week</strong> · Previous week planned {priorTotal} minutes.
      </p>
      <p>{runningApproach(mode)}</p>
      <details>
        <summary>Your reported outings</summary>
        {check.action.results.map(({ date, outcome }) => (
          <p key={date}>
            <time dateTime={date}>{showDate(date)}</time> · {outcomes[outcome]}
          </p>
        ))}
      </details>
      <MinutesAndMiles />
    </>
  );
}
