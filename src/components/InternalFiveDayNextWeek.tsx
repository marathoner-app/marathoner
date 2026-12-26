import { CheckProgress, QuickAnswer } from "./CheckControls";
import { assessmentLabels } from "../domain/training/workoutOutcome";
import { OptionalRunChoices, OptionalSummary } from "./FiveDayOptionalRuns";
import { optionalConflicts, type OptionalDays } from "../domain/training/fiveDayOptional";
import { addDays } from "../domain/training/rehearsalWeekCalendar";
import { useTrainingCheck } from "./trainingCheckContext";
import type { DateOnly } from "../domain/training/dates";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  elapsedFiveDayFollowup, evaluateFiveDayNextWeek, initialFiveDayNextWeekAnswers, type FiveDayNextWeekAnswers,
  type FiveDayNextWeekChoice, type FiveDayNextWeekPreview,
} from "../domain/training/fiveDayNextWeek";
import type { FiveDayNextWeekClient, SavedFiveDayNextWeek } from "../services/fiveDayNextWeekClient";
import type { FiveDayWeekEvidenceSnapshot } from "../services/fiveDayWeekEvidenceClient";

const dateLabel = new Intl.DateTimeFormat("en-US", { weekday: "long", month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
const dateText = (date: string) => dateLabel.format(new Date(date + "T12:00:00Z"));
const titleCase = (day: string) => day.charAt(0).toUpperCase() + day.slice(1);
const miles = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });
const skipReasons = { travel: "Travel", schedule: "Schedule conflict", felt_hard: "Training felt hard", other: "Other" } as const;
type SkipReason = keyof typeof skipReasons;
const growDays = ["tuesday", "wednesday", "thursday"] as const;

function paceLabel(week: FiveDayNextWeekPreview) {
  if (week.elapsedMinutesPerMile === null) return "";
  return ` · Estimated at ${miles.format(week.elapsedMinutesPerMile ?? 10)} min/mi`;
}

function Schedule({ repeat, increase, active = false }: {
  repeat: FiveDayNextWeekPreview; increase?: FiveDayNextWeekPreview | null; active?: boolean;
}) {
  return <table aria-label={active ? (repeat.version === "five-day-next-week@2" ? "Active training week" : "Active practice week") : "Next week comparison"}>
    <thead><tr><th scope="col">Date</th>
      <th scope="col">{active ? "Approved run" : "Repeat this week’s distances"}</th>
      {increase && <th scope="col">Add one easy mile</th>}
    </tr></thead>
    <tbody>{repeat.days.map((day, i) => day.miles > 0 && <tr key={day.date}>
      <th scope="row"><time dateTime={day.date}>{dateText(day.date)}</time></th>
      <td>{day.miles} mi{day.estimatedMinutes !== null && ` · ${day.estimatedMinutes} min`}</td>
      {increase && <td>{increase.days[i].miles} mi{increase.days[i].estimatedMinutes !== null && ` · ${increase.days[i].estimatedMinutes} min`}</td>}
    </tr>)}</tbody>
    <tfoot><tr><th scope="row">Weekly total</th><td>{repeat.totalMiles} mi</td>{increase && <td>{increase.totalMiles} mi</td>}</tr></tfoot>
  </table>;
}

