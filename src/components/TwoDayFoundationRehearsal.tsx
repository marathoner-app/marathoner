import WeekTargetChanges from "./WeekTargetChanges";
import { useTrainingCheck } from "./trainingCheckContext";
import { useState, type FormEvent } from "react";
import type { DateOnly } from "../domain/training/dates";
import {
  describeTwoDayRhythm,
  evaluateTwoDayFoundation,
  type SavedTwoDayFoundation,
  type TwoDayFoundationAction,
} from "../domain/training/twoDayFoundation";
import type { Weekday } from "../domain/training/types";
import type { TwoDayFoundationClient } from "../services/twoDayFoundationClient";
import ReviewedWeekRehearsal from "./ReviewedWeekRehearsal";

const days: Record<Weekday, string> = {
  monday: "Monday",
  tuesday: "Tuesday",
  wednesday: "Wednesday",
  thursday: "Thursday",
  friday: "Friday",
  saturday: "Saturday",
  sunday: "Sunday",
};
const baselines = {
  current: "Recently, at my current level",
  before_break: "Before a break from running",
  unknown: "I’m unsure",
};
const rhythms = {
  continuous: "I run continuously",
  walk_as_needed: "I take walk breaks when I want them",
  intervals: "I use regular run/walk intervals",
};
const outcomes = {
  completed: "Completed as planned",
  partial: "Shortened",
  skipped: "Missed this outing",
  unknown: "Unsure",
};
const safetyAnswers = { clear: "No", concern: "Yes", unknown: "Unsure" };
const repeatAnswers = { yes: "Yes", no: "No", unknown: "Unsure" };
const dates = new Intl.DateTimeFormat("en-US", {
  weekday: "long",
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});
const showDate = (date: DateOnly) => dates.format(new Date(date + "T00:00:00Z"));

function Options({ name, label, choices, initial = "" }: { initial?: string; name: string; label: string; choices: Record<string, string> }) {
  const direct = useTrainingCheck();
  if (direct && (name === "repeatable" || name === "safety")) {
    return <fieldset className="check-answer"><legend>{label}</legend>
      <div>{Object.entries(choices).map(([value, text]) => <label key={value}>
        <input type="radio" name={name} value={value} required />{text}
      </label>)}</div>
    </fieldset>;
  }
  return (
    <label>
      {label}
      <select name={name} defaultValue={initial} required>
        <option value="">Choose an answer</option>
        {Object.entries(choices).map(([key, value]) => (
          <option value={key} key={key}>
            {value}
          </option>
        ))}
      </select>
    </label>
  );
}

function DurationField({ name, label, max, accessibleLabel }: { name: string; label: string; max?: number; accessibleLabel?: string }) {
  return (
    <label>
      {label}
      <input
        type="number"
        aria-label={accessibleLabel}
        name={name}
        inputMode="numeric"
        min="1"
        step="1"
        max={max}
        defaultValue={max}
        required
      />
    </label>
  );
}

function selected<K extends string>(data: FormData, key: string, choices: Record<K, string>) {
  return (Object.keys(choices) as K[]).find((value) => value === data.get(key));
}

function Schedule({ plan }: { plan: SavedTwoDayFoundation }) {
  const { rhythm, workouts } = plan.week;
  return (
    <>
      <ul className="first-base-schedule" aria-label="Planned outings">
        {workouts.map(({ date, minutes }) => (
          <li key={date}>
            <time dateTime={date}>{showDate(date)}</time>
            <strong>{minutes} min</strong>
          </li>
        ))}
      </ul>
      <p>
        <strong>{workouts.reduce((total, outing) => total + outing.minutes, 0)} minutes this week</strong>
      </p>
      <p>{describeTwoDayRhythm(rhythm)}</p>
    </>
  );
}

