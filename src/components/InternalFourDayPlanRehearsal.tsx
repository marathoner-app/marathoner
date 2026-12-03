import { useState } from "react";
import {
  fourDayCalendars,
  fourDayNames,
  trainingMiles,
  type FourDayCalendar,
  type FourRuns,
} from "../domain/training/fourDayCalendar";
import {
  evaluateFourDayPlans,
  type FourDayFitResult,
  type FourDayOption,
} from "../domain/training/fourDayFit";
import type { FourDayPriority } from "../domain/training/fourDayWeekChange";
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
  inputs: FourDayIntakeValues;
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
}: {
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

export default function InternalFourDayPlanRehearsal() {
  const [comparison, setComparison] = useState<Comparison | null>(null);
  const [review, setReview] = useState<FourDayOption | null>(null);
  const [priority, setPriority] = useState<FourDayPriority | "">("");
  const [approved, setApproved] = useState<ApprovedChoice | null>(null);
  const [selectedWeek, setSelectedWeek] = useState(1);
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

  function approveChoice() {
    if (!comparison || !review || !priority) return;
    setApproved({ calendar: review.calendar, priority, inputs: comparison.inputs });
    setApprovalRevision((revision) => revision + 1);
    setSelectedWeek(1);
    clearComparison();
    setMessage("Four-day plan accepted for this rehearsal.");
  }

  function applyWeek(newMiles: FourRuns) {
    setApproved((current) => {
      if (!current) return null;
      const weeks = current.calendar.weeks.map((week) =>
        week.number === selectedWeek ? { ...week, miles: newMiles } : week,
      );
      return { ...current, calendar: { ...current.calendar, weeks } };
    });
    setApprovalRevision((revision) => revision + 1);
    setMessage(`Accepted the change to week ${selectedWeek}.`);
  }

  function choices(options: readonly FourDayOption[]) {
    if (!comparison) return null;
    return (
      <div className="four-day-choices">
        {options.map((option) => (
          <OpeningChoice
            key={calendarName(option.calendar)}
            option={option}
            comparison={comparison}
            onReview={() => reviewOption(option)}
          />
        ))}
      </div>
    );
  }

  return (
    <section
      className="internal-plan-rehearsal four-day-rehearsal"
      aria-label="Four-day marathon plan rehearsal"
    >
      <h2>Four-day marathon plan rehearsal</h2>
      <p>
        Compare 20 weeks of easy running. Accepting a plan or changing a week lasts until you leave
        this rehearsal.
      </p>
      <FourDayIntake onCompare={compare} onEdit={clearComparison} />
      {comparison && (
        <section aria-label="Four-day plan comparison">
          {comparison.result.inputIssues.map((issue) => (
            <p key={issue}>{issue}</p>
          ))}
          {!comparison.result.inputIssues.length && (
            <>
              <h3>
                {comparison.result.recommended.length
                  ? "Closest compatible openings"
                  : "No compatible four-day opening"}
              </h3>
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
                {approved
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
            pace={approved.inputs.fit.elapsedSecondsPerMile}
          />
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
            secondsPerMile={approved.inputs.fit.elapsedSecondsPerMile ?? null}
            minuteLimits={approved.inputs.fit.dayLimitsMinutes}
            asOfDate={approved.inputs.fit.earliestStartDate}
            onApply={applyWeek}
          />
        </section>
      )}
    </section>
  );
}