export function ActiveFiveDayNextWeek({ saved }: { saved: SavedFiveDayNextWeek }) {
  const { evidence, answers, week } = saved;
  return <>
    <h3>{week.version === "five-day-next-week@2" ? "Training week" : "Active practice week"} of {dateText(week.startDate)}</h3>
    <p>Weekly goal {week.goalWeeklyMiles} mi · Sunday long run{paceLabel(week)}</p>
    <Schedule repeat={week} active />
    <OptionalSummary start={week.startDate} selection={week.optionalDays} required={week.totalMiles} />
    <details><summary>Previous week’s Training Check</summary>
      <p>Week of {dateText(evidence.weekStart)}. {evidence.requiredCompleted}/{evidence.days.length} prescribed runs completed.
        {" "}{miles.format(evidence.actualMiles)} recorded miles, including {miles.format(evidence.optionalMiles)} optional miles.</p>
      <p>{answers.weekFeel && `The week felt ${answers.weekFeel === "comfortable" ? "comfortable" : "unusually hard"}. `}
        {answers.wouldRepeat && "You said you could repeat these five days."}</p>
      <table aria-label="Previous week’s outings">
        <thead><tr><th scope="col">Outing</th><th scope="col">Planned</th><th scope="col">Recorded</th><th scope="col">Check-in</th></tr></thead>
        <tbody>{evidence.days.map(day => {
          const skip = answers.skips[day.date];
          const outcome = day.workoutAssessment ? assessmentLabels[day.workoutAssessment] : day.status === "skipped" ? "Skipped" : day.creditedRunId ? "Completed" : "Unreported";
          return <tr key={day.date}><th scope="row"><time dateTime={day.date}>{dateText(day.date)}</time></th>
            <td>{day.plannedMiles} mi</td><td>{miles.format(day.recordedMiles)} mi</td>
            <td>{outcome}{skip && ` · ${skipReasons[skip.reason]} · ${skip.affectsNextWeek ? "Continues next week" : "This week only"}`}
              {day.effort && (day.effort === "unusually_hard" ? " · Unusually hard" : " · Manageable")}
              {day.recovery && (day.recovery === "recovered" ? " · Recovered" : " · Still recovering")}
            </td></tr>;
        })}</tbody>
      </table>
    </details>
  </>;
}

type SkipDraft = { reason?: SkipReason; affectsNextWeek?: boolean };