function WeekForm({
  saved,
  review,
  cancel,
  onEdit,
}: {
  saved: SavedTwoDayFoundation | null;
  review: (action: TwoDayFoundationAction) => void;
  cancel: () => void;
  onEdit: () => void;
}) {
  const evidence = useTrainingCheck();
  const [intervals, setIntervals] = useState(false);
  const [shorter, setShorter] = useState(false);
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const answer = selected(data, "repeatable", repeatAnswers);
    const common = {
      repeatable: answer === "yes" ? true : answer === "no" ? false : null,
      safety: selected(data, "safety", safetyAnswers) ?? "unknown",
    };
    if (saved) {
      const results = saved.week.workouts.map(({ date }) => ({
        date,
        status: data.get(date) === "changed_rhythm" ? "changed_rhythm" as const : selected(data, date, outcomes) ?? "unknown",
      }));
      const shorterOutings = saved.week.workouts.map(({ day }) => ({
        day,
        minutes: Number(data.get(day)),
      }));
      review({
        kind: "check",
        results,
        ...(shorter && { shorterOutings }),
        ...common,
      });
      return;
    }
    const outings = ["First", "Second"].flatMap((key) => {
      const day = selected(data, key + "Day", days);
      return day ? [{ day, minutes: Number(data.get(key + "Minutes")) }] : [];
    });
    const kind = selected(data, "rhythm", rhythms);
    if (!kind) return;
    const rhythm =
      kind === "intervals"
        ? {
            kind,
            runSeconds: Number(data.get("run")),
            walkSeconds: Number(data.get("walk")),
          }
        : { kind };
    review({
      kind: "start",
      outings,
      rhythm,
      baseline: selected(data, "baseline", baselines) ?? "unknown",
      ...common,
    });
  }
  return (
    <form
      className="first-base-form"
      onSubmit={submit}
      onChange={(event) => {
        onEdit();
        const { name, value } = event.target as HTMLInputElement | HTMLSelectElement;
        if (name === "rhythm") setIntervals(value === "intervals");
        if (name === "repeatable" || name === "safety") return;
        const repeat = event.currentTarget.elements.namedItem("repeatable");
        if (repeat instanceof HTMLSelectElement) repeat.value = "";
        else event.currentTarget.querySelectorAll<HTMLInputElement>('input[name="repeatable"]').forEach(option => { option.checked = false; });
      }}
    >
      <h2>{saved ? "How did the two runs go?" : "Your two-run week"}</h2>
      {saved ? (
        <>
          <fieldset>
            <legend>Your last two outings</legend>
            <p>{describeTwoDayRhythm(saved.week.rhythm)}</p>
            <p>
              Include runs you did without a watch. Count an outing as completed if you did its planned
              minutes.
            </p>
            {saved.week.workouts.map(({ date, minutes }) => {
              const logged = evidence?.linkedMinutes.get(date);
              const assessment = evidence?.assessments?.get(date);
              if (saved.week.rhythm.kind === "intervals" && assessment === "as_planned") {
                return <Options key={date} name={date} label={showDate(date) + " · " + minutes + " min"}
                  initial="completed" choices={{ completed: outcomes.completed, changed_rhythm: "Completed with different walk breaks" }} />;
              }
              if (assessment) {
                const status = assessment === "matched" ? "unknown" : assessment === "shortened" ? "partial" : "completed";
                return <p key={date}>{showDate(date)} · {assessment === "matched" ? "Review the match above" : outcomes[status]}
                  <input type="hidden" name={date} value={status} />
                </p>;
              }
              const completed = logged !== undefined && logged >= minutes;
              const answer = <Options name={date} initial={completed ? "completed" : ""}
                label={showDate(date) + " · " + minutes + " min"} choices={saved.week.rhythm.kind === "intervals"
                  ? { ...outcomes, changed_rhythm: "Completed with different walk breaks" } : outcomes} />;
              return completed ? <details key={date}>
                <summary>{showDate(date)} · {Math.round(logged)} min logged · Edit</summary>
                {answer}
              </details> : <div key={date}>
                {evidence && <p>{logged === undefined ? "No linked run for " + showDate(date) + ". Did you get out that day?" : Math.round(logged) + " min logged."}</p>}
                {answer}
              </div>;
            })}
          </fieldset>
          <label>
            <span>
              <input
                type="checkbox"
                name="shorter"
                checked={shorter}
                onChange={(event) => setShorter(event.target.checked)}
              />{" "}
              Choose shorter outings
            </span>
          </label>
          {shorter && (
            <fieldset>
              <legend>Comfortable minutes for next week</legend>
              <p>Shorten either outing or both. Your usual days and walk breaks carry forward.</p>
              {saved.week.workouts.map(({ day, minutes }) => (
                <DurationField key={day} name={day} label={days[day] + " minutes"} max={minutes} />
              ))}
            </fieldset>
          )}
        </>
      ) : (
        <>
          <p>{evidence?.days.length === 2
            ? "Start with two familiar outings on the days you chose."
            : "Start with two easy outings you already do."} Include walk breaks in your minutes.</p>
          {["First", "Second"].map((key, index) => (
            <div key={key} className="first-base-grid">
              <Options name={key + "Day"} label={key + " outing day"} choices={days}
                initial={evidence?.days.length === 2 ? evidence.days[index] : ""} />
              <DurationField name={key + "Minutes"} label="Minutes" accessibleLabel={key + " outing minutes"} />
            </div>
          ))}
          <Options name="baseline" label="When did these outings feel comfortable?" choices={baselines} />
          <Options name="rhythm" label="How do you usually run?" choices={rhythms} />
          {intervals && (
            <div className="first-base-grid">
              <DurationField name="run" label="Run interval (seconds)" />
              <DurationField name="walk" label="Walk interval (seconds)" />
            </div>
          )}
        </>
      )}
      <Options
        name="repeatable"
        label={
          shorter
            ? "Could you comfortably repeat both outings at these shorter durations now?"
            : "Could you comfortably repeat both outings now?"
        }
        choices={repeatAnswers}
      />
      <Options
        name="safety"
        label="Any unusual pain or concerning symptoms affecting running?"
        choices={safetyAnswers}
      />
      <div className="first-base-actions">
        <button type="submit" className="first-base-primary">
          {saved ? "Preview next week" : "Preview my week"}
        </button>
        {saved && (
          <button type="button" onClick={cancel}>
            Back to saved week
          </button>
        )}
      </div>
    </form>
  );
}

