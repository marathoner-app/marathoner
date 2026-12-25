import { CheckProgress, QuickAnswer } from "./CheckControls";
import { useTrainingCheck } from "./trainingCheckContext";
import { PublishWeekContext } from "../training/usePublishedWeek";
import { useContext, useEffect, useRef, useState } from "react";
import type { DateOnly } from "../domain/training/dates";
import { developmentWeekPlanIds } from "../domain/training/developmentWeekIds";
import { qualifyingFirstBaseWeekIndices } from "../domain/training/firstBaseWeek";
import type { TrainingPlanId } from "../domain/training/identifiers";
import {
  evaluateLearnToRun,
  hasSpacedRunningDays,
  learnToRunBaseHandoff,
  learnToRunHandoffIsCurrent,
  learnToRunOpeningDose,
  type LearnToRunAction,
  type LearnToRunFeedback,
  type LearnToRunStart,
  type SavedLearnToRun,
} from "../domain/training/learnToRun";
import type { UserProfile, Weekday } from "../domain/training/types";
import type { LearnToRunClient } from "../services/learnToRunClient";
import type { FirstBaseWeekEntry } from "./FirstBaseWeekRehearsal";
import "./FirstBaseWeekRehearsal.css";

const days: readonly Weekday[] = [
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
  "sunday",
];
const weekdayName = (day: Weekday) => day[0].toUpperCase() + day.slice(1);
const formatDate = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
const shortDate = (date: DateOnly) => formatDate.format(new Date(date + "T00:00:00Z"));
function duration(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  const remainder = seconds % 60;
  if (!minutes) return `${remainder} sec`;
  return remainder ? `${minutes} min ${remainder} sec` : `${minutes} min`;
}

const yesNo = [
  ["yes", "Yes"],
  ["no", "No"],
] as const;
const safetyChoices = [
  ["clear", "No"],
  ["concern", "Yes"],
  ["unknown", "Unsure"],
] as const;

function Answer<T extends string>({
  quick = false,
  label,
  value,
  choices,
  change,
}: {
  quick?: boolean;
  label: string;
  value: string;
  choices: readonly (readonly [T, string])[];
  change: (value: T | "") => void;
}) {
  if (quick) return <QuickAnswer label={label} value={value} choices={choices} change={change} />;
  return (
    <label>
      {label}
      <select
        value={value}
        onChange={(event) => change(choices.find(([key]) => key === event.target.value)?.[0] ?? "")}
      >
        <option value="">Choose an answer</option>
        {choices.map(([key, text]) => (
          <option key={key} value={key}>
            {text}
          </option>
        ))}
      </select>
    </label>
  );
}

function Schedule({ week }: { week: SavedLearnToRun["week"] }) {
  return (
    <>
      <p>
        <strong>{duration(week.totalSeconds)} per outing</strong>, including{" "}
        {duration(week.repetitions * week.runSeconds)} of easy running.
      </p>
      <ol>
        <li>Walk for 5 min to warm up.</li>
        <li>
          Run easily for {duration(week.runSeconds)}, then walk for {duration(week.walkSeconds)}. Do this{" "}
          {week.repetitions === 1 ? "once" : `${week.repetitions} times`}.
        </li>
        <li>Walk for 5 min to cool down.</li>
      </ol>
      <ul className="first-base-schedule" aria-label="Planned outings">
        {week.workouts.map(({ date, day }) => (
          <li key={date}>
            <span>
              <strong>{weekdayName(day)}</strong>
              <small>{shortDate(date)}</small>
            </span>
            <span>{duration(week.totalSeconds)}</span>
          </li>
        ))}
      </ul>
    </>
  );
}

type RunnerStartingPoint = Pick<UserProfile, "experienceLevel" | "availableTrainingDays">;

function spacedDays(available: readonly Weekday[]) {
  for (const [i, first] of available.entries()) {
    for (let j = i + 1; j < available.length; j++) {
      for (const last of available.slice(j + 1)) {
        const trio = [first, available[j], last];
        if (hasSpacedRunningDays(trio)) return trio;
      }
    }
  }
  return [];
}

