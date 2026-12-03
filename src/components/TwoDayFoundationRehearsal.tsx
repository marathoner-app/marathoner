import { useEffect, useRef, useState, type FormEvent } from "react";
import type { DateOnly } from "../domain/training/dates";
import {
  evaluateTwoDayFoundation,
  type SavedTwoDayFoundation,
  type TwoDayFoundationAction,
} from "../domain/training/twoDayFoundation";
import type { Weekday } from "../domain/training/types";
import type { TwoDayFoundationClient } from "../services/twoDayFoundationClient";
import "./FirstBaseWeekRehearsal.css";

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
  partial: "Did a shorter outing",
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

function Options({ name, label, choices }: { name: string; label: string; choices: Record<string, string> }) {
  return (
    <label>
      {label}
      <select name={name} defaultValue="" required>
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

function DurationField({ name, label, max }: { name: string; label: string; max?: number }) {
  return (
    <label>
      {label}
      <input
        type="number"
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
  let style = "Run at your usual easy effort.";
  if (rhythm.kind === "walk_as_needed") style = "Take walk breaks whenever you need them.";
  if (rhythm.kind === "intervals")
    style = `Use your usual intervals of ${rhythm.runSeconds} seconds running and ${rhythm.walkSeconds} seconds walking.`;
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
      <p>{style}</p>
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
        status: selected(data, date, outcomes) ?? "unknown",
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
      }}
    >
      <h2>{saved ? "How did the two runs go?" : "Your two-run week"}</h2>
      {saved ? (
        <>
          <fieldset>
            <legend>Your last two outings</legend>
            <p>
              Include runs you did without a watch. Count an outing as completed if you did its planned
              minutes.
            </p>
            {saved.week.workouts.map(({ date, minutes }) => (
              <Options
                name={date}
                label={`${showDate(date)} · ${minutes} min`}
                choices={outcomes}
                key={date}
              />
            ))}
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
          <p>Start with two easy outings you already do. Include any walk breaks in your minutes.</p>
          {["First", "Second"].map((key) => (
            <fieldset key={key}>
              <legend>{key} familiar outing</legend>
              <div className="first-base-grid">
                <Options name={key + "Day"} label={key + " outing day"} choices={days} />
                <DurationField name={key + "Minutes"} label={key + " outing minutes"} />
              </div>
            </fieldset>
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

type Preview = {
  action: TwoDayFoundationAction;
  plan: SavedTwoDayFoundation;
  date: DateOnly;
  requestId: string;
};
interface Props {
  today: DateOnly;
  client: TwoDayFoundationClient;
}

function WeekSession({
  today,
  client,
  initial,
  reload,
}: Props & { initial: SavedTwoDayFoundation | null; reload: () => void }) {
  const [saved, setSaved] = useState(initial);
  const [checking, setChecking] = useState(false);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState(false);
  const [saving, setSaving] = useState(false);
  const savingLock = useRef(false);
  const previewHeading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (preview) previewHeading.current?.focus();
  }, [preview]);

  function review(action: TwoDayFoundationAction) {
    const result = evaluateTwoDayFoundation(saved, action, today);
    if (result.kind === "hold") {
      setMessage(result.reason);
      return;
    }
    setMessage("");
    setPreview({
      action,
      plan: result.plan,
      date: today,
      requestId: crypto.randomUUID(),
    });
  }
  async function accept() {
    if (!preview || savingLock.current) return;
    if (preview.date !== today) {
      setPreview(null);
      setMessage("The date changed. Preview the week again to see the current dates.");
      return;
    }
    savingLock.current = true;
    setSaving(true);
    try {
      setSaved(await client.save(saved?.revision ?? 0, preview.action, today, preview.requestId));
      setPreview(null);
      setChecking(false);
    } catch {
      setError(true);
    } finally {
      savingLock.current = false;
      setSaving(false);
    }
  }
  function cancel() {
    setMessage("");
    setPreview(null);
    setChecking(false);
  }
  if (error)
    return (
      <div role="alert" className="first-base-week">
        <p>Your save could not be confirmed. Reload to see the week on your account.</p>
        <button type="button" onClick={reload}>
          Reload saved week
        </button>
      </div>
    );
  const lastDate = saved?.week.workouts[1].date;
  return (
    <section className="first-base-week" aria-label="Two-day running routine">
      {(!saved || checking) && (
        <div hidden={Boolean(preview)}>
          <WeekForm saved={saved} review={review} cancel={cancel} onEdit={() => setMessage("")} />
        </div>
      )}
      {message && <p role="status">{message}</p>}
      {preview && (
        <section aria-label="Two-run week preview">
          <h2 tabIndex={-1} ref={previewHeading}>
            {saved ? "Your next two-run week" : "Your first two-run week"}
          </h2>
          {preview.plan.lastCompletedCount !== null && (
            <p>
              {preview.plan.lastCompletedCount} of 2 outings completed as planned. Here are the next dates for
              your routine.
            </p>
          )}
          <Schedule plan={preview.plan} />
          <div className="first-base-actions">
            <button
              className="first-base-primary"
              type="button"
              disabled={saving}
              onClick={() => void accept()}
            >
              {saving ? "Saving…" : "Accept this week"}
            </button>
            <button type="button" disabled={saving} onClick={() => setPreview(null)}>
              Edit my answers
            </button>
            {saved && (
              <button type="button" disabled={saving} onClick={cancel}>
                Keep my saved week
              </button>
            )}
          </div>
        </section>
      )}
      {saved && !checking && (
        <section aria-label="Saved two-run week">
          <h2>Your saved two-run week</h2>
          <Schedule plan={saved} />
          {saved.lastCompletedCount !== null && (
            <p>Last check-in · {saved.lastCompletedCount} of 2 outings completed as planned.</p>
          )}
          {lastDate &&
            (today >= lastDate ? (
              <button type="button" className="first-base-primary" onClick={() => setChecking(true)}>
                Check in on this week
              </button>
            ) : (
              <p>Check in here on {showDate(lastDate)} after your second outing.</p>
            ))}
        </section>
      )}
    </section>
  );
}

export default function TwoDayFoundationRehearsal({ today, client }: Props) {
  const [attempt, setAttempt] = useState(0);
  const [load, setLoad] = useState<{
    client: TwoDayFoundationClient;
    attempt: number;
    plan: SavedTwoDayFoundation | null;
    failed: boolean;
  } | null>(null);
  useEffect(() => {
    let current = true;
    client
      .load()
      .then((plan) => {
        if (current) setLoad({ client, attempt, plan, failed: false });
      })
      .catch(() => {
        if (current) setLoad({ client, attempt, plan: null, failed: true });
      });
    return () => {
      current = false;
    };
  }, [attempt, client]);
  if (!load || load.client !== client || load.attempt !== attempt)
    return <p role="status">Loading your saved week…</p>;
  const reload = () => setAttempt((index) => index + 1);
  if (load.failed)
    return (
      <div role="alert" className="first-base-week">
        <p>Your saved week could not be loaded.</p>
        <button type="button" onClick={reload}>
          Reload saved week
        </button>
      </div>
    );
  return <WeekSession today={today} client={client} initial={load.plan} reload={reload} />;
}