interface Props {
  today: DateOnly;
  client: TwoDayFoundationClient;
}

export default function TwoDayFoundationRehearsal({ today, client }: Props) {
  return (
    <ReviewedWeekRehearsal
      today={today}
      client={client}
      evaluate={evaluateTwoDayFoundation}
      label="Two-day running routine"
      previewLabel="Two-run week preview"
      savedLabel="Saved two-run week"
      previewTitle={(_plan, saved) =>
        saved ? "Your next two-run week" : "Your first two-run week"
      }
      savedTitle={() => "Your saved two-run week"}
      form={(props) => <WeekForm {...props} />}
      nextWeekLabel="Accept next week"
      changes={(before, after) => <WeekTargetChanges before={before.week.workouts} after={after.week.workouts} />}
        summary={(plan, preview) => (
        <>
          {preview && plan.lastCompletedCount !== null && (
            <p>
              {plan.lastCompletedCount} of 2 outings completed{plan.week.rhythm.kind === "intervals" ? "" : " as planned"}. Here are the next dates
              for your routine.
            </p>
          )}
          <Schedule plan={plan} />
          {!preview && plan.lastCompletedCount !== null && (
            <p>Last check-in · {plan.lastCompletedCount} of 2 outings completed{plan.week.rhythm.kind === "intervals" ? "" : " as planned"}.</p>
          )}
        </>
      )}
      nextCheck={(plan) => {
        const date = plan.week.workouts[1].date;
        return { date, notice: `Check in here on ${showDate(date)} after your second outing.` };
      }}
    />
  );
}