function Intake({ profile, onReview }: { profile?: RunnerStartingPoint | null; onReview: (action: LearnToRunAction) => void }) {
  const available = profile?.availableTrainingDays ?? [];
  const [selected, setSelected] = useState<readonly Weekday[]>(() =>
    spacedDays(available),
  );
  const [recent, setRecent] = useState<LearnToRunStart["startingPoint"] | "">(() => {
    switch (profile?.experienceLevel) {
      case "not_running": return "no_recent_runs";
      case "inconsistent": return "occasional_start";
      case "consistent": return "regular";
      default: return "";
    }
  });
  const [walking, setWalking] = useState("");
  const [safety, setSafety] = useState<LearnToRunStart["safety"] | "">("");
  const [custom, setCustom] = useState(false);
  const [run, setRun] = useState("");
  const [walk, setWalk] = useState("");
  const rhythm = custom ? { runSeconds: Number(run), walkSeconds: Number(walk) } : null;
  const dose = learnToRunOpeningDose(rhythm);
  function review() {
    onReview({
      kind: "start",
      input: {
        days: selected,
        startingPoint: recent || "unknown",
        comfortableWalking: walking === "" ? null : walking === "yes",
        safety: safety || "unknown",
        rhythm,
      },
    });
  }
  const startingPoint = (
    <>
      <Answer
        label="Which describes your recent running?"
        value={recent}
        change={setRecent}
        choices={[
          ["no_recent_runs", "No recent runs"],
          ["occasional_start", "I’ve tried a few runs and want an easy run/walk start"],
          ["regular", "I have a regular running routine"],
        ]}
      />
      <fieldset>
        <legend>Your running days</legend>
        {available.length > 0 && !hasSpacedRunningDays(available) && (
          <p>Your profile lists {available.map(weekdayName).join(", ")} as available.</p>
        )}
        {!hasSpacedRunningDays(selected) && <p>Choose three days with a rest day between outings, including the start of the following week.</p>}
        <div className="first-base-days">
          {days.map((day) => (
            <label key={day}>
              <input
                type="checkbox"
                checked={selected.includes(day)}
                onChange={({ target }) =>
                  setSelected(target.checked ? [...selected, day] : selected.filter((other) => other !== day))
                }
              />
              {weekdayName(day)}
            </label>
          ))}
        </div>
      </fieldset>
    </>
  );
  return (
    <div className="first-base-form">
      <h2>Your first run/walk week</h2>
      {hasSpacedRunningDays(available) && (profile?.experienceLevel === "not_running" || profile?.experienceLevel === "inconsistent") ? (
        <>
          <p>{recent === "no_recent_runs"
            ? "Ease into running with short intervals and a rest day between outings."
            : "Try three easy outings with walk breaks and a rest day between them."}</p>
          <details>
            <summary>{selected.length ? selected.map(weekdayName).join(", ") : "Choose your days"} · Edit starting point</summary>
            <div className="first-base-form">{startingPoint}</div>
          </details>
        </>
      ) : startingPoint}
      <fieldset>
        <legend>Run and walk intervals</legend>
        <Answer
          label="Starting rhythm"
          value={custom ? "custom" : "suggested"}
          choices={[
            ["suggested", "Try 1 min running, 2 min walking"],
            ["custom", "Use my familiar intervals"],
          ]}
          change={(choice) => {
            setCustom(choice === "custom");
            setWalking("");
          }}
        />
        {custom && (
          <div className="first-base-grid">
            <label>
              Run interval (seconds)
              <input
                type="number"
                min="1"
                step="1"
                inputMode="numeric"
                value={run}
                onChange={({ target }) => {
                  setRun(target.value);
                  setWalking("");
                }}
              />
            </label>
            <label>
              Walk interval (seconds)
              <input
                type="number"
                min="1"
                step="1"
                inputMode="numeric"
                value={walk}
                onChange={({ target }) => {
                  setWalk(target.value);
                  setWalking("");
                }}
              />
            </label>
          </div>
        )}
        {dose && (
          <p>
            Each outing takes {duration(dose.totalSeconds)}, including a warm-up walk and a cool-down walk.
          </p>
        )}
      </fieldset>
      <Answer
        label={
          dose
            ? `Can you comfortably walk for ${duration(dose.totalSeconds)} at a time?`
            : "Can you comfortably walk for the full outing?"
        }
        value={walking}
        choices={yesNo}
        change={setWalking}
      />
      <Answer
        label="Do you have unusual pain or concerning symptoms affecting activity?"
        value={safety}
        choices={safetyChoices}
        change={setSafety}
      />
      <button type="button" className="first-base-primary" onClick={review}>
        Preview my first week
      </button>
    </div>
  );
}

