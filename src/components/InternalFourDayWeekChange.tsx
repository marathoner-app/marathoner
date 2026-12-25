import { useTrainingCheck } from "./trainingCheckContext";
import { displayCalendarDate } from "./threeDayCalendarLabels";
import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { fourDayNames, type FourDayWeek } from "../domain/training/fourDayCalendar";
import type { FourDayMutation } from "../domain/training/fourDayAccountPlan";
import {
  previewFourDayWeekChange,
  type FourDayChangeInput,
  type FourDayLimits,
  type FourDayPriority,
  type FourDayWeekReview,
} from "../domain/training/fourDayWeekChange";

interface WeekChangeProps {
  readonly week: FourDayWeek;
  readonly priority: FourDayPriority;
  readonly secondsPerMile: number | null;
  readonly minuteLimits?: FourDayLimits;
  readonly asOfDate?: string;
  readonly currentDate?: () => string;
  readonly accountMode?: boolean;
  readonly keepOriginalLimits?: boolean;
  readonly onApply: (change: Extract<FourDayMutation, { kind: "apply" }>) => void;
}

function describePriority(week: FourDayWeek, priority: FourDayPriority, preview: Extract<FourDayWeekReview, { status: "preview" }>) {
  const before = week.miles.reduce((sum, miles) => sum + miles, 0);
  const after = preview.miles.reduce((sum, miles) => sum + miles, 0);
  const changed = fourDayNames.flatMap((day, i) =>
    week.miles[i] === preview.miles[i] ? [] : [day]);
  if (priority === "weeklyMiles") {
    return before === after
      ? `Moving miles between ${changed.join(" and ")} keeps your ${before}-mile week and Sunday’s ${week.miles[3]} miles.`
      : `Your ${before}-mile week won’t fit the limits you entered. This option keeps ${after} miles, including Sunday’s ${week.miles[3]} miles.`;
  }
  if (priority === "longRun") {
    const change = before === after
      ? `${changed.join(" and ")} trade distances.`
      : `Shortening the easy running brings the week from ${before} to ${after} miles.`;
    return `Your priority is Sunday’s ${week.miles[3]} miles. ${change}`;
  }
  return preview.reason;
}

function estimatedRun(miles: number, secondsPerMile: number | null) {
  if (secondsPerMile === null) return `${miles} mi`;
  return `${miles} mi · ${Math.ceil((miles * secondsPerMile) / 60)} min`;
}

function readNumber(data: FormData, name: string): number | null {
  const value = data.get(name);
  return value === "" || value === null ? null : Number(value);
}