export default function InternalFiveDayNextWeek({ previousRevision, allowOptional, raceReview, client, evidence, onAccepted, reload, editingOuting, today }: {
  previousRevision?: number;
  allowOptional?: boolean;
  raceReview?: ((answers: FiveDayNextWeekAnswers) => ReactNode) | null;
  client: FiveDayNextWeekClient; evidence: FiveDayWeekEvidenceSnapshot;
  onAccepted: (saved: SavedFiveDayNextWeek) => void; reload: () => void; editingOuting: boolean; today?: DateOnly;
}) {
  const [comparing, setComparing] = useState(false);
  const shared = useTrainingCheck();
  const direct = Boolean(shared);
  const [weeklyAnswers, setAnswers] = useState<FiveDayNextWeekAnswers>(initialFiveDayNextWeekAnswers);
  const [fourMileMinutes, setFourMileMinutes] = useState("");
  const [skipDrafts, setSkipDrafts] = useState<Record<string, SkipDraft>>({});
  const [previewEvidence, setPreviewEvidence] = useState<FiveDayWeekEvidenceSnapshot | null>(null);
  const preview = previewEvidence === evidence;
  const result = useRef<HTMLHeadingElement>(null);
  const edit = useRef<HTMLLegendElement>(null);
  useEffect(() => {
    if (direct && preview && !comparing) result.current?.focus();
  }, [preview, direct, comparing]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const saving = useRef(false);
  const missed = evidence.days.filter(day => day.status === "skipped");
  // A corrected run match can remove a skip. Include answers only for currently skipped outings.
  const skips: Record<string, FiveDayNextWeekAnswers["skips"][string]> = {};
  for (const day of missed) {
    const draft = skipDrafts[day.date];
    if (draft?.reason && draft.affectsNextWeek !== undefined) {
      skips[day.date] = { reason: draft.reason, affectsNextWeek: draft.affectsNextWeek };
    }
  }
  const [optionalDays, setOptionalDays] = useState<OptionalDays>();
  const checkingPersonalLimit = evidence.elapsedMinutesPerMile !== undefined && (weeklyAnswers.timeLimitMinutes !== null ||
    Object.values(optionalDays ?? {}).some(limit => limit !== null));
  const answers = { ...weeklyAnswers, skips, ...(optionalDays && { optionalDays }), ...(checkingPersonalLimit && fourMileMinutes !== ""
    ? { elapsedMinutesForFourMiles: Number(fourMileMinutes) } : {}) };
  const check = evaluateFiveDayNextWeek(evidence, answers);
  const start = addDays(evidence.weekStart, 7);
  const conflicts = check.repeat ? optionalConflicts(start, optionalDays, check.repeat.elapsedMinutesPerMile ?? null, today, shared?.days) : [];
  function answer(patch: Partial<FiveDayNextWeekAnswers>) {
    setAnswers(previous => ({ ...previous, ...patch }));
    setPreviewEvidence(null);
  }
  function describeSkip(date: string, patch: SkipDraft) {
    setSkipDrafts(previous => ({ ...previous, [date]: { ...previous[date], ...patch } }));
    setPreviewEvidence(null);
  }
  async function accept(choice: FiveDayNextWeekChoice) {
    if (conflicts.length || !preview || editingOuting || saving.current || (choice === "repeat" ? !check.repeat : !check.increase)) return;
    saving.current = true;
    setBusy(true);
    try {
      onAccepted(await client.save(evidence, answers, choice, crypto.randomUUID(), previousRevision));
    } catch (err) {
      shared?.reportUnconfirmedSave?.(true);
      const stale = err instanceof Error && "code" in err && err.code === "functions/aborted";
      const expired = err instanceof Error && "code" in err && err.code === "functions/failed-precondition" && err.message.includes("follow-up week ended");
      setError(expired ? err.message : stale ? "The week changed while you were comparing it. Reload to review the latest activity and decision."
        : "The decision could not be confirmed. Reload to check which week was saved.");
      setPreviewEvidence(null);
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }
  const late = today && elapsedFiveDayFollowup(evidence.weekStart, today);
  if (late) return <p>{late}</p>;
  if (error) return <div><p role="alert">{error}</p><button type="button" onClick={() => { shared?.reportUnconfirmedSave?.(false); reload(); }}>Reload week decision</button></div>;
  const canCompare = raceReview && !editingOuting && preview && check.repeat && evidence.requiredCompleted === 5 &&
    answers.weekFeel === "comfortable" && answers.wouldRepeat;
  if (comparing && canCompare && raceReview) return <>
    <button type="button" onClick={() => setComparing(false)}>Back to next week</button>
    {raceReview(answers)}
  </>;
  const deciding = direct && preview && check.repeat && !conflicts.length;
  return <>
    <fieldset disabled={busy || editingOuting} hidden={Boolean(deciding)}>
    <legend ref={edit} tabIndex={-1}>Decide next week</legend>
    {direct ? <>
      <QuickAnswer label="How did the week feel?" value={answers.weekFeel ?? ""}
        choices={[["comfortable", "Comfortable"], ["hard", "Unusually hard"]] as const}
        change={weekFeel => answer({ weekFeel })} />
      <QuickAnswer label="Could you repeat these five days?" value={String(answers.wouldRepeat)}
        choices={[["true", "Yes"], ["false", "No"]]}
        change={value => answer({ wouldRepeat: value === "true" })} />
    </> : <>
    <label>How did the week feel?
      <select value={answers.weekFeel ?? ""} onChange={e => answer({ weekFeel: e.target.value === "comfortable" ? "comfortable" : e.target.value === "hard" ? "hard" : null })}>
        <option value="">Choose an answer</option><option value="comfortable">Comfortable</option><option value="hard">Unusually hard</option>
      </select></label>
    <label>Could you repeat these five days?
      <select value={answers.wouldRepeat === null ? "" : String(answers.wouldRepeat)} onChange={e => answer({ wouldRepeat: e.target.value === "" ? null : e.target.value === "true" })}>
        <option value="">Choose an answer</option><option value="true">Yes</option><option value="false">No</option>
      </select></label>
    </>}
    {missed.map(day => {
      const draft = skipDrafts[day.date];
      const name = titleCase(day.day);
      return <div key={day.date}><label>Why did you skip {name}?
        <select value={draft?.reason ?? ""} onChange={e => describeSkip(day.date, { reason: Object.keys(skipReasons).find((k): k is SkipReason => k === e.target.value) })}>
          <option value="">Choose a reason</option>{Object.entries(skipReasons).map(([value, text]) => <option key={value} value={value}>{text}</option>)}
        </select></label>
        {(!direct || draft?.reason) && <label>Does this affect next {name}?
          <select value={draft?.affectsNextWeek?.toString() ?? ""} onChange={e => describeSkip(day.date, { affectsNextWeek: e.target.value === "" ? undefined : e.target.value === "true" })}>
            <option value="">Choose an answer</option><option value="true">Yes</option><option value="false">No</option>
          </select></label>
        }
      </div>;
    })}
    <label>{missed.length || evidence.plannedWeekMiles === 30 ? "Which weekday has a time limit next week?" : "Which weekday has room for another easy mile?"}
        <select value={answers.growDay ?? ""} onChange={e => answer({ growDay: growDays.find(day => day === e.target.value) ?? null, timeLimitMinutes: null, spacingWorks: null })}>
          <option value="">{missed.length || evidence.plannedWeekMiles === 30 ? "No weekday limit" : "Compare a repeat only"}</option>{growDays.map(day => <option key={day} value={day}>{titleCase(day)}</option>)}
        </select></label>
      {answers.growDay && <>
        <label>{titleCase(answers.growDay)} time limit next week in minutes (optional)
          <input type="number" min="0" step="1" value={answers.timeLimitMinutes ?? ""} onChange={e => answer({ timeLimitMinutes: e.target.value === "" ? null : Number(e.target.value) })} />
        </label>
        {!missed.length && evidence.plannedWeekMiles < 30 && <label><input type="checkbox" checked={answers.spacingWorks === true} onChange={e => answer({ spacingWorks: e.target.checked })} /> An extra mile on this day leaves me enough recovery time</label>}
      </>}
    {allowOptional && today && <OptionalRunChoices today={today} start={start} selection={optionalDays}
      change={days => { setOptionalDays(days); setPreviewEvidence(null); }} />}
    {checkingPersonalLimit && <label>Usual elapsed minutes for four easy miles, including stops
          <input type="number" min="0" step="any" value={fourMileMinutes}
            placeholder={evidence.elapsedMinutesPerMile == null ? undefined : String(evidence.elapsedMinutesPerMile * 4)}
            onChange={e => { setFourMileMinutes(e.target.value); setPreviewEvidence(null); }} />
        </label>}
    {conflicts.map(message => <p role="status" key={message}>{message}</p>)}
    {check.reasons.length > 0 && <ul>{check.reasons.map(reason => <li key={reason}>{reason}</li>)}</ul>}
    {!preview && <button className="first-base-primary" type="button" disabled={!check.repeat || !!conflicts.length} onClick={() => setPreviewEvidence(evidence)}>Preview next week</button>}
    </fieldset>
    {preview && check.repeat && !conflicts.length && <fieldset disabled={busy || editingOuting}>
      <section className="check-decision" aria-label="Next week preview">
      <h4 ref={result} tabIndex={-1}>Week of {dateText(check.repeat.startDate)}</h4>
      <p>Current schedule {check.repeat.previousTotalMiles} mi{paceLabel(check.repeat)}</p>
      {missed.length > 0 && <p>
        Skipped this week · {missed.map(day => dateText(day.date)).join(", ")}.
        Next week keeps your usual distances without adding make-up miles.
      </p>}
      {check.increase ? check.increase.days.map(day => {
        const previous = check.repeat?.days.find(run => run.day === day.day);
        return previous && previous.miles !== day.miles && <p key={day.date}><strong>{dateText(day.date)} · {previous.miles} → {day.miles} mi</strong>. Your other runs keep their distances.</p>;
      }) : missed.length === 0 && <p>Repeat the same distances on your usual days.</p>}
      <OptionalSummary start={start} selection={optionalDays} required={check.repeat.totalMiles} increase={check.increase?.totalMiles} />
      <details open={!direct}><summary>Compare the full week</summary><Schedule repeat={check.repeat} increase={check.increase} /></details>
      <button type="button" onClick={() => void accept("repeat")}>Repeat the {check.repeat.totalMiles}-mile week</button>
      {check.increase && <button type="button" onClick={() => void accept("increase")}>Accept the {check.increase.totalMiles}-mile week</button>}
      {canCompare && <button type="button" onClick={() => setComparing(true)}>Compare a marathon date</button>}
      <button type="button" className="check-edit" onClick={() => {
        setPreviewEvidence(null);
        if (direct) requestAnimationFrame(() => edit.current?.focus());
      }}>{direct ? "Edit answers" : "Cancel next week preview"}</button>
      </section></fieldset>}
    {busy && <CheckProgress>Saving the next week…</CheckProgress>}
  </>;
}
