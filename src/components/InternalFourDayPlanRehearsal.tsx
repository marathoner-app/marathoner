import MarathonOpening from "./MarathonOpening";
import PathwayTrainingCheck from "./PathwayTrainingCheck";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  restoreFourDayCalendar,
  type FourDayMutation,
  type SavedFourDayPlan,
} from "../domain/training/fourDayAccountPlan";
import {
  createIanaTimeZone,
  dateOnlyInTimeZone,
  type IanaTimeZone,
} from "../domain/training/dates";
import type { FourDayAccountPlanClient } from "../services/fourDayAccountPlanClient";
import {
  fourDayCalendars,
  fourDayNames,
  trainingMiles,
  type FourDayCalendar,
} from "../domain/training/fourDayCalendar";
import {
  evaluateFourDayPlans,
  type FourDayFitResult,
  type FourDayOption,
} from "../domain/training/fourDayFit";
import type { FourDayLimits, FourDayPriority } from "../domain/training/fourDayWeekChange";
import FourDayCalendarReview from "./FourDayCalendarReview";
import FourDayIntake, { type FourDayIntakeValues } from "./FourDayIntake";
import InternalFourDayWeekChange from "./InternalFourDayWeekChange";
import "./InternalPlanProposalRehearsal.css";
import "./InternalFourDayPlanRehearsal.css";

interface Comparison {
  result: FourDayFitResult;
  inputs: FourDayIntakeValues;
}

interface ApprovedChoice {
  calendar: FourDayCalendar;
  priority: FourDayPriority;
  elapsedSecondsPerMile: number | null;
  dayLimitsMinutes: FourDayLimits;
  rehearsalDate?: string;
}

function calendarName(calendar: FourDayCalendar) {
  const [weekly, long] = calendar.opening.split("/");
  return `${weekly} miles with a ${long}-mile Sunday · ${calendar.split === "similar" ? "similar shorter runs" : "longer Thursdays"}`;
}

const priorityLabels = {
  weeklyMiles: "Preserve the planned weekly miles",
  longRun: "Preserve the scheduled Sunday long run",
};

const miles = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });
const delta = new Intl.NumberFormat("en-US", {
  maximumFractionDigits: 2,
  signDisplay: "exceptZero",
});

function OpeningChoice({
  option,
  comparison,
  onReview,
  personal,
}: {
  personal?: boolean;
  option: FourDayOption;
  comparison: Comparison;
  onReview: () => void;
}) {
  const { calendar } = option;
  const opening = calendar.weeks[0];
  const heading =
    option.priority === "weeklyMiles"
      ? "Closer to your weekly miles"
      : option.priority === "longRun" && option.comparison.longRunDelta === 0
        ? "Keeps your usual Sunday long run"
        : option.priority === "longRun"
          ? "Closer to your usual Sunday long run"
          : calendarName(calendar);
  if (personal) {
    const peak = (indexes: number[]) => {
      const distance = Math.max(...calendar.weeks.filter(w => !w.race).flatMap(w => indexes.map(i => w.miles[i])));
      const pace = comparison.inputs.fit.elapsedSecondsPerMile;
      return distance + " mi" + (pace ? " · about " + Math.ceil(distance * pace / 60) + " min" : "");
    };
    const same = option.comparison.dayDeltas.every(change => change === 0);
    const note = same ? "Keep your usual distances." : option.priority ? heading :
      calendar.split === "similar" ? "Similar shorter runs." : "More miles on Thursdays.";
    return <MarathonOpening title={"Four days · " + trainingMiles(opening) + " miles"} note={note}
      runs={opening.dates.map((date, i) => ({ date, usual: comparison.inputs.fit.usualMiles[i], target: opening.miles[i] + " mi" }))}
      weekday={peak([0, 1])} sunday={peak([3])}>
      <button type="button" aria-label={"Review " + calendarName(calendar)} onClick={onReview}>Review four days</button>
    </MarathonOpening>;
  }
  return (
    <article>
      <h4>{heading}</h4>
      {option.priority && <p>{calendarName(calendar)}</p>}
      <p>
        Usual {miles.format(comparison.inputs.fit.usualMiles.reduce((a, b) => a + b, 0))} mi →
        opening {trainingMiles(opening)} mi ({delta.format(option.comparison.weeklyDelta)} mi).
      </p>
      <ul>
        {fourDayNames.map((day, i) => (
          <li key={day}>
            {day}: {miles.format(comparison.inputs.fit.usualMiles[i])} → {opening.miles[i]} mi (
            {delta.format(option.comparison.dayDeltas[i])} mi)
          </li>
        ))}
      </ul>
      <button type="button" onClick={onReview}>
        Review {calendarName(calendar)}
      </button>
    </article>
  );
}