function weekChange(action: Extract<LearnToRunAction, { kind: "check" }>): string {
  if (action.choice === "easier")
    return "Each outing has one fewer repetition. Your run and walk intervals stay familiar.";
  if (action.feedback.changedIntervals?.length)
    return "Your outings count. Repeat the planned intervals comfortably before moving on to base building.";
  if (action.feedback.completion === "travel_miss")
    return "Repeat the same outings on your usual days. The missed outing adds no extra time to this week.";
  if (action.feedback.completion === "incomplete")
    return "Repeat the planned outings on your usual days. Only full, comfortable weeks count toward the base-building check.";
  return "Repeat the same outings on your usual days to build a comfortable rhythm.";
}

function CheckIn({
  today,
  current,
  onReview,
  onCancel,
}: {
  today: DateOnly;
  current: SavedLearnToRun;
  onReview: (action: LearnToRunAction) => void;
  onCancel: () => void;
}) {
  const evidence = useTrainingCheck();
  const allLinked = current.week.workouts.every(({ date }) => {
    const answer = evidence?.assessments?.get(date);
    return answer ? answer === "as_planned" : (evidence?.linkedMinutes.get(date) ?? 0) * 60 >= current.week.totalSeconds;
  });
  const shortened = current.week.workouts.some(({ date }) => evidence?.assessments?.get(date) === "shortened");
  const [changedIntervals, setChangedIntervals] = useState<DateOnly[]>([]);
  const [chosenCompletion, setCompletion] = useState<LearnToRunFeedback["completion"] | "">();
  const pending = current.week.workouts.some(({ date }) => evidence?.assessments?.get(date) === "matched");
  const completion = shortened ? "incomplete" : pending ? "" : chosenCompletion ?? (allLinked ? "all" : "");
  const [feeling, setFeeling] = useState<LearnToRunFeedback["feeling"] | "">("");
  const [repeatable, setRepeatable] = useState("");
  const [safety, setSafety] = useState<LearnToRunFeedback["safety"] | "">("");
  const [choice, setChoice] = useState<"repeat" | "easier">("repeat");
  const [walking, setWalking] = useState("");
  const restart =
    completion === "none" && today > current.week.workouts[current.week.workouts.length - 1].date;
  const attempted = completion !== "none" && completion !== "unknown" && completion !== "";
  const offerEasier =
    attempted && (feeling === "difficult" || repeatable === "no") && current.week.repetitions > 1;
  const nextChoice = offerEasier ? (repeatable === "no" ? "easier" : choice) : "repeat";
  return (
    <div className="first-base-form">
      <h2>How did your week feel?</h2>
      <p>
        Think about the three outings starting {shortDate(current.week.workouts[0].date)}. Include any you did
        without a watch.
      </p>
      {pending || shortened ? <p>{pending ? "Review your matched outings above." : "Your shortened outing counts toward this week’s activity."}</p>
        : <details open={!allLinked || completion !== "all"}><summary>{allLinked ? "Three planned outings logged · Edit" : "Your outings this week"}</summary>
      <Answer
        label="Which outings did you complete?"
        value={completion}
        change={(value) => {
          if (value === "none" || completion === "none") {
            setWalking("");
            setSafety("");
            setFeeling("");
            setRepeatable("");
          }
          setChangedIntervals([]);
          setCompletion(value);
        }}
        choices={[
          ["all", "All three as planned"],
          ["travel_miss", "Two, with one missed for travel or scheduling"],
          ["incomplete", "I tried some outings but did fewer or shorter ones"],
          ["none", "None yet"],
          ["unknown", "Unsure"],
        ]}
      />
      </details>}
      {attempted && <details>
        <summary>Different walk breaks?{changedIntervals.length ? " · " + changedIntervals.length + " changed" : ""}</summary>
        <p>Check each day you changed your {current.week.runSeconds} sec run / {current.week.walkSeconds} sec walk rhythm. The time still counts.</p>
        {current.week.workouts.map(({ date }) => <label key={date}>
          <input type="checkbox" checked={changedIntervals.includes(date)}
            onChange={e => setChangedIntervals(e.target.checked ? [...changedIntervals, date] : changedIntervals.filter(d => d !== date))} />
          {shortDate(date)}
        </label>)}
      </details>}
      {restart && (
        <fieldset>
          <legend>Start again on fresh dates</legend>
          <p>Keep the same three outings on your usual days. You can review the dates before accepting.</p>
          <Answer
            label={`Can you comfortably walk for ${duration(current.week.totalSeconds)} at a time now?`}
            value={walking}
            choices={yesNo}
            change={setWalking}
          />
        </fieldset>
      )}
      {attempted && (
        <>
          <Answer
            quick={Boolean(evidence)} label="How did the outings feel overall?"
            value={feeling}
            change={setFeeling}
            choices={[
              ["comfortable", "Comfortable"],
              ["difficult", "Unusually difficult"],
              ["unknown", "Unsure"],
            ]}
          />
          <Answer
            quick={Boolean(evidence)} label={
              completion === "incomplete"
                ? "Could you comfortably repeat all three outings at their full planned duration?"
                : "Could you comfortably repeat that week?"
            }
            value={repeatable}
            choices={yesNo}
            change={setRepeatable}
          />
        </>
      )}
      <Answer
        quick={Boolean(evidence)} label="Any unusual pain or concerning symptoms now?"
        value={safety}
        choices={safetyChoices}
        change={setSafety}
      />
      {offerEasier && (
        <Answer
          label="Which week would you like to preview?"
          value={nextChoice}
          choices={
            repeatable === "no"
              ? [["easier", "Try one fewer repetition per outing"]]
              : [
                  ["repeat", "Repeat this week’s intervals"],
                  ["easier", "Try one fewer repetition per outing"],
                ]
          }
          change={(answer) => setChoice(answer || "repeat")}
        />
      )}
      <div className="first-base-actions">
        <button
          type="button"
          className="first-base-primary"
          onClick={() =>
            onReview(
              restart
                ? {
                    kind: "restart",
                    completion: "none",
                    comfortableWalking: walking === "" ? null : walking === "yes",
                    safety: safety || "unknown",
                  }
                : {
                    kind: "check",
                    feedback: {
                      completion: completion || "unknown",
                      ...(changedIntervals.length && { changedIntervals }),
                      feeling: feeling || "unknown",
                      repeatable: repeatable === "" ? null : repeatable === "yes",
                      safety: safety || "unknown",
                    },
                    choice: nextChoice,
                  },
            )
          }
        >
          {restart ? "Preview on fresh dates" : "Review next week"}
        </button>
        <button type="button" onClick={onCancel}>
          Back to saved week
        </button>
      </div>
    </div>
  );
}

