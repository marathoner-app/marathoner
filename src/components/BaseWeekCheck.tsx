import { useState } from "react";
import { evaluateBaseBlockCheck, type BaseBlockState } from "../domain/training/baseBlock";
import {
  evaluateBaseWeekCheck,
  type BaseWeekOpening,
  type BaseWeekCheckAction,
} from "../domain/training/baseWeekCheck";
import type { DateOnly } from "../domain/training/dates";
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
const choices = ["repeat", "build", "ease"] as const;
const choiceLabels: Record<BaseWeekCheckAction["choice"], string> = {
  repeat: "Repeat this week’s duration",
  build: "Add two easy minutes",
  ease: "Return to your familiar duration",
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
  const week = block?.week ?? opening;
  const longer = week.workouts.find((outing) => outing.longer)!;
  const results = week.workouts.map(({ date }) => ({ date, outcome: byDate[date] ?? "unknown" }));
  const safetyHold = safety === "concern" || safety === "unknown";
  const answered = week.workouts.every(({ date }) => Boolean(byDate[date]));
  const showOptions = answered && safety === "clear";
  // Ask about repeatability only after a runner sees and chooses a supported schedule.
  const offers = choices.map((choice) => {
    const action: BaseWeekCheckAction = { choice, results, safety: safety || "unknown", repeatable: true };
    const decision = block
      ? evaluateBaseBlockCheck(block, action, today)
      : evaluateBaseWeekCheck(opening, action, today);
    return { action, decision };
  });
  const options = offers.flatMap(({ action, decision }) => {
    if (decision.kind === "hold") return [];
    const next = decision.check.week.workouts.find((outing) => outing.longer)!;
    return [{ action, minutes: next.minutes }];
  });
  const selected = options.find((option) => option.action.choice === choice);
  const missedDay = ordinaryTravelMiss(week, results);
  const easier = options.find(({ action }) => action.choice === "ease");
  const comfortableWeek = showOptions && options.length > 0 && results.every(({ outcome }) => outcome === "comfortable");
  const otherDays = week.workouts
    .filter((run) => !run.longer)
    .map((run) => `${dayName(run.day)} (${run.minutes} min)`)
    .join(" or ");
  function clearChoice() {
    setChoice("");
    setRepeat("");
  }
  return (
    <section aria-label={block ? "Base week check-in" : "First base week check-in"}>
      <h2>{block ? "How did this base week feel?" : "How did your first base week feel?"}</h2>
      <fieldset>
        <legend>Your three outings</legend>
        {week.workouts.map(({ date, minutes, longer: isLonger }) => (
          <label key={date}>
            {showDate(date)} · {minutes} min{isLonger && " · Longer outing"}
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
      {showOptions && options.length > 0 && missedDay && (
        <p>
          You missed {missedDay} for travel. There’s nothing to make up. On {dayName(longer.day)}, you can
          repeat {longer.minutes} minutes{easier && ` or return to your familiar ${easier.minutes}`}.
        </p>
      )}
      {comfortableWeek && block?.suggestEasierWeek && !block.reviewOtherDays && easier && (
        <p>
          You’ve increased your {dayName(longer.day)} outing three times. We suggest an easier week
          at {easier.minutes} minutes. You can also repeat {longer.minutes} minutes. Check in after
          that week to decide whether to add time again.
        </p>
      )}
      {comfortableWeek && block?.reviewOtherDays && (
        <p>
          You can keep {dayName(longer.day)} at {longer.minutes} minutes. For the next step, consider
          whether {otherDays} has room for a longer outing.
        </p>
      )}
      {showOptions && options.length > 0 && (
        <label>
          Longer outing next week
          <select
            value={selected?.action.choice ?? ""}
            onChange={({ target }) => {
              setChoice(target.value as typeof choice);
              setRepeat("");
            }}
          >
            <option value="">Choose a duration</option>
            {options.map(({ action, minutes }) => (
              <option key={action.choice} value={action.choice}>
                {dayName(longer.day)} · {minutes} min · {action.choice === "build" && block && minutes <= block.previousComfortablePeak
                  ? "Return to a previously comfortable duration"
                  : choiceLabels[action.choice]}
              </option>
            ))}
          </select>
        </label>
      )}
      {showOptions && selected && (
        <label>
          {selected.action.choice === "build"
            ? `Could you comfortably repeat your completed week and try ${selected.minutes} minutes on ${dayName(longer.day)}?`
            : `Could you comfortably repeat ${selected.minutes} minutes on ${dayName(longer.day)} and your two usual outings?`}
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
  let reason = "You chose to repeat the same three easy outings.";
  if (outcome === "travel_miss") {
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
      <ul className="first-base-schedule" aria-label="Your next three outings">
        {workouts.map(({ date, day, minutes, longer: isLonger }) => {
          const previous = opening.workouts.find((outing) => outing.day === day)!.minutes;
          return (
            <li key={date}>
              <span>
                <time dateTime={date}>{showDate(date)}</time>
                {isLonger && <small>Chosen longer day</small>}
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
      <p>
        {mode.kind === "run_walk"
          ? `Keep your intervals of ${mode.runSeconds} seconds running and ${mode.walkSeconds} seconds walking.`
          : "Run at an easy effort."}
      </p>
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
