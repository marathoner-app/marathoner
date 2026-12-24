import { useTrainingCheck } from "./trainingCheckContext";
import WeekTargetChanges from "./WeekTargetChanges";
import { useState, type FormEvent } from "react";
import { returnBaseOpening } from "../domain/training/baseWeekCheck";
import { savedBaseBlock } from "../domain/training/baseWeekProgress";
import { isDateOnly, type DateOnly } from "../domain/training/dates";
import { qualifyingFirstBaseWeekIndices } from "../domain/training/firstBaseWeek";
import {
  currentReturnWeek,
  evaluateReturnWeek,
  type SavedReturnWeek,
  type ReturnWeekAction,
} from "../domain/training/returnWeek";
import { getRunLocalDate } from "../domain/training/calculations";
import { developmentWeekPlanIds, developmentWeekWorkoutId } from "../domain/training/developmentWeekIds";
import type { CompletedRun, Weekday } from "../domain/training/types";
import type { ReturnWeekClient } from "../services/returnWeekClient";
import MinutesAndMiles from "./MinutesAndMiles";
import { BaseWeekCheckForm, BaseWeekFollowUpSchedule } from "./BaseWeekCheck";
import ReviewedWeekRehearsal, { type WeekEditorProps } from "./ReviewedWeekRehearsal";

type Check = Extract<ReturnWeekAction, { kind: "check" }>;
type Start = Extract<ReturnWeekAction, { kind: "start" }>;
type Editor = WeekEditorProps<ReturnWeekAction, SavedReturnWeek>;
const days: Record<Weekday, string> = {
  monday: "Monday",
  tuesday: "Tuesday",
  wednesday: "Wednesday",
  thursday: "Thursday",
  friday: "Friday",
  saturday: "Saturday",
  sunday: "Sunday",
};
const answers = { yes: "Yes", no: "No", unknown: "Unsure" };
const safety = { clear: "No", concern: "Yes", unknown: "Unsure" };
const outcomes = {
  completed: "Completed as planned",
  partial: "Shortened",
  travel_miss: "Missed for travel",
  missed: "Missed for another reason",
  unknown: "Unsure",
};
const feelings = { comfortable: "Comfortable", difficult: "Unusually hard", unknown: "Unsure" };
const dates = new Intl.DateTimeFormat("en-US", {
  weekday: "long",
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});
const showDate = (date: DateOnly) => dates.format(new Date(date + "T00:00:00Z"));

function options(choices: Record<string, string>) {
  return (
    <>
      <option value="">Choose an answer</option>
      {Object.entries(choices).map(([value, label]) => (
        <option key={value} value={value}>
          {label}
        </option>
      ))}
    </>
  );
}
function pick<K extends string>(
  data: FormData,
  field: string,
  choices: Record<K, string>,
): K | undefined {
  return (Object.keys(choices) as K[]).find((key) => data.get(field) === key);
}
function answer(value: FormDataEntryValue | null) {
  return value === "yes" ? true : value === "no" ? false : null;
}
function safeAndRepeatable(data: FormData) {
  return {
    safety: pick(data, "safety", safety) ?? "unknown",
    repeatable: answer(data.get("repeatable")),
  };
}
function SafetyAndRepeatability({ question }: { question: string }) {
  return (
    <>
      <label>
        {question}
        <select name="repeatable" defaultValue="" required>
          {options(answers)}
        </select>
      </label>
      <label>
        Any unusual pain or concerning symptoms affecting running?
        <select name="safety" defaultValue="" required>
          {options(safety)}
        </select>
      </label>
    </>
  );
}
function clearConfirmation(form: HTMLFormElement) {
  const control = form.elements.namedItem("repeatable");
  if (control instanceof HTMLSelectElement) control.value = "";
}
function minuteField(name: string, label: string, max?: number) {
  return (
    <label>
      {label}
      <input type="number" name={name} min="1" step="1" max={max} inputMode="numeric" required />
    </label>
  );
}
type TrackEvidence = { runs?: readonly CompletedRun[] };
function linkedRun(runs: readonly CompletedRun[] | undefined, date: DateOnly) {
  return runs?.find(run => run.plannedWorkoutPlanId === developmentWeekPlanIds.returning &&
    run.plannedWorkoutId === developmentWeekWorkoutId(date) && getRunLocalDate(run) === date);
}

