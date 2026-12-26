import { useEffect, useRef, useState } from "react";
import type { BaseBlockState } from "../domain/training/baseBlock";
import type { DateOnly } from "../domain/training/dates";
import { evaluateThreeDayCalendar, ordinaryLimitSwapWeeks, type ThreeDayCalendarInput } from "../domain/training/threeDayCalendar";
import { personalCalendarHold } from "../domain/training/threeDayPersonalCalendar";
import { earliestThreeDayCalendarStart, threeDayAcceptanceHold } from "../domain/training/threeDayCalendarAccount";
import type { Weekday } from "../domain/training/types";
import { useThreeDayCalendarAccount } from "../services/threeDayCalendarClient";
import AcceptedThreeDayCalendar from "./AcceptedThreeDayCalendar";
import ThreeDayCalendarSchedule from "./ThreeDayCalendarSchedule";
import { displayCalendarDate, displayDay } from "./threeDayCalendarLabels";
import ThreeDayCutoffEvidence from "./ThreeDayCutoffEvidence";

interface Props {
  block: BaseBlockState;
  today: DateOnly;
  savedRevision?: number;
  familiarLongMinutes: number | null;
}

export default function ThreeDayCalendarProposal({ block, today, savedRevision, familiarLongMinutes }: Props) {
  const client = useThreeDayCalendarAccount();
  type Snapshot = Awaited<ReturnType<NonNullable<typeof client>["load"]>>;
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState<{ client: typeof client; attempt: number; snapshot: Snapshot | null } | null>(null);
  const [saving, setSaving] = useState(false);
  const [failedSave, setFailedSave] = useState(false);
  const inFlight = useRef(false);
  const request = useRef<{ key: string; id: string } | null>(null);
  useEffect(() => {
    if (!client) return;
    let current = true;
    client.load().then(
      (snapshot) => { if (current) setLoaded({ client, attempt, snapshot }); },
      () => { if (current) setLoaded({ client, attempt, snapshot: null }); },
    );
    return () => { current = false; };
  }, [client, attempt]);
  const current = loaded?.client === client && loaded.attempt === attempt ? loaded : null;
  const snapshot = current?.snapshot;
  const accepted = snapshot?.calendar;
  const ordinary = block.week.workouts.filter((run) => !run.longer);
  const longDay = block.week.workouts.find((run) => run.longer)!.day;
  const [growingDay, setGrowingDay] = useState<Weekday>(ordinary.find((run) => run.day === block.secondDay)?.day ?? ordinary[0].day);
  const fixedDay = ordinary.find((run) => run.day !== growingDay)!.day;
  const [raceDate, setRaceDate] = useState("");
  const [limits, setLimits] = useState<Partial<Record<Weekday, string>>>({});
  const [cutoff, setCutoff] = useState("");
  const [swappedWeeks, setSwappedWeeks] = useState<readonly number[]>([]);
  const reload = () => { setFailedSave(false); setAttempt((value) => value + 1); };
  if (accepted && client && snapshot) return <AcceptedThreeDayCalendar accepted={accepted} today={today} client={client}
    onSaved={calendar => setLoaded({ client, attempt, snapshot: { ...snapshot, calendar } })} reload={reload} />;

  const input: ThreeDayCalendarInput | null = familiarLongMinutes === null ? null : {
    earliestStartDate: earliestThreeDayCalendarStart(block, today),
    raceDate: raceDate || null, fixedDay, growingDay, longDay, familiarLongMinutes,
    dayLimitsMinutes: Object.fromEntries(Object.entries(limits).filter(([, n]) => n !== "").map(([day, n]) => [day, Number(n)])),
    cutoffMinutes: cutoff === "" ? null : Number(cutoff),
    ...(swappedWeeks.length ? { ordinarySwapWeeks: swappedWeeks } : {}),
  };
  const selectedWeeks = input?.ordinarySwapWeeks ?? [];
  const result = input ? evaluateThreeDayCalendar(input) : null;
  const limitsConflict = input && result?.conflicts.some((conflict) => conflict.kind === "limit");
  const affectedWeeks = limitsConflict ? ordinaryLimitSwapWeeks(input) : [];
  const exceptions = input && affectedWeeks.length > 0
    ? evaluateThreeDayCalendar({ ...input, ordinarySwapWeeks: affectedWeeks }) : null;
  const alternate = input && (limitsConflict || swappedWeeks.length)
    ? evaluateThreeDayCalendar({ ...input, ordinarySwapWeeks: [], fixedDay: growingDay, growingDay: fixedDay }) : null;
  function chooseGrowingDay(day: Weekday) {
    setSwappedWeeks([]);
    setGrowingDay(day);
  }
  const trainingHold = familiarLongMinutes === null ? null : threeDayAcceptanceHold(block, familiarLongMinutes, today);
  const mode = block.week.mode;
  const calendarHold = client?.personal && input && result?.status === "fits"
    ? personalCalendarHold(block, input, today) : null;
  const canAccept = Boolean(client && snapshot && savedRevision !== undefined &&
    snapshot.sourceRevision === savedRevision && !trainingHold && !calendarHold && result?.status === "fits");

  async function accept() {
    if (!canAccept || !input || !client || !snapshot || savedRevision === undefined || inFlight.current) return;
    inFlight.current = true;
    setSaving(true);
    const key = JSON.stringify([input, savedRevision]);
    if (request.current?.key !== key) request.current = { key, id: crypto.randomUUID() };
    try {
      const calendar = await client.accept(input, savedRevision, request.current.id);
      setLoaded({ client, attempt, snapshot: { ...snapshot, calendar } });
      setFailedSave(false);
    } catch {
      setFailedSave(true);
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  }

  return (
    <section aria-label={client?.personal ? "Three-day marathon calendar" : "Full three-day marathon rehearsal"}>
      <h3>Explore the three-day marathon calendar</h3>
      <p>{client?.personal ? "This beta schedule still needs independent review." : "Internal rehearsal · This original schedule still needs independent review."}</p>
      <p>Try different dates and limits. Your saved base week stays in place while you explore.</p>
      {client?.futureGoal}
      <fieldset disabled={saving}>
        <legend>Your race and available time</legend>
        <label>Compare a race date (optional)
          <input type="date" value={raceDate} onChange={(event) => { setSwappedWeeks([]); setRaceDate(event.target.value); }} />
        </label>
        <label>Easy day that can gradually get longer
          <select value={growingDay} onChange={(event) => chooseGrowingDay(event.target.value as Weekday)}>
            {ordinary.map((run) => <option key={run.day} value={run.day}>{displayDay(run.day)}</option>)}
          </select>
        </label>
        <p>{displayDay(fixedDay)} stays your short easy day. {displayDay(longDay)} stays your longer day.</p>
        <div className="first-base-grid">
          {block.week.workouts.map(({ day }) => (
            <label key={day}>{displayDay(day)} training limit (minutes, optional)
              <input type="number" inputMode="numeric" min="0" max="1440" step="1" value={limits[day] ?? ""}
                onChange={(event) => { setSwappedWeeks([]); setLimits({ ...limits, [day]: event.target.value }); }} />
            </label>
          ))}
        </div>
        <label>Course cutoff (minutes, optional)
          <input type="number" inputMode="numeric" min="1" max="1440" step="1" value={cutoff}
            onChange={(event) => setCutoff(event.target.value)} />
        </label>
        <small>For a six-hour cutoff, enter 360. Measured outings use elapsed time including walk breaks and stops.</small>
      </fieldset>
      {!input && <p>Enter your usual shorter outing above to include the lighter weeks in this calendar.</p>}
      {input && result && (
        <>
          <p role="status">{result.status === "fits"
            ? "The full calendar fits your race date and the training limits you entered."
            : result.status === "undated" ? "No race date yet. You can explore every week and keep base building."
            : "This calendar has conflicts. Your base week stays in place and you can keep this race in mind."}</p>
          {!client?.personal && input.raceDate && result.startDate && result.startDate > today && !result.conflicts.some((conflict) => conflict.kind === "start") && (
            <p>Keep base building until week 1 begins on {displayCalendarDate(result.startDate)}. Check how your running feels again before starting that week.</p>
          )}
          {result.conflicts.length > 0 && <ul aria-label="Calendar conflicts">
            {result.conflicts.map((conflict, index) => <li key={index}>{conflict.message}</li>)}
          </ul>}
          {exceptions && !exceptions.conflicts.length && (
            <div>
              <p>The longer easy outing can move from {displayDay(growingDay)} to {displayDay(fixedDay)}.
                The shorter one takes its place. This keeps the same weekly minutes and protects your {displayDay(longDay)} outing.</p>
              <button type="button" disabled={saving} onClick={() => setSwappedWeeks(affectedWeeks)}>
                Swap easy outings in {affectedWeeks.length === 1 ? "week" : "weeks"} {affectedWeeks.join(", ")} only
              </button>
            </div>
          )}
          {selectedWeeks.length > 0 && (
            <div>
              <p>Your two easy outings trade days only in weeks {selectedWeeks.join(", ")}.</p>
              <ul aria-label="Week-specific changes">
                {result.weeks.filter((week) => selectedWeeks.includes(week.week)).map((week) => (
                  <li key={week.week}>Week {week.week} · {week.workouts.filter((run) => run.role === "fixed" || run.role === "growing")
                    .map((run) => `${displayCalendarDate(run.date)} · ${run.minutes} min`).join(" / ")}</li>
                ))}
              </ul>
              <button type="button" disabled={saving} onClick={() => setSwappedWeeks([])}>Remove week-specific swaps</button>
            </div>
          )}
          {alternate && !alternate.conflicts.length && (
            <div>
              <p>Building the easy outing on {displayDay(fixedDay)} fits your limits in all 20 weeks. Your longer day stays on {displayDay(longDay)}.</p>
              <button type="button" disabled={saving} onClick={() => chooseGrowingDay(fixedDay)}>Compare {displayDay(fixedDay)} as my growing day</button>
            </div>
          )}
          <ThreeDayCalendarSchedule compact={client?.personal} calendar={result} mode={mode} undated={!input.raceDate} />
          {input.cutoffMinutes !== null && input.cutoffMinutes > 0 && result.weeks.length > 0 && (
            <ThreeDayCutoffEvidence cutoffMinutes={input.cutoffMinutes} asOf={today}
              measuredOutings={result.weeks.flatMap((week) => week.workouts.filter((run) => run.measured))} />
          )}
        </>
      )}
      {savedRevision === undefined
        ? <p>To accept a marathon calendar, save the check-in and open the calendar from your saved base week.</p>
        : trainingHold && <p>{trainingHold}</p>}
      {calendarHold && <p role="status">{calendarHold}</p>}
      {client?.personal && canAccept && <p>Accepting starts a new 20-week plan. Your base plan moves to history and your logged runs stay linked.</p>}
      {client && !current && <p role="status">Checking your saved calendar…</p>}
      {((current && !snapshot) || failedSave) && <div role="alert">
        <p>Your saved calendar could not be confirmed.</p><button type="button" onClick={reload}>Reload saved calendar</button>
      </div>}
      {snapshot && savedRevision !== undefined && snapshot.sourceRevision !== savedRevision && (
        <p role="status">Your saved base training has changed. Reopen your saved base week to compare the latest dates.</p>
      )}
      {!client && savedRevision !== undefined && <p>This preview cannot save to an account.</p>}
      {canAccept && !failedSave && <button className="first-base-primary" type="button" disabled={saving} onClick={() => void accept()}>
        {saving ? "Saving calendar…" : "Accept this full schedule"}
      </button>}
    </section>
  );
}