function localToday() {
  const date = new Date();
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

export default function InternalFourDayWeekChange({
  week,
  priority,
  secondsPerMile,
  minuteLimits,
  asOfDate,
  onApply,
  accountMode = false,
  keepOriginalLimits = false,
  currentDate = localToday,
}: WeekChangeProps) {
  const direct = Boolean(useTrainingCheck());
  const [checked, setChecked] = useState<{
    outcome: FourDayWeekReview;
    evidence: Pick<
      FourDayChangeInput,
      "minuteLimits" | "secondsPerMile" | "comfortableEasyMiles" | "feelsRecovered"
    >;
  } | null>(null);
  const review = checked?.outcome;
  const decisionRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (direct && review?.status === "preview") decisionRef.current?.focus();
  }, [direct, review]);
  const [decision, setDecision] = useState("");
  const [paceText, setPaceText] = useState(() => {
    if (secondsPerMile === null) return "";
    return `${Math.floor(secondsPerMile / 60)}:${String(secondsPerMile % 60).padStart(2, "0")}`;
  });
  const paceParts = /^(\d+):([0-5]\d)$/.exec(paceText);
  const elapsedPace = paceParts ? Number(paceParts[1]) * 60 + Number(paceParts[2]) : null;
  const isUpcoming = week.dates[0] > (asOfDate ?? currentDate());

  function preview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    function limit(i: number) {
      const entered = readNumber(data, "minutes" + i);
      const original = minuteLimits?.[i];
      if (!keepOriginalLimits || original == null) return entered;
      return Math.min(original, entered ?? original);
    }
    const limits: FourDayLimits = [limit(0), limit(1), limit(2), limit(3)];
    setDecision("");
    const evidence = {
      secondsPerMile: elapsedPace,
      minuteLimits: limits,
      comfortableEasyMiles: [
        readNumber(data, "miles0"),
        readNumber(data, "miles1"),
        readNumber(data, "miles2"),
      ] as const,
      feelsRecovered: data.get("recovered") === "on",
    };
    setChecked({
      evidence,
      outcome: previewFourDayWeekChange({
        week,
        priority,
        asOfDate: asOfDate ?? currentDate(),
        ...evidence,
      }),
    });
  }

  function resetPreview() {
    setChecked(null);
    setDecision("");
  }

  return (
    <section aria-label="One-week Training Check">
      <h3>Training Check for week {week.number}</h3>
      {week.race || !isUpcoming ? (
        <p>
          {week.race
            ? "Race week needs its own review."
            : "Choose a week whose first run is still ahead."}
        </p>
      ) : (
        <form hidden={direct && review?.status === "preview"} onSubmit={preview} onChange={resetPreview}>
          <p>
            Adjust the minutes available for this week only.{" "}
            {keepOriginalLimits ? "Leave a field blank to keep your original limit." : "Leave a time limit blank when you have no limit that day."}
          </p>
          {direct && <p>Open the days that changed. Other days keep their limits.</p>}
          <p>
            To move miles to another day, enter an easy distance you can comfortably repeat there. A
            blank distance keeps that day at or below its scheduled mileage.
          </p>
          <label>
            Recent elapsed pace for this check (minutes:seconds per mile)
            <input
              type="text"
              pattern="[0-9]+:[0-5][0-9]"
              placeholder="10:00"
              value={paceText}
              onChange={(event) => setPaceText(event.target.value)}
            />
          </label>
          {fourDayNames.map((day, i) => (
            <details className="check-day" key={day} open={!direct} onInvalid={event => { event.currentTarget.open = true; }}>
              <summary>{direct ? displayCalendarDate(week.dates[i]) : day + ", " + week.dates[i]} · {week.miles[i]} mi scheduled</summary>
              <label>
                {day} time limit (minutes)
                <input
                  name={`minutes${i}`}
                  type="number"
                  step="any"
                  min="0"
                  max={keepOriginalLimits ? minuteLimits?.[i] ?? undefined : undefined}
                  defaultValue={minuteLimits?.[i] ?? ""}
                />
              </label>
              {i < 3 && (
                <label>
                  {day} comfortable easy distance (miles)
                  <input name={`miles${i}`} type="number" step="any" min="0" />
                </label>
              )}
            </details>
          ))}
          <label>
            <input type="checkbox" name="recovered" /> I feel recovered and can comfortably repeat
            these easy distances on these days, including the runs around Sunday.
          </label>
          <button className="first-base-primary" type="submit">Preview this week’s change</button>
        </form>
      )}
      {review && isUpcoming && !week.race && (
        <div aria-live="polite" className="check-decision" tabIndex={-1}
          ref={decisionRef}>
          <p>{review.status === "preview" ? describePriority(week, priority, review) : review.reason}</p>
          {review.status === "preview" && (
            <>
              <div className="four-day-table">
                <table>
                  <caption>Week {week.number} changes</caption>
                  <thead>
                    <tr>
                      <th scope="col">Run</th>
                      <th scope="col">Scheduled</th>
                      <th scope="col">Proposed</th>
                    </tr>
                  </thead>
                  <tbody>
                    {fourDayNames.map((day, i) => (
                      <tr key={day}>
                        <th scope="row">
                          {direct ? displayCalendarDate(week.dates[i]) : day + ", " + week.dates[i]}
                        </th>
                        <td>{estimatedRun(week.miles[i], elapsedPace)}</td>
                        <td>{estimatedRun(review.miles[i], elapsedPace)}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr>
                      <th scope="row">Weekly total</th>
                      <td>{week.miles.reduce((a, b) => a + b)} mi</td>
                      <td>{review.miles.reduce((a, b) => a + b)} mi</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
              <button className="first-base-primary"
                type="button"
                onClick={() => {
                  if (
                    checked &&
                    checked.evidence.secondsPerMile !== null &&
                    week.dates[0] > (asOfDate ?? currentDate())
                  ) {
                    onApply({
                      kind: "apply",
                      weekNumber: week.number,
                      ...checked.evidence,
                      secondsPerMile: checked.evidence.secondsPerMile,
                      proposedMiles: review.miles,
                    });
                  }
                  setChecked(null);
                }}
              >
                {accountMode ? "Save this week’s change" : "Apply this week in rehearsal"}
              </button>
              {direct && <button className="check-edit" type="button" onClick={resetPreview}>Edit answers</button>}
              <button
                type="button"
                onClick={() => {
                  setChecked(null);
                  setDecision("Kept this week as scheduled.");
                }}
              >
                Keep current week
              </button>
            </>
          )}
        </div>
      )}
      {decision && <p role="status">{decision}</p>}
    </section>
  );
}