function FirstConflict({ comparison }: { comparison: Comparison }) {
  const closest = [...comparison.result.unavailable].sort((a, b) =>
    Math.abs(a.comparison.weeklyDelta) - Math.abs(b.comparison.weeklyDelta) ||
    Math.abs(a.comparison.longRunDelta) - Math.abs(b.comparison.longRunDelta))[0];
  const conflict = closest?.conflicts[0];
  if (!conflict) return null;
  return <p>{conflict.week && "Week " + conflict.week + " · "}{conflict.date} {conflict.reason}
    {conflict.estimatedMinutes !== undefined && " About " + miles.format(conflict.estimatedMinutes) +
      " min needed, " + conflict.limitMinutes + " min available."}</p>;
}

export function FourDayOptions({ comparison, reviewOption, personal }: {
  personal?: boolean;
  comparison: Comparison; reviewOption: (option: FourDayOption) => void;
}) {
  function choices(options: readonly FourDayOption[]) {
    return (
      <div className="four-day-choices">
        {options.map((option) => (
          <OpeningChoice
            key={calendarName(option.calendar)}
            option={option}
            personal={personal}
            comparison={comparison}
            onReview={() => reviewOption(option)}
          />
        ))}
      </div>
    );
  }

  return <>
    {comparison.result.inputIssues.map((issue) => (
      <p key={issue}>{issue}</p>
    ))}
    {!comparison.result.inputIssues.length && (
      <>
        {(!personal || !comparison.result.recommended.length) && <h3>
          {comparison.result.recommended.length
            ? "Closest compatible openings"
            : "No compatible four-day opening"}
        </h3>}
        {personal && !comparison.result.recommended.length && <FirstConflict comparison={comparison} />}
        {choices(comparison.result.recommended)}
        {comparison.result.alternatives.length > 0 && (
          <details>
            <summary>Other compatible openings and weekday splits</summary>
            {choices(comparison.result.alternatives)}
          </details>
        )}
        {comparison.result.unavailable.length > 0 && (
          <details open={!comparison.result.recommended.length}>
            <summary>Why other calendars do not fit</summary>
            {comparison.result.unavailable.map(({ calendar, conflicts }) => (
              <details key={calendarName(calendar)}>
                <summary>
                  {calendarName(calendar)} ({conflicts.length} concerns)
                </summary>
                <ul>
                  {conflicts.map((conflict, i) => (
                    <li key={i}>
                      {conflict.week ? `Week ${conflict.week}. ` : ""}
                      {conflict.date && `${conflict.date}. `}
                      {conflict.reason}
                      {conflict.miles !== undefined && ` ${conflict.miles} mi.`}
                      {conflict.estimatedMinutes !== undefined &&
                        ` Estimated ${miles.format(conflict.estimatedMinutes)} min, available ${conflict.limitMinutes} min.`}
                    </li>
                  ))}
                </ul>
              </details>
            ))}
          </details>
        )}
      </>
    )}
  </>;
}

type AccountLoad =
  | { kind: "loading" }
  | { kind: "session" }
  | { kind: "ready"; plan: SavedFourDayPlan | null }
  | { kind: "error"; message: string };

function loadErrorMessage(error: unknown) {
  const code = error instanceof Error && "code" in error ? error.code : undefined;
  if (code === "functions/unauthenticated")
    return "Sign in again to open your saved four-day plan.";
  if (code === "functions/permission-denied")
    return "Account saving is unavailable for this account or development environment.";
  if (code === "functions/not-found")
    return "The four-day plan service is unavailable in this environment.";
  if (code === "functions/failed-precondition")
    return "Your saved four-day plan needs an updated version of Marathoner or a repair before it can be opened.";
  if (
    error instanceof Error &&
    /saved four-day plan format|saved four-day plan is incomplete/.test(error.message)
  ) {
    return "This saved four-day plan could not be read by this version of Marathoner.";
  }
  return "Your saved four-day plan could not be loaded. Check your connection and try again.";
}

export default function InternalFourDayPlanRehearsal({
  account, fromPlan = false,
}: {
  fromPlan?: boolean;
  account?: { ownerId: string; client: FourDayAccountPlanClient; timeZone?: IanaTimeZone };
} = {}) {
  if (account)
    return (
      <AccountWorkspace
        fromPlan={fromPlan}
        key={account.ownerId}
        client={account.client}
        timeZone={account.timeZone ?? createIanaTimeZone("UTC")}
      />
    );
  return <FourDayWorkspace fromPlan={fromPlan} />;
}