function recordedRun({ id, updatedAt }: CompletedRun) {
  return { id, updatedAt };
}

function Opening({
  today,
  runs,
  review,
  onEdit,
}: TrackEvidence & { today: DateOnly } & Pick<Editor, "review" | "onEdit">) {
  const availableDays = useTrainingCheck()?.days;
  const suggestedDays = availableDays?.length === 3 ? availableDays : null;
  const [mode, setMode] = useState("");
  const candidates = runs?.filter(run => run.duration === 20 * 60 && !run.plannedWorkoutId &&
    !run.plannedWorkoutPlanId && !run.unusualPain && getRunLocalDate(run) <= today);
  if (candidates?.length === 0) {
    return <>
      <h2>Your first week back</h2>
      <p>This week starts with an unplanned 20-minute run from Track. We don’t see a matching run yet.</p>
      <p>If you’ve done it and haven’t recorded it yet, log it in Track and come back here.
        If it’s already there, check the entry instead of logging it again.</p>
    </>;
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const run = candidates?.find(item => item.id === data.get("runId"));
    const date = run ? getRunLocalDate(run) : data.get("date");
    if (!isDateOnly(date)) return;
    const familiarMode: Start["mode"] =
      mode === "run_walk"
        ? {
            kind: "run_walk",
            runSeconds: Number(data.get("run")),
            walkSeconds: Number(data.get("walk")),
          }
        : { kind: "continuous" };
    review({
      kind: "start",
      confirmedScenario: data.has("confirmed"),
      days: (Object.keys(days) as Weekday[]).filter((day) => data.getAll("days").includes(day)),
      firstRunDate: date,
      ...(run && { recordedRun: recordedRun(run) }),
      shorterMinutes: Number(data.get("minutes")),
      mode: familiarMode,
      ...safeAndRepeatable(data),
    });
  }
  return (
    <form
      className="first-base-form"
      onSubmit={submit}
      onChange={(e) => {
        onEdit();
        if (!["repeatable", "safety"].includes((e.target as HTMLInputElement).name))
          clearConfirmation(e.currentTarget);
      }}
    >
      <h2>Your first week back</h2>
      <fieldset>
        <legend>Your recent running</legend>
        <p>
          You usually ran 20 minutes three days a week. After three weeks away for travel, your
          first 20-minute outing felt unusually hard.
        </p>
        <label>
          <span>
            <input type="checkbox" name="confirmed" /> This matches my return to running
          </span>
        </label>
        {candidates ? (
          <label>
            First 20-minute run back from Track
            <select name="runId" required defaultValue={candidates.length === 1 ? candidates[0].id : ""}>
              <option value="">Choose a run</option>
              {candidates.map(run => (
                <option key={run.id} value={run.id}>
                  {showDate(getRunLocalDate(run))} · {new Date(run.startedAt).toLocaleTimeString("en-US", {
                    hour: "numeric", minute: "2-digit", timeZone: run.timeZone,
                  })} · 20 min
                </option>
              ))}
            </select>
          </label>
        ) : (
          <label>
            Date of the 20-minute return run
            <input type="date" name="date" max={today} required />
          </label>
        )}
      </fieldset>
      <fieldset>
        <legend>Your three usual running days</legend>
        {suggestedDays && <p>We selected the three days from your setup. Change them here if needed.</p>}
        <div className="first-base-days">
          {Object.entries(days).map(([value, label]) => (
            <label key={value}>
              <input
                type="checkbox"
                name="days"
                value={value}
                defaultChecked={suggestedDays?.includes(value as Weekday) ?? false}
              />
              {label}
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend>Your remaining two outings</legend>
        <p>
          Your 20-minute outing counts toward this week. Choose a shorter time that feels manageable
          at an easy effort on the other two days. Include any walk breaks.
        </p>
        {minuteField("minutes", "Shorter outing minutes", 19)}
        <label>
          How do you usually run?
          <select value={mode} onChange={(e) => setMode(e.target.value)} required name="mode">
            {options({
              continuous: "I run continuously",
              run_walk: "I use regular run/walk intervals",
            })}
          </select>
        </label>
        {mode === "run_walk" && (
          <div className="first-base-grid">
            {minuteField("run", "Run interval (seconds)")}
            {minuteField("walk", "Walk interval (seconds)")}
          </div>
        )}
      </fieldset>
      <SafetyAndRepeatability question="Could you comfortably repeat these shorter outings?" />
      <button className="first-base-primary" type="submit">
        Preview my return week
      </button>
    </form>
  );
}

function CheckIn({
  saved,
  runs,
  today,
  review,
  onEdit,
  cancel,
}: TrackEvidence & Omit<Editor, "saved"> & { saved: SavedReturnWeek; today: DateOnly }) {
  const evidence = useTrainingCheck();
  const remaining = saved.week.workouts.filter((w) => !w.credited);
  const target = remaining[0].minutes;
  const [reported, setResults] = useState<Record<string, Check["results"][number]["status"]>>({});
  const results = { ...reported };
  for (const { date, minutes } of remaining) {
    const assessment = evidence?.assessments?.get(date);
    if (assessment === "matched") delete results[date];
    else if (assessment === "shortened") results[date] = "partial";
    else if ((assessment === "as_planned" && reported[date] !== "changed_rhythm") || (!reported[date] && (evidence?.linkedMinutes.get(date) ?? 0) >= minutes)) results[date] = "completed";
  }
  const [feeling, setFeeling] = useState<Check["feeling"] | "">("");
  const [choice, setChoice] = useState<Check["choice"]["kind"] | "">("");
  const [reportedSafety, setReportedSafety] = useState<Check["safety"] | "">("");
  const [repeatAnswer, setRepeatAnswer] = useState("");
  // Keep the exact evidence reviewed, even if a sync arrives while the form is open.
  const [original] = useState(() => new Map(remaining.map(({ date }) => [date, linkedRun(runs, date)])));
  const linked = new Map(original);
  for (const [date, run] of original) {
    const current = linkedRun(runs, date);
    // A runner-confirmed assessment also advances the run version checked on approval.
    if (run && current && current.id === run.id && current.workoutAssessment !== run.workoutAssessment &&
        current.duration === run.duration && current.distance === run.distance && current.startedAt === run.startedAt &&
        current.unusualPain === run.unusualPain && current.perceivedEffort === run.perceivedEffort) linked.set(date, current);
  }
  const datedResults = remaining.map(({ date }) => {
    const run = linked.get(date);
    return { date, status: results[date] || "unknown", ...(run && { recordedRun: recordedRun(run) }) };
  });
  const allMissed = datedResults.every(
    ({ status }) => status === "missed" || status === "travel_miss",
  );
  const reportedFeeling = allMissed ? "unknown" : feeling || "unknown";
  // The domain checks the same current outcomes and recent history on preview and save.
  const offer = (choice: Check["choice"]) =>
    evaluateReturnWeek(
      saved,
      {
        kind: "check",
        results: datedResults,
        feeling: reportedFeeling,
        repeatable: repeatAnswer === "" || repeatAnswer === "yes",
        safety: reportedSafety || "unknown",
        choice,
      },
      today,
    );
  const build = offer({ kind: "build" });
  const canBuild = build.kind === "preview";
  const canStartBase =
    offer({ kind: "base", longerDay: remaining[0].day, ready: true }).kind === "preview";
  const validChoice =
    (choice === "build" && !canBuild) || (choice === "base" && !canStartBase) ? "" : choice;
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    let next: Check["choice"];
    if (validChoice === "base") {
      const longerDay = pick(data, "longerDay", days);
      if (!longerDay) return;
      next = { kind: "base", longerDay, ready: data.has("ready") };
    } else if (validChoice === "ease")
      next = { kind: "ease", minutes: Number(data.get("minutes")) };
    else if (validChoice === "repeat" || validChoice === "build") next = { kind: validChoice };
    else return;
    review({
      kind: "check",
      results: datedResults,
      feeling: reportedFeeling,
      choice: next,
      ...safeAndRepeatable(data),
    });
  }
  return (
    <form
      className="first-base-form"
      onSubmit={submit}
      onChange={(e) => {
        onEdit();
        if (!["repeatable", "safety", "ready"].includes((e.target as HTMLInputElement).name))
          setRepeatAnswer("");
      }}
    >
      <h2>How did your return week feel?</h2>
      <fieldset>
        <legend>Your outings</legend>
        {saved.week.kind === "return" && (
          <p>Your first 20-minute run is already counted. Check in on the remaining two outings.</p>
        )}
        {remaining.map(({ date, minutes }) => {
          const logged = linked.get(date);
          return <label key={date}>
            {showDate(date)} · {minutes} min
            {logged && <span>From Track · {Number((logged.duration / 60).toFixed(1))} min logged</span>}
            <select
              name={date}
              disabled={evidence?.assessments?.has(date) && !(saved.mode.kind === "run_walk" && evidence.assessments.get(date) === "as_planned")}
              value={results[date] ?? ""}
              onChange={(e) =>
                setResults({ ...reported, [date]: e.target.value as Check["results"][number]["status"] })
              }
              required
            >
              {evidence?.assessments?.get(date) === "as_planned" ? <option value="completed">Completed as planned</option> : options(outcomes)}
              {saved.mode.kind === "run_walk" && <option value="changed_rhythm">Completed with different walk breaks</option>}
            </select>
          </label>;
        })}
        {datedResults.some(row => row.status === "changed_rhythm") && <p>The time counts. Repeat your usual intervals comfortably before adding minutes.</p>}
        {allMissed ? (
          <p>No outings to rate for these dates.</p>
        ) : (
          <label>
            {saved.week.kind === "return"
              ? "How did the remaining outings feel?"
              : "How did these outings feel?"}
            <select
              name="feeling"
              value={feeling}
              onChange={(e) => setFeeling(e.target.value as Check["feeling"] | "")}
              required
            >
              {options(feelings)}
            </select>
          </label>
        )}
      </fieldset>
      <label>
        Any unusual pain or concerning symptoms affecting running?
        <select
          name="safety"
          value={reportedSafety}
          onChange={(e) => setReportedSafety(e.target.value as typeof reportedSafety)}
          required
        >
          {options(safety)}
        </select>
      </label>
      {(reportedSafety === "concern" || reportedSafety === "unknown") && build.kind === "hold" ? (
        <>
          <p role="status">{build.reason}</p>
          <button type="button" onClick={cancel}>
            Back to saved week
          </button>
        </>
      ) : (
        <>
          <label>
            What would you like to preview?
            <select
              name="choice"
              value={validChoice}
              onChange={(e) => setChoice(e.target.value as typeof choice)}
              required
            >
              <option value="">Choose a week</option>
              <option value="repeat">Repeat {target} minutes on my usual days</option>
              {target > 1 && <option value="ease">Try shorter outings</option>}
              {canBuild && (
                <option value="build">
                  Build toward 20 minutes · {build.plan.week.workouts[0].minutes} minutes per outing
                </option>
              )}
              {canStartBase && <option value="base">Start base building</option>}
            </select>
          </label>
          {canStartBase && (
            <p>
              You’ve completed two comfortable weeks of three 20-minute runs since returning. If
              that routine feels repeatable and you feel ready, you can preview a longer outing on
              one day.
            </p>
          )}
          {validChoice === "ease" && minuteField("minutes", "Shorter outing minutes", target - 1)}
          {validChoice === "base" && (
            <fieldset>
              <legend>Your first base week</legend>
              <label>
                Which day would you like to run longer?
                <select name="longerDay" defaultValue="" required>
                  <option value="">Choose a day</option>
                  {remaining.map(({ day }) => (
                    <option key={day} value={day}>
                      {days[day]}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                <span>
                  <input name="ready" type="checkbox" /> I feel ready to start base building
                </span>
              </label>
            </fieldset>
          )}
          <label>
            {validChoice === "ease"
              ? "Could you comfortably repeat these shorter outings?"
              : "Could you comfortably repeat these outings?"}
            <select
              name="repeatable"
              value={repeatAnswer}
              onChange={(e) => setRepeatAnswer(e.target.value)}
              required
            >
              {options(answers)}
            </select>
          </label>
          <div className="first-base-actions">
            <button className="first-base-primary" type="submit">
              Preview next week
            </button>
            <button type="button" onClick={cancel}>
              Back to saved week
            </button>
          </div>
        </>
      )}
    </form>
  );
}

function Schedule({ plan }: { plan: SavedReturnWeek }) {
  const { week, mode, history } = plan;
  const qualifying = qualifyingFirstBaseWeekIndices(history).length;
  return (
    <>
      <ul className="first-base-schedule" aria-label="Your three outings">
        {week.workouts.map(({ minutes, date, credited }) => (
          <li key={date}>
            <span>
              <time dateTime={date}>{showDate(date)}</time>
              {credited && <small>Already completed · felt unusually hard</small>}
            </span>
            <span>
              <strong>{minutes} min</strong>
              {week.kind === "base" && (
                <small>{minutes > 20 ? "Up from 20 min" : "Usual duration"}</small>
              )}
            </span>
          </li>
        ))}
      </ul>
      <p>
        <strong>{week.workouts.reduce((sum, w) => sum + w.minutes, 0)} minutes this week</strong>
      </p>
      <p>
        {mode.kind === "run_walk"
          ? `Keep your intervals of ${mode.runSeconds} seconds running and ${mode.walkSeconds} seconds walking.`
          : "Run at an easy effort."}
      </p>
      {week.kind === "base" && <MinutesAndMiles unit="minutes" outings={week.workouts.map(({ date, minutes }) => ({ date, amount: minutes }))} />}
      {week.kind === "routine" && (
        <p>
          You’ve completed {Math.min(qualifying, 2)} of 2 comfortable weeks at three 20-minute
          outings since your return.
        </p>
      )}
    </>
  );
}
export default function ReturnWeekRehearsal({
  today,
  client,
  runs,
  onReviewRoutine,
}: TrackEvidence & {
  today: DateOnly;
  client: ReturnWeekClient;
  onReviewRoutine?: () => void;
}) {
  return (
    <ReviewedWeekRehearsal
      today={today}
      client={client}
      evaluate={evaluateReturnWeek}
      practiceOnly={runs === undefined}
      label="Return to running"
      previewLabel="Return week preview"
      savedLabel="Saved return week"
      previewTitle={(plan) =>
        plan.followUp ? "Your next base week" : plan.week.kind === "base"
          ? "Your first base week"
          : plan.week.kind === "return"
            ? "Your first week back"
            : "Your next easy week"
      }
      savedTitle={(plan) =>
        plan.followUp ? "Your next base week" : plan.week.kind === "base" ? "Your saved base week" : "Your saved return week"
      }
      form={({ saved, ...editor }) =>
        saved?.week.kind === "base" ? (
          <BaseWeekCheckForm
            savedRevision={runs ? saved.revision : undefined}
            today={today}
            opening={returnBaseOpening(saved)}
            block={savedBaseBlock(returnBaseOpening(saved), saved)}
            cancel={editor.cancel}
            onReviewRoutine={onReviewRoutine}
            review={(check) => {
              const recordedRuns = Object.fromEntries(check.results.flatMap(({ date }) => {
                const run = linkedRun(runs, date);
                return run ? [[date, recordedRun(run)]] : [];
              }));
              editor.review({ kind: "base_check", check, ...(runs && { recordedRuns }) });
            }}
          />
        ) : saved ? (
          <CheckIn runs={runs} today={today} saved={saved} {...editor} />
        ) : (
          <Opening runs={runs} today={today} {...editor} />
        )
      }
      changes={(before, after) => (
        <WeekTargetChanges before={currentReturnWeek(before).workouts} after={currentReturnWeek(after).workouts} />
      )}
      summary={(plan, preview) => {
        const block = plan.followUp && savedBaseBlock(returnBaseOpening(plan), plan);
        return block ? <BaseWeekFollowUpSchedule block={block} today={today} savedRevision={preview ? undefined : plan.revision} /> : <Schedule plan={plan} />;
      }}
      nextCheck={(plan) => {
        const block = plan.followUp && savedBaseBlock(returnBaseOpening(plan), plan);
        const { workouts } = block?.week ?? plan.week;
        const date = workouts[workouts.length - 1].date;
        return { date, notice: `Check in after your outing on ${showDate(date)}.` };
      }}
    />
  );
}
