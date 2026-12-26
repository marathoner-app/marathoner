import { CheckProgress } from "./CheckControls";
import WeekTargetChanges from "./WeekTargetChanges";
import { useContext, useEffect, useRef, useState } from "react";
import type { BaseWeekCheckAction } from "../domain/training/baseWeekCheck";
import { reviewBaseProgress, savedBaseBlock } from "../domain/training/baseWeekProgress";
import { acceptedFirstBaseWeekCheck, type FirstBaseWeekSource } from "../domain/training/firstBaseWeekAccount";
import { baseOutingDurationSeconds, learnToRunBookendMinutes, type LearnToRunBaseHandoff } from "../domain/training/learnToRun";
import { PublishWeekContext, type PublishedWeek } from "../training/usePublishedWeek";
import { developmentWeekPlanIds } from "../domain/training/developmentWeekIds";
import type { DateOnly } from "../domain/training/dates";
import {
  evaluateFirstBaseWeek,
  firstBaseWeekHistoryRanges,
  firstBaseWeekStart,
  isFirstBaseWeekInput,
  qualifyingFirstBaseWeekIndices,
  type FirstBaseWeek,
  type FirstBaseWeekDecision,
  type FirstBaseWeekHistory,
  type FirstBaseWeekInput,
} from "../domain/training/firstBaseWeek";
import type { UserProfile, Weekday } from "../domain/training/types";
import type { FirstBaseWeekClient, SavedFirstBaseWeek } from "../services/firstBaseWeekClient";
import MinutesAndMiles from "./MinutesAndMiles";
import { BaseWeekCheckForm, BaseWeekFollowUpSchedule } from "./BaseWeekCheck";
import { ReviewedWeekSession } from "./ReviewedWeekRehearsal";
import { formatTrainingMinutes, readTrainingMinutes } from "./elapsedDuration";
import "./FirstBaseWeekRehearsal.css";

const weekdays: readonly Weekday[] = [
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
  "sunday",
];
const dayName = (day: Weekday) => day[0].toUpperCase() + day.slice(1);
const dateFormatter = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});
const showDate = (date: DateOnly) => dateFormatter.format(new Date(date + "T00:00:00Z"));

const historyLabels: Record<FirstBaseWeekHistory, string> = {
  unknown: "Unsure or incomplete",
  comfortable_full: "Three comfortable outings",
  travel_miss: "Two comfortable, one missed",
  shorter: "Shorter or fewer outings",
  difficult: "Unusually difficult outings",
  break: "Break from running",
};
const historyChoices = Object.keys(historyLabels) as FirstBaseWeekHistory[];
const holdCopy = {
  safety: "Pause the increase and follow up on the symptoms you reported before building.",
  check_in:
    "Answer the check-in about repeatability, readiness and symptoms before increasing your longer outing.",
  not_ready:
    "Stay with the routine that feels manageable. Check again when it feels repeatable and you want to build.",
  recent_history: "Build toward two comfortable full weeks of your familiar routine, then check again.",
};

interface Draft {
  minutes: Partial<Record<Weekday, string>>;
  longerDay: Weekday | "";
  mode: FirstBaseWeekInput["mode"]["kind"] | "";
  runSeconds: string;
  walkSeconds: string;
  weeks: FirstBaseWeekHistory[];
  repeatable: boolean | null;
  ready: boolean | null;
  safety: FirstBaseWeekInput["safety"];
}

function draftFrom(input?: FirstBaseWeekInput, useHistory = false): Draft {
  return {
    minutes: Object.fromEntries(input?.outings.map(({ day, minutes }) => [day, String(minutes)]) ?? []),
    longerDay: input?.longerDay ?? "",
    mode: input?.mode.kind ?? "",
    runSeconds: input?.mode.kind === "run_walk" ? String(input.mode.runSeconds) : "",
    walkSeconds: input?.mode.kind === "run_walk" ? String(input.mode.walkSeconds) : "",
    weeks: useHistory && input ? [...input.weeks] : ["unknown", "unknown", "unknown"],
    repeatable: useHistory ? (input?.repeatable ?? null) : null,
    ready: useHistory ? (input?.ready ?? null) : null,
    safety: useHistory ? (input?.safety ?? "unknown") : "unknown",
  };
}