function AccountWorkspace({
  fromPlan,
  client,
  timeZone,
}: {
  fromPlan: boolean;
  client: FourDayAccountPlanClient;
  timeZone: IanaTimeZone;
}) {
  const [loaded, setLoaded] = useState<AccountLoad>({ kind: "loading" });
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);

  useEffect(() => {
    let current = true;
    void client
      .load()
      .then((plan) => {
        if (current) setLoaded({ kind: "ready", plan });
      })
      .catch((error) => {
        if (current) setLoaded({ kind: "error", message: loadErrorMessage(error) });
      });
    return () => {
      current = false;
    };
  }, [client, loadAttempt]);

  async function save(mutation: FourDayMutation): Promise<boolean> {
    if (loaded.kind !== "ready" || savingRef.current) return false;
    savingRef.current = true;
    setSaving(true);
    try {
      const plan = await client.save(loaded.plan?.revision ?? 0, mutation, crypto.randomUUID());
      setLoaded({ kind: "ready", plan });
      return true;
    } catch (error) {
      const conflict =
        error instanceof Error && "code" in error && error.code === "functions/aborted";
      setLoaded({
        kind: "error",
        message: conflict
          ? "Your saved four-day plan changed in another session. Reload it before reviewing a change."
          : "The save could not be confirmed. Reload your saved plan to see which changes arrived.",
      });
      return false;
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  function reload() {
    setLoaded({ kind: "loading" });
    setLoadAttempt((attempt) => attempt + 1);
  }
  if (loaded.kind === "session")
    return (
      <>
        <button type="button" onClick={reload}>
          Return to my saved four-day plan
        </button>
        <FourDayWorkspace />
      </>
    );
  if (loaded.kind === "ready") {
    return (
      <FourDayWorkspace
        fromPlan={fromPlan}
        savedPlan={loaded.plan}
        save={save}
        saving={saving}
        currentDate={() => dateOnlyInTimeZone(new Date(), timeZone)}
      />
    );
  }
  return (
    <section
      className="internal-plan-rehearsal four-day-rehearsal"
      aria-label="Four-day marathon plan rehearsal"
    >
      <h2>Four-day marathon plan rehearsal</h2>
      {loaded.kind === "loading" ? (
        <p role="status">Loading your saved four-day plan…</p>
      ) : (
        <>
          <p role="alert">{loaded.message}</p>
          <button type="button" onClick={reload}>
            Reload saved plan
          </button>{" "}
          <button type="button" onClick={() => setLoaded({ kind: "session" })}>
            Open session-only preview
          </button>
        </>
      )}
    </section>
  );
}

function FourDayWorkspace({
  fromPlan = false,
  savedPlan,
  save,
  saving = false,
  currentDate,
}: {
  fromPlan?: boolean;
  currentDate?: () => string;
  savedPlan?: SavedFourDayPlan | null;
  save?: (mutation: FourDayMutation) => Promise<boolean>;
  saving?: boolean;
}) {
  const [comparison, setComparison] = useState<Comparison | null>(null);
  const [review, setReview] = useState<FourDayOption | null>(null);
  const [priority, setPriority] = useState<FourDayPriority | "">("");
  const [sessionChoice, setSessionChoice] = useState<ApprovedChoice | null>(null);
  const approved = useMemo<ApprovedChoice | null>(
    () =>
      savedPlan
        ? {
            calendar: restoreFourDayCalendar(savedPlan),
            priority: savedPlan.priority,
            elapsedSecondsPerMile: savedPlan.elapsedSecondsPerMile,
            dayLimitsMinutes: savedPlan.dayLimitsMinutes,
          }
        : sessionChoice,
    [savedPlan, sessionChoice],
  );
  const [selectedWeek, setSelectedWeek] = useState(() => {
    const today = currentDate?.();
    return approved?.calendar.weeks.find(w => today && w.dates[0] <= today && w.dates[3] >= today)?.number ?? 1;
  });
  const [approvalRevision, setApprovalRevision] = useState(0);
  const [message, setMessage] = useState("");

  function clearComparison() {
    setComparison(null);
    setReview(null);
    setPriority("");
    setMessage("");
  }

  function compare(inputs: FourDayIntakeValues) {
    clearComparison();
    const calendars = fourDayCalendars(inputs.raceDate);
    if (calendars.length === 0) {
      setMessage(
        "These calendars end on a Sunday. Choose a Sunday race to compare their opening weeks.",
      );
      return;
    }
    setComparison({ inputs, result: evaluateFourDayPlans(calendars, inputs.fit) });
  }

  function reviewOption(option: FourDayOption) {
    setMessage("");
    setReview(option);
    setPriority(option.priority ?? "");
  }

  async function approveChoice() {
    if (!comparison || !review || !priority) return;
    const { calendar } = review;
    const { fit, raceDate } = comparison.inputs;
    if (save) {
      const confirmed = await save({
        kind: "accept",
        opening: calendar.opening,
        split: calendar.split,
        priority,
        raceDate,
        fit,
      });
      if (!confirmed) return;
    } else {
      setSessionChoice({
        calendar,
        priority,
        elapsedSecondsPerMile: fit.elapsedSecondsPerMile ?? null,
        dayLimitsMinutes: fit.dayLimitsMinutes,
        rehearsalDate: fit.earliestStartDate,
      });
    }
    setApprovalRevision((revision) => revision + 1);
    setSelectedWeek(1);
    clearComparison();
    setMessage(
      save ? "Four-day plan saved to your account." : "Four-day plan accepted for this rehearsal.",
    );
  }

  async function applyWeek(change: Extract<FourDayMutation, { kind: "apply" }>) {
    if (save) {
      if (!(await save(change))) return;
    } else {
      setSessionChoice((current) => {
        if (!current) return null;
        const weeks = current.calendar.weeks.map((week) =>
          week.number === change.weekNumber ? { ...week, miles: change.proposedMiles } : week,
        );
        return { ...current, calendar: { ...current.calendar, weeks } };
      });
    }
    setApprovalRevision((revision) => revision + 1);
    setMessage(
      save
        ? `Saved the change to week ${change.weekNumber}.`
        : `Accepted the change to week ${change.weekNumber}.`,
    );
  }

  const weekReview = approved && <>
    <label>
      Week to check
      <select
        value={selectedWeek}
        onChange={(event) => {
          setSelectedWeek(Number(event.target.value));
          setMessage("");
        }}
      >
        {approved.calendar.weeks.map((week) => (
          <option key={week.number} value={week.number}>
            Week {week.number} · {week.dates[0]} · {trainingMiles(week)} training miles
          </option>
        ))}
      </select>
    </label>
    <InternalFourDayWeekChange
      key={`${approvalRevision}-${selectedWeek}`}
      week={approved.calendar.weeks[selectedWeek - 1]}
      priority={approved.priority}
      accountMode={Boolean(save)}
      secondsPerMile={approved.elapsedSecondsPerMile}
      minuteLimits={approved.dayLimitsMinutes}
      asOfDate={approved.rehearsalDate}
      currentDate={currentDate}
      onApply={applyWeek}
    />
  </>;
  return (
    <section
      className="internal-plan-rehearsal four-day-rehearsal"
      aria-label="Four-day marathon plan rehearsal"
    >
      <h2>Four-day marathon plan rehearsal</h2>
      <p>
        {save
          ? "Compare 20 weeks of easy running. Your account saves the four-day plan, scheduling priority and weekly changes you accept here."
          : "Compare 20 weeks of easy running. Accepting a plan or changing a week lasts until you leave this rehearsal."}
      </p>
      {saving && <p role="status">Saving your four-day plan…</p>}
      <fieldset className="four-day-workspace" disabled={saving}>
        <FourDayIntake
          accountToday={currentDate?.()}
          onCompare={compare}
          onEdit={clearComparison}
        />
        {comparison && (
          <section aria-label="Four-day plan comparison">
            <FourDayOptions comparison={comparison} reviewOption={reviewOption} />
            {review && (
              <section aria-label="Calendar preview">
                <h3>{calendarName(review.calendar)}</h3>
                <FourDayCalendarReview
                  calendar={review.calendar}
                  pace={comparison.inputs.fit.elapsedSecondsPerMile}
                />
                <label>
                  Priority when a week gets busy
                  <select
                    value={priority}
                    onChange={(event) => setPriority(event.target.value as FourDayPriority | "")}
                  >
                    <option value="">Choose your priority</option>
                    <option value="weeklyMiles">{priorityLabels.weeklyMiles}</option>
                    <option value="longRun">{priorityLabels.longRun}</option>
                  </select>
                </label>
                <button type="button" disabled={!priority} onClick={approveChoice}>
                  {save
                    ? approved
                      ? "Replace saved four-day plan"
                      : "Save this four-day plan"
                    : approved
                      ? "Replace the four-day plan in this rehearsal"
                      : "Accept plan for this rehearsal"}
                </button>
              </section>
            )}
          </section>
        )}
        <p role="status">{message}</p>
        {approved && (
          <section aria-label="Accepted four-day plan">
            <h3>Accepted four-day plan</h3>
            <p>
              {calendarName(approved.calendar)}. {priorityLabels[approved.priority]}.
            </p>
            <FourDayCalendarReview
              calendar={approved.calendar}
              pace={approved.elapsedSecondsPerMile ?? undefined}
            />
            {fromPlan ? <PathwayTrainingCheck title="Does a workout need to move?" copy="Choose the affected week and compare what fits your available time."
              action="Review a schedule conflict" backLabel="Back to Plan" available evidence={{ days: [], linkedMinutes: new Map() }}>
              {weekReview}
            </PathwayTrainingCheck> : weekReview}
          </section>
        )}
      </fieldset>
    </section>
  );
}