interface Props {
  today: DateOnly;
  client?: LearnToRunClient;
  profile?: RunnerStartingPoint | null;
  activePlanId?: TrainingPlanId | null;
  requireCreditedBaseHandoff?: boolean;
  onOpenBaseWeek?: (entry?: FirstBaseWeekEntry) => void;
  baseWeekActive?: boolean;
  onOpenTwoDayWeek?: () => void;
}

type Preview = { action: LearnToRunAction; plan: SavedLearnToRun; date: DateOnly; id: string };

export default function LearnToRunRehearsal({ today, client, profile, activePlanId, baseWeekActive, onOpenBaseWeek, onOpenTwoDayWeek, requireCreditedBaseHandoff = false }: Props) {
  const shared = useTrainingCheck();
  const direct = Boolean(shared);
  const reportUnconfirmedSave = shared?.reportUnconfirmedSave;
  const publishWeek = useContext(PublishWeekContext);
  const [saved, setSaved] = useState<SavedLearnToRun | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [loading, setLoading] = useState(Boolean(client));
  const [error, setError] = useState("");
  const [checking, setChecking] = useState(false);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [hold, setHold] = useState("");
  const [suggestBase, setSuggestBase] = useState(false);
  const [saving, setSaving] = useState(false);
  const [justActivated, setJustActivated] = useState(false);
  const savingLock = useRef(false);
  const previewHeading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    setJustActivated(false);
  }, [client, activePlanId]);
  useEffect(() => {
    if (preview) previewHeading.current?.focus();
  }, [preview]);
  useEffect(() => {
    if (!client) return;
    let active = true;
    void client
      .load()
      .then((record) => {
        if (active) {
          reportUnconfirmedSave?.(false);
          setSaved(record);
          const last = record?.week.workouts.at(-1);
          setChecking(Boolean(direct && last && today >= last.date && !record?.baseCheckAvailable));
          setLoading(false);
        }
      })
      .catch(() => {
        if (active) {
          setError("Your saved week could not be loaded.");
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, [client, attempt, direct, reportUnconfirmedSave, today]);

  function review(action: LearnToRunAction) {
    const result = evaluateLearnToRun(saved, action, today);
    if (result.kind === "hold") {
      setHold(result.reason);
      setSuggestBase(
        action.kind === "start" &&
          action.input.startingPoint === "regular" &&
          action.input.safety !== "concern",
      );
      return;
    }
    setHold("");
    setSuggestBase(false);
    setPreview({ action, plan: result.plan, date: today, id: crypto.randomUUID() });
  }
  async function accept() {
    if (!preview || savingLock.current) return;
    if (preview.date !== today) {
      setPreview(null);
      setHold("The date changed. Review your week again for current workout dates.");
      return;
    }
    savingLock.current = true;
    setSaving(true);
    try {
      const accepted = client
        ? await publishWeek(() => client.save(saved?.revision ?? 0, preview.action, preview.date, preview.id), plan => ({
            planId: developmentWeekPlanIds.learnToRun, phase: "learn_to_run",
            outings: plan.week.workouts.map(({ date }) => ({ date, kind: "walk_run", seconds: plan.week.totalSeconds })),
          }))
        : preview.plan;
      setSaved(accepted);
      if (client && activePlanId === null) setJustActivated(true);
      setPreview(null);
      setChecking(false);
      setHold("");
    } catch {
      reportUnconfirmedSave?.(true);
      setError("The save could not be confirmed. Reload your account to see which week is saved.");
      setPreview(null);
    } finally {
      savingLock.current = false;
      setSaving(false);
    }
  }
  function cancelReview() {
    setPreview(null);
    setHold("");
    setSuggestBase(false);
    setChecking(false);
  }
  function baseInvitation(record: SavedLearnToRun, pending?: Preview) {
    const { week } = record;
    if (!learnToRunHandoffIsCurrent(record, today)) {
      return <p>Check in on your current run/walk week before moving into base building.</p>;
    }
    return (
      <div>
        <p>
          You have reported two comfortable weeks. When you feel ready, review your routine for base building.
          Your run/walk intervals took {duration(week.totalSeconds - 600)} per outing, plus 10 min of warm-up
          and cool-down walking.
        </p>
        {onOpenBaseWeek && (
          <button type="button" disabled={saving} onClick={() => {
            if (!saved) return;
            if (pending && pending.date !== today) {
              setPreview(null);
              setHold("The date changed. Review your check-in again before exploring base building.");
              return;
            }
            onOpenBaseWeek({
              routine: learnToRunBaseHandoff(record),
              starterRevision: saved.revision,
              ...(pending?.action.kind === "check" ? { pendingCheck: pending.action } : {}),
            });
          }}>
            Explore a first base week
          </button>
        )}
      </div>
    );
  }
  const lastOuting = saved?.week.workouts[saved.week.workouts.length - 1];
  const otherPlanActive = activePlanId != null && activePlanId !== developmentWeekPlanIds.learnToRun;
  const isActive = activePlanId === developmentWeekPlanIds.learnToRun || (activePlanId === null && justActivated);
  const canActivate = client && activePlanId === null && !isActive && lastOuting && today <= lastOuting.date;
  if (loading) return <p role="status">Loading your saved week…</p>;
  if (baseWeekActive) {
    return <section className="first-base-week" aria-label="Learn to run">
      <h2>Your run/walk training</h2>
      <p>Your base-building week is active. Continue your check-ins there.</p>
      {onOpenBaseWeek && <button type="button" onClick={() => onOpenBaseWeek()}>Open base building</button>}
      {saved && <details><summary>Previous run/walk schedule</summary><Schedule week={saved.week} /></details>}
    </section>;
  }
  if (otherPlanActive) {
    return <section className="first-base-week" aria-label="Learn to run">
      <h2>Run/walk training</h2>
      <p>You already have an active training plan. Open Plan to see your scheduled workouts. You can start a run/walk week when your schedule is free.</p>
      {saved && <details><summary>Previously saved run/walk week</summary><Schedule week={saved.week} /></details>}
    </section>;
  }
  if (error)
    return (
      <div className="first-base-week" role="alert">
        <p>{error}</p>
        <button
          type="button"
          onClick={() => {
            setError("");
            setLoading(true);
            cancelReview();
            setAttempt(attempt + 1);
          }}
        >
          Reload saved week
        </button>
      </div>
    );

  return (
    <section className="first-base-week" aria-label="Learn to run">
      {(!saved || checking) && (
        <div hidden={Boolean(hold || preview)}>
          {saved ? (
            <CheckIn today={today} current={saved} onReview={review} onCancel={cancelReview} />
          ) : (
            <Intake profile={profile} onReview={review} />
          )}
        </div>
      )}
      {hold && (
        <div role="status">
          <p>{hold}</p>
          {suggestBase && onOpenTwoDayWeek && (
            <button type="button" onClick={onOpenTwoDayWeek}>
              Keep my two usual runs
            </button>
          )}
          {suggestBase && !requireCreditedBaseHandoff &&
            (onOpenBaseWeek ? (
              <button type="button" onClick={() => onOpenBaseWeek()}>
                Explore a first base week
              </button>
            ) : (
              <p>Runner Setup also offers a first base week for an established three-day routine.</p>
            ))}
          <button
            type="button"
            onClick={() => {
              setHold("");
              setSuggestBase(false);
            }}
          >
            Review answers
          </button>
          {saved && (
            <button type="button" onClick={cancelReview}>
              Back to saved week
            </button>
          )}
        </div>
      )}
      {saving && <CheckProgress>Saving your week…</CheckProgress>}
      {preview && (
        <section aria-label="Run/walk week preview">
          <h2 tabIndex={-1} ref={previewHeading}>
            {preview.action.kind === "activate" ? "Use your saved week" :
              preview.action.kind === "start" ? "Your first week preview" : "Your next week preview"}
          </h2>
          {preview.action.kind === "check" && <p>{weekChange(preview.action)}</p>}
          {preview.action.kind === "restart" && (
            <p>
              Your outings move to fresh dates on your usual days. The intervals and total time stay the same.
            </p>
          )}
          <Schedule week={preview.plan.week} />
          {preview.plan.baseCheckAvailable && baseInvitation(preview.plan, preview)}
          <div className="first-base-actions">
            <button
              type="button"
              className="first-base-primary"
              disabled={saving}
              onClick={() => void accept()}
            >
              {saving ? "Saving…" : preview.action.kind === "activate" ? "Make this my active week" : "Accept this week"}
            </button>
            <button type="button" disabled={saving} onClick={cancelReview}>
              {saved ? "Keep my saved week" : "Back to setup"}
            </button>
          </div>
        </section>
      )}
      {saved && !checking && !preview && !hold && (
        <section aria-label="Accepted run/walk week">
          <h2>Your saved run/walk week</h2>
          <Schedule week={saved.week} />
          <p>{isActive ? "This week is active on Home, Plan and Track."
            : client ? "Your run/walk week is saved." : "Accepted for this preview session."}</p>
          {canActivate && <button type="button" onClick={() => review({ kind: "activate" })}>
            Review this week for Home, Plan and Track
          </button>}
          {saved.baseCheckAvailable && baseInvitation(saved)}
          {!saved.baseCheckAvailable && qualifyingFirstBaseWeekIndices(learnToRunBaseHandoff(saved).weeks.map(week => week.outcome)).length === 1 && (
            <p>One comfortable week counts. Check in after another full, comfortable week to explore base building.</p>
          )}
          {lastOuting &&
            (today >= lastOuting.date ? (
              <button type="button" className="first-base-primary" onClick={() => setChecking(true)}>
                Check in on this week
              </button>
            ) : (
              <p>
                Check in after your last outing on {weekdayName(lastOuting.day)}, {shortDate(lastOuting.date)}
                .
              </p>
            ))}
        </section>
      )}
    </section>
  );
}
