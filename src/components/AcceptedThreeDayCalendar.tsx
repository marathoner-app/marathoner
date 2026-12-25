import { useTrainingCheck } from "./trainingCheckContext";
import type { DateOnly } from "../domain/training/dates";
import type { SavedThreeDayCalendar } from "../domain/training/threeDayCalendarAccount";
import { replayThreeDayTraining } from "../domain/training/threeDayTrainingCheck";
import type { ThreeDayCalendarAccount } from "../services/threeDayCalendarClient";
import type { Weekday } from "../domain/training/types";
import ThreeDayCalendarSchedule from "./ThreeDayCalendarSchedule";
import ThreeDayRemainingCalendar from "./ThreeDayRemainingCalendar";
import ThreeDayCutoffEvidence from "./ThreeDayCutoffEvidence";
import ThreeDayTrainingCheck from "./ThreeDayTrainingCheck";
import { displayCalendarDate, displayDay } from "./threeDayCalendarLabels";

export default function AcceptedThreeDayCalendar({ accepted, today, client, onSaved, reload }: {
  accepted: SavedThreeDayCalendar; today: DateOnly; client: ThreeDayCalendarAccount;
  onSaved: (calendar: SavedThreeDayCalendar) => void; reload: () => void;
}) {
  const direct = Boolean(useTrainingCheck());
  const input = accepted.input;
  const state = replayThreeDayTraining(input, accepted.trainingChecks ?? []);
  const calendar = state.calendar;
  const swapWeeks = input.ordinarySwapWeeks ?? [];
  return <section aria-label={client?.personal ? "Three-day marathon calendar" : "Full three-day marathon rehearsal"}>
    {!direct && <h3>Your accepted three-day calendar</h3>}
    <p>{client?.personal ? "This beta schedule still needs independent review." : "Internal rehearsal · This original schedule still needs independent review."}</p>
    {!direct && <p>Your race is {displayCalendarDate(input.raceDate!)}. {client.personal
      ? "Your workouts are in Plan and Track." : "This calendar is saved separately from your base training."}</p>}
    <ThreeDayTrainingCheck calendar={accepted} state={state} today={today} client={client} onSaved={onSaved} reload={reload} />
    {!state.reports.some(report => report.week === 20) &&
      <ThreeDayRemainingCalendar accepted={accepted} state={state} today={today} client={client} onSaved={onSaved} reload={reload} />}
    <details open={!direct}><summary>See your full marathon schedule</summary>
    {direct && <p>Your race is {displayCalendarDate(input.raceDate!)}. Your workouts are in Plan and Track.</p>}
    <p>{displayDay(input.fixedDay)} is your short easy day, {displayDay(input.growingDay)} is your growing easy day and {displayDay(input.longDay)} is your longer day.</p>
    {Object.entries(input.dayLimitsMinutes).map(([day, minutes]) => <p key={day}>{displayDay(day as Weekday)} training limit · {minutes} min</p>)}
    {!client.personal && calendar.startDate && calendar.startDate > today && <p>Keep base building until week 1 begins on {displayCalendarDate(calendar.startDate)}. Check how your running feels again before starting that week.</p>}
    {swapWeeks.length > 0 && <div>
      <p>Your two easy outings trade days only in weeks {swapWeeks.join(", ")}.</p>
      <ul aria-label="Week-specific changes">{calendar.weeks.filter(week => swapWeeks.includes(week.week)).map(week =>
        <li key={week.week}>Week {week.week} · {week.workouts.filter(run => run.role === "fixed" || run.role === "growing")
          .map(run => `${displayCalendarDate(run.date)} · ${run.minutes} min`).join(" / ")}</li>)}</ul>
    </div>}
    <ThreeDayCalendarSchedule calendar={calendar} mode={accepted.mode} undated={false} />
    </details>
    {input.cutoffMinutes !== null && <details open={!direct}><summary>Compare race cutoff</summary><ThreeDayCutoffEvidence cutoffMinutes={input.cutoffMinutes} asOf={today}
      measuredOutings={calendar.weeks.flatMap(week => week.workouts.filter(run => run.measured))} /></details>}
  </section>;
}