export type FirstBaseWeekEntry = Omit<Extract<FirstBaseWeekSource, { starterRevision: number }>, "weeks"> & { routine: LearnToRunBaseHandoff };

function draftFromStarter({ routine }: FirstBaseWeekEntry): Draft {
  return {
    ...draftFrom(),
    minutes: Object.fromEntries(routine.outings.map(({ day, minutes }) => [day, formatTrainingMinutes(minutes)])),
    mode: routine.mode.kind,
    runSeconds: String(routine.mode.runSeconds),
    walkSeconds: String(routine.mode.walkSeconds),
    weeks: routine.weeks.map(week => week.outcome),
  };
}

interface Review {
  requestId: string;
  date: DateOnly;
  input: FirstBaseWeekInput;
  decision: FirstBaseWeekDecision;
  source?: FirstBaseWeekSource;
}

interface Props {
  entryPoint: "setup" | "training-check";
  today: DateOnly;
  client?: FirstBaseWeekClient;
  initialInput?: FirstBaseWeekInput;
  starterEntry?: FirstBaseWeekEntry;
  reportedRoutine?: Pick<UserProfile, "availableTrainingDays" | "preferredLongRunDay">;
  onOpenStarter?: () => void;
  onOpenReturnWeek?: () => void;
}

function CheckInQuestion({
  label,
  value,
  onChange,
}: {
  label: string;
  value: boolean | null;
  onChange: (answer: boolean | null) => void;
}) {
  return (
    <label>
      {label}
      <select
        value={value === null ? "" : String(value)}
        onChange={({ target }) => onChange(target.value === "" ? null : target.value === "true")}
      >
        <option value="">Choose an answer</option>
        <option value="true">Yes</option>
        <option value="false">No</option>
      </select>
    </label>
  );
}

function DurationField({
  label,
  value,
  onChange,
  clock = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  clock?: boolean;
}) {
  return (
    <label>
      {label}
      <input
        type={clock ? "text" : "number"}
        min={clock ? undefined : 1}
        step={clock ? undefined : 1}
        inputMode={clock ? "text" : "numeric"}
        value={value}
        onChange={({ target }) => onChange(target.value)}
      />
    </label>
  );
}

function WeekSchedule({ week, fromStarter = false }: { week: FirstBaseWeek; fromStarter?: boolean }) {
  const { mode } = week;
  const usualTotal = week.workouts.reduce((total, run) => total + run.usualMinutes, 0);
  return (
    <>
      <p>
        {fromStarter
          ? <><strong>{intervalTime(Math.round(week.totalMinutes * 60))} of easy training</strong> across three outings, plus a {learnToRunBookendMinutes}-minute warm-up walk and a {learnToRunBookendMinutes}-minute cool-down walk each time.</>
          : <><strong>{week.totalMinutes} minutes</strong> across three outings, up from {usualTotal}.</>}
      </p>
      <ul className="first-base-schedule">
        {week.workouts.map((run) => (
          <li key={run.date}>
            <span>
              <strong>{dayName(run.day)}</strong>
              <small>{showDate(run.date)}</small>
            </span>
            <span>
              <strong>{intervalTime(Math.round(run.minutes * 60))}</strong>
              <small>{run.longer ? `Up from ${intervalTime(Math.round(run.usualMinutes * 60))}` : "Usual duration"}</small>
              {fromStarter && <small>{intervalTime(baseOutingDurationSeconds(run.minutes))} total outing</small>}
            </span>
          </li>
        ))}
      </ul>
      <p>
        {mode.kind === "run_walk"
          ? `Run ${intervalTime(mode.runSeconds)}, walk ${intervalTime(mode.walkSeconds)}. ${fromStarter ? "Use these intervals between the warm-up and cool-down walks." : "Repeat at an easy effort until each outing’s timer ends. Walk breaks count toward the total."}`
          : "Run at an easy effort until each outing’s timer ends."}
      </p>
      <MinutesAndMiles unit="minutes" outings={week.workouts.map(({ date, minutes }) => ({ date, amount: minutes }))} />
    </>
  );
}

function intervalTime(seconds: number) {
  const minutes = Math.floor(seconds / 60);
  const remaining = seconds % 60;
  return [minutes ? `${minutes} min` : "", remaining ? `${remaining} sec` : ""].filter(Boolean).join(" ");
}

function WeekHistory({ weeks }: { weeks: LearnToRunBaseHandoff["weeks"] }) {
  const qualifying = qualifyingFirstBaseWeekIndices(weeks.map(week => week.outcome));
  return <ul className="first-base-history">
    {weeks.map(({ start, end, outcome }, i) => (
      <li key={start ?? i}>
        <strong>{start && end
          ? <><time dateTime={start}>{showDate(start)}</time>–<time dateTime={end}>{showDate(end)}</time></>
          : `Earlier check-in ${i + 1} (dates unrecorded)`}</strong>
        {" · "}{historyLabels[outcome]}{qualifying.includes(i) ? " · Counts" : outcome === "comfortable_full" ? " · Before the recent interruption" : ""}
      </li>
    ))}
  </ul>;
}

function acceptedBaseCalendar(saved: SavedFirstBaseWeek): PublishedWeek {
  const week = savedBaseBlock(saved.week, saved)?.week ?? saved.week;
  const kind = week.mode.kind === "run_walk" ? "walk_run" : "run";
  return {
    planId: developmentWeekPlanIds.learnToRun, phase: "base_building",
    outings: week.workouts.map(({ date, minutes }) => ({
      date, kind, seconds: saved.source && "kind" in saved.source ? Math.round(minutes * 60) : baseOutingDurationSeconds(minutes),
    })),
  };
}

export default function FirstBaseWeekRehearsal({ entryPoint, today, client, initialInput, reportedRoutine, starterEntry: entry, onOpenStarter, onOpenReturnWeek }: Props) {
  const publishWeek = useContext(PublishWeekContext);
  const [draft, setDraft] = useState(() => {
    if (entry) return draftFromStarter(entry);
    const draft = draftFrom(initialInput, true);
    const days = reportedRoutine?.availableTrainingDays;
    if (days?.length === 3) {
      draft.minutes = Object.fromEntries(days.map(day => [day, ""]));
      draft.longerDay = reportedRoutine?.preferredLongRunDay ?? "";
    }
    return draft;
  });
  const [reviewDate, setReviewDate] = useState(today);
  const [saved, setSaved] = useState<SavedFirstBaseWeek | null>(null);
  const [review, setReview] = useState<Review | null>(null);
  const [editing, setEditing] = useState(true);
  const [load, setLoad] = useState(0);
  const [busy, setBusy] = useState<"load" | "save" | null>(client ? "load" : null);
  const [storageError, setStorageError] = useState("");
  const [needsStarterReview, setNeedsStarterReview] = useState(false);
  const [inputError, setInputError] = useState("");
  const [routineChanged, setRoutineChanged] = useState(false);
  const [sessionOnly, setSessionOnly] = useState(false);
  const saving = useRef(false);
  const resultHeading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (review) resultHeading.current?.focus();
  }, [review]);

  useEffect(() => {
    if (!client) return;
    let current = true;
    void client
      .load()
      .then((record) => {
        if (!current) return;
        setSaved(record);
        setEditing(record === null);
        setBusy(null);
      })
      .catch(() => {
        if (!current) return;
        setStorageError("Your saved week could not be loaded. Check your connection and try again.");
        setBusy(null);
      });
    return () => {
      current = false;
    };
  }, [client, load]);

  const selectedDays = weekdays.filter((day) => draft.minutes[day] !== undefined);
  const historyRanges = firstBaseWeekHistoryRanges(review?.date ?? reviewDate);

  function edit(change: Partial<Draft>) {
    setDraft((previous) => ({ ...previous, ...change }));
    setInputError("");
  }

  function editRoutine(change: Partial<Draft>) {
    if (
      draft.weeks.some((week) => week !== "unknown") ||
      draft.ready !== null ||
      draft.repeatable !== null ||
      draft.safety !== "unknown"
    ) {
      setRoutineChanged(true);
    }
    edit({
      ...change,
      weeks: entry ? draft.weeks : ["unknown", "unknown", "unknown"],
      ready: null,
      repeatable: null,
      safety: draft.safety === "concern" ? "concern" : "unknown",
    });
  }

  function beginReview() {
    const input = {
      outings: selectedDays.map((day) => ({ day, minutes: readTrainingMinutes(draft.minutes[day] ?? "") })),
      longerDay: draft.longerDay,
      mode:
        draft.mode === "run_walk"
          ? { kind: draft.mode, runSeconds: Number(draft.runSeconds), walkSeconds: Number(draft.walkSeconds) }
          : { kind: draft.mode },
      weeks: draft.weeks,
      repeatable: draft.repeatable,
      ready: draft.ready,
      safety: draft.safety,
    };
    if (!isFirstBaseWeekInput(input)) {
      setInputError(
        "Choose three usual days and a longer day. Enter a positive duration for each outing and, for run/walk, whole seconds for both intervals.",
      );
      return;
    }
    setRoutineChanged(false);
    setReview({
      requestId: crypto.randomUUID(),
      date: reviewDate,
      input,
      decision: evaluateFirstBaseWeek(input, firstBaseWeekStart(reviewDate)),
      ...(entry ? { source: { starterRevision: entry.starterRevision, weeks: entry.routine.weeks,
        ...(entry.pendingCheck ? { pendingCheck: entry.pendingCheck } : {}) } }
        : reportedRoutine ? { source: { kind: "reported" as const } } : {}),
    });
  }

  function saveCalendarWeek(save: () => Promise<SavedFirstBaseWeek>, source?: FirstBaseWeekSource) {
    return source ? publishWeek(save, acceptedBaseCalendar) : save();
  }

  async function accept() {
    if (!review || review.decision.kind !== "preview" || saving.current || storageError) return;
    if (review.source && review.date !== today) {
      setReview(null);
      setNeedsStarterReview("starterRevision" in review.source);
      setStorageError("The date changed. Reopen Training Check to review the current dates.");
      return;
    }
    saving.current = true;
    setBusy("save");
    const { week } = review.decision;
    const revision = saved?.revision ?? 0;
    try {
      const record =
        client && !sessionOnly
          ? await saveCalendarWeek(() => client.save(revision, review.input, review.date, week.weekStart, review.requestId, review.source), review.source)
          : {
              version: week.version,
              revision: revision + 1,
              input: review.input,
              reviewDate: review.date,
              weekStart: week.weekStart,
              week,
              ...(review.source ? { source: review.source } : {}),
            };
      setSaved(record);
      setReview(null);
      setEditing(false);
    } catch (error) {
      if (review.source && error instanceof Error && "code" in error &&
        (error.code === "functions/aborted" || error.code === "functions/failed-precondition" || error.code === "functions/invalid-argument")) {
        setNeedsStarterReview("starterRevision" in review.source);
        setStorageError(error.message);
      } else {
        setStorageError(error instanceof Error && error.message.includes("check-in date")
          ? "The date changed while you were reviewing. Close and reopen this check-in to review the new dates."
          : "The save could not be confirmed. Reload the saved week before reviewing another change.");
      }
    } finally {
      saving.current = false;
      setBusy(null);
    }
  }

  function restart() {
    if (saved) {
      setDraft(draftFrom(saved.input));
    } else if (today !== reviewDate) {
      setDraft((current) => ({
        ...current,
        weeks: entry ? current.weeks : ["unknown", "unknown", "unknown"],
        ready: null,
        repeatable: null,
        safety: "unknown",
      }));
    }
    setReviewDate(today);
    setInputError("");
    setRoutineChanged(false);
    setReview(null);
    setEditing(true);
  }

  const heading =
    entryPoint === "setup" ? "Choose your first base week" : "Check readiness for base building";
  const safetyHold = review?.decision.kind === "hold" && review.decision.reason === "safety";
  if (saved && !editing && busy !== "load" && !storageError) {
    return (
      <ReviewedWeekSession<BaseWeekCheckAction, SavedFirstBaseWeek>
        initial={saved}
        today={today}
        label={heading}
        savedLabel={saved.followUp ? "Accepted next base week" : "Accepted first base week"}
        savedTitle={(record) => record.followUp ? "Your next base week" : "Accepted first base week"}
        previewLabel="Next base week preview"
        previewTitle={() => "Your next base week"}
        form={({ saved: record, review, cancel }) => record && (<>
          {record.source && "starterRevision" in record.source && <p>Check in on the easy training between your two walking periods.</p>}
          <BaseWeekCheckForm
            savedRevision={record.source ? record.revision : undefined}
            today={today}
            opening={record.week}
            block={savedBaseBlock(record.week, record)}
            review={review}
            cancel={cancel}
            onReviewRoutine={record.followUp || record.source ? undefined : restart}
          />
        </>)}
        changes={(before, after) => <WeekTargetChanges before={(savedBaseBlock(before.week, before)?.week ?? before.week).workouts} after={(savedBaseBlock(after.week, after)?.week ?? after.week).workouts} />}
        summary={(record, preview) => {
          const block = savedBaseBlock(record.week, record);
          return (
            <>
              {block ? <>
                <BaseWeekFollowUpSchedule block={block} today={today} savedRevision={preview || sessionOnly ? undefined : record.revision} />
                {record.source && "starterRevision" in record.source && <p>Add your usual {learnToRunBookendMinutes}-minute warm-up walk and {learnToRunBookendMinutes}-minute cool-down walk to each outing.</p>}
              </> : <WeekSchedule week={record.week} fromStarter={!!record.source && "starterRevision" in record.source} />}
              {record.source && "starterRevision" in record.source && !preview && <details><summary>Your run/walk check-ins</summary><WeekHistory weeks={record.source.weeks} /></details>}
              {!preview && (
                <p>{client && !sessionOnly ? record.source ? "Your week is active on Home, Plan and Track." : "Saved to your rehearsal account." : "Accepted for this preview session."}</p>
              )}
              {!block && !preview && !record.source && (
                <button type="button" onClick={restart}>Review another week</button>
              )}
            </>
          );
        }}
        nextCheck={(record) => {
          const { workouts } = savedBaseBlock(record.week, record)?.week ?? record.week;
          const date = workouts[workouts.length - 1].date;
          return { date, notice: `Check in after your outing on ${showDate(date)}.` };
        }}
        evaluate={(record, action, date) => {
          if (!record) return { kind: "hold", reason: "Load your saved base week before checking in." };
          const decision = reviewBaseProgress(record.week, record, action, date);
          if (decision.kind === "hold") return decision;
          return { kind: "preview", plan: { ...record, revision: record.revision + 1, ...decision.progress } };
        }}
        save={async (revision, action, date, id) => {
          const record = client && !sessionOnly
            ? await saveCalendarWeek(() => client.saveCheck(revision, action, date, id), saved.source)
            : acceptedFirstBaseWeekCheck(saved, action, date);
          setSaved(record);
          return record;
        }}
        reload={() => {
          setBusy("load");
          setLoad((attempt) => attempt + 1);
        }}
      />
    );
  }
  return (
    <section className="first-base-week" aria-label={heading}>
      {!review && !(saved && !editing) && <h2>{heading}</h2>}
      {sessionOnly && <p role="status">Changes here last only for this preview session.</p>}
      {busy === "save" && <CheckProgress>Saving your week…</CheckProgress>}
      {busy === "load" && <CheckProgress>Loading your saved week…</CheckProgress>}
      {storageError && (
        <div role="alert">
          <p>{storageError}</p>
          {needsStarterReview && onOpenStarter ? <button type="button" onClick={onOpenStarter}>Reopen run/walk check-in</button> : <button
            type="button"
            onClick={() => {
              setBusy("load");
              setStorageError("");
              setNeedsStarterReview(false);
              setReview(null);
              setLoad((attempt) => attempt + 1);
            }}
          >
            Reload saved week
          </button>}
          {!reportedRoutine && !entry && !saved && !review && !needsStarterReview && (
            <button
              type="button"
              onClick={() => {
                setStorageError("");
                setSessionOnly(true);
                setEditing(true);
              }}
            >
              Open session-only preview
            </button>
          )}
        </div>
      )}
      {busy !== "load" && !storageError && !editing && (
        <>
          {!saved && <p role="status">You chose to keep your current routine.</p>}
          <button type="button" onClick={restart}>
            Review another week
          </button>
        </>
      )}
      {editing &&
        busy !== "load" &&
        !storageError &&
        (review ? (
          <section
            aria-label={review.decision.kind === "preview" ? "First base week preview" : "Readiness result"}
          >
            <h2 ref={resultHeading} tabIndex={-1}>
              {review.decision.kind === "preview"
                ? "First base week preview"
                : safetyHold
                  ? "Pause progression"
                  : "Base week readiness"}
            </h2>
            <p>
              {review.decision.qualifyingWeeks} of your recent weeks count toward the two-week checkpoint.
            </p>
            {review.decision.kind === "preview" ? (
              <WeekSchedule week={review.decision.week} fromStarter={!!review.source && "starterRevision" in review.source} />
            ) : (
              <p>{holdCopy[review.decision.reason]}</p>
            )}
            {onOpenReturnWeek && review.decision.kind === "hold"
              && review.decision.reason === "recent_history"
              && review.input.outings.every(({ minutes }) => minutes === 20)
              && review.input.weeks.some((week) => week === "break" || week === "difficult") && (
              <button type="button" onClick={onOpenReturnWeek}>Review a return after travel</button>
            )}
            <details>
              <summary>How your weeks counted</summary>
              <WeekHistory weeks={review.source && "weeks" in review.source ? review.source.weeks : historyRanges.map((range, i) => ({ ...range, outcome: review.input.weeks[i] }))} />
            </details>
            {review.decision.kind === "preview" && (
              <button
                className="first-base-primary"
                type="button"
                disabled={!!busy}
                onClick={() => void accept()}
              >
                {busy === "save" ? "Saving…" : "Accept this week"}
              </button>
            )}
            <div className="first-base-actions">
              {!safetyHold && (
                <button
                  type="button"
                  disabled={!!busy}
                  onClick={() => {
                    setEditing(false);
                    setReview(null);
                  }}
                >
                  Keep my current routine
                </button>
              )}
              <button type="button" disabled={!!busy} onClick={() => setReview(null)}>
                Edit answers
              </button>
            </div>
          </section>
        ) : (
          <div className="first-base-form">
            {entry && <fieldset>
              <legend>Your run/walk check-ins</legend>
              <WeekHistory weeks={entry.routine.weeks} />
            </fieldset>}
            <fieldset>
              <legend>Your usual three outings</legend>
              {entry
                ? <p>These days and intervals come from your run/walk week. Choose which outing to extend and correct anything that differs from your usual routine. The times below cover the easy training between your two {learnToRunBookendMinutes}-minute walks. For minutes and seconds, enter a time like 12:30.</p>
                : <p>Choose the days you usually run and the time you feel comfortable repeating on each.</p>}
              <div className="first-base-days">
                {weekdays.map((day) => (
                  <label key={day}>
                    <input
                      type="checkbox"
                      checked={selectedDays.includes(day)}
                      disabled={!selectedDays.includes(day) && selectedDays.length === 3}
                      onChange={({ target }) => {
                        const minutes = { ...draft.minutes };
                        if (target.checked) minutes[day] = "";
                        else delete minutes[day];
                        editRoutine({
                          minutes,
                          longerDay: !target.checked && draft.longerDay === day ? "" : draft.longerDay,
                        });
                      }}
                    />
                    {dayName(day)}
                  </label>
                ))}
              </div>
              <div className="first-base-grid">
                {selectedDays.map((day) => (
                  <DurationField
                    key={day}
                    clock={!!entry}
                    label={`${dayName(day)} minutes`}
                    value={draft.minutes[day] ?? ""}
                    onChange={(value) => editRoutine({ minutes: { ...draft.minutes, [day]: value } })}
                  />
                ))}
              </div>
              <label>
                Longer outing day
                <select
                  value={draft.longerDay}
                  onChange={({ target }) => edit({ longerDay: target.value as Draft["longerDay"] })}
                >
                  <option value="">Choose a usual day</option>
                  {selectedDays.map((day) => (
                    <option key={day} value={day}>
                      {dayName(day)}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                How do you usually run?
                <select
                  value={draft.mode}
                  onChange={({ target }) => editRoutine({ mode: target.value as Draft["mode"] })}
                >
                  <option value="">Choose your approach</option>
                  <option value="run_walk">Run with planned walk breaks</option>
                  <option value="continuous">Run continuously</option>
                </select>
              </label>
              {draft.mode === "run_walk" && (
                <div className="first-base-grid">
                  <DurationField
                    label="Run interval (seconds)"
                    value={draft.runSeconds}
                    onChange={(runSeconds) => editRoutine({ runSeconds })}
                  />
                  <DurationField
                    label="Walk interval (seconds)"
                    value={draft.walkSeconds}
                    onChange={(walkSeconds) => editRoutine({ walkSeconds })}
                  />
                </div>
              )}
            </fieldset>

            {!entry && <fieldset>
              <legend>Your last three completed weeks</legend>
              <p>
                Include weeks from before you joined Marathoner. Compare each outing with the usual duration
                and running approach you entered above. Choose “one missed” when travel or scheduling was the
                reason.
              </p>
              {routineChanged && (
                <p role="status">
                  Your usual routine changed. Review your recent weeks and check-in for this pattern.
                </p>
              )}
              {historyRanges.map((range, i) => (
                <label key={range.start}>
                  {showDate(range.start)}–{showDate(range.end)}
                  <select
                    value={draft.weeks[i]}
                    onChange={({ target }) =>
                      edit({
                        weeks: draft.weeks.map((answer, index) =>
                          index === i ? (target.value as FirstBaseWeekHistory) : answer,
                        ),
                      })
                    }
                  >
                    {historyChoices.map((value) => (
                      <option key={value} value={value}>
                        {historyLabels[value]}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
            </fieldset>}

            <fieldset>
              <legend>How you feel now</legend>
              {entry && routineChanged && <p role="status">Your check-ins describe your previous routine. Confirm that the corrected routine is comfortable to repeat.</p>}
              <CheckInQuestion
                label="Could you comfortably repeat your usual week?"
                value={draft.repeatable}
                onChange={(repeatable) => edit({ repeatable })}
              />
              <CheckInQuestion
                label="Do you feel ready to build?"
                value={draft.ready}
                onChange={(ready) => edit({ ready })}
              />
              <label>
                Any unusual pain or concerning symptoms affecting running?
                <select
                  value={draft.safety}
                  onChange={({ target }) => edit({ safety: target.value as Draft["safety"] })}
                >
                  <option value="unknown">Choose an answer</option>
                  <option value="clear">No</option>
                  <option value="concern">Yes</option>
                </select>
              </label>
            </fieldset>
            {inputError && <p role="alert">{inputError}</p>}
            <button className="first-base-primary" type="button" onClick={beginReview}>
              Review first base week
            </button>
            {saved && (
              <button type="button" onClick={() => setEditing(false)}>
                Back to saved week
              </button>
            )}
          </div>
        ))}
    </section>
  );
}
