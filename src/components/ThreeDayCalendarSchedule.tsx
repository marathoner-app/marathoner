import { formatTrainingMinutes } from "../domain/training/trainingMinutes";
import type { FirstBaseWeekInput } from "../domain/training/firstBaseWeek";
import type { evaluateThreeDayCalendar, ThreeDayCalendarWorkout } from "../domain/training/threeDayCalendar";
import { displayOutingDuration, displayCalendarDate, displayDay } from "./threeDayCalendarLabels";

const phases = { building: "Build", lighter: "Lighter week", taper: "Taper", race: "Race week" };
const roles = { fixed: "Easy outing", growing: "Building easy outing", long: "Longer-day outing", race: "Marathon" };

function commitment(run: ThreeDayCalendarWorkout) {
  return `${displayOutingDuration(run.minutes)} on ${displayCalendarDate(run.date)} (week ${run.week})`;
}

function weekBreakdown(week: ReturnType<typeof evaluateThreeDayCalendar>["weeks"][number]) {
  return week.workouts.filter(run => !run.skipped).map((run) => `${displayDay(run.day)} ${displayOutingDuration(run.minutes)}`).join(" · ");
}

export default function ThreeDayCalendarSchedule({ calendar, mode, undated, compact }: {
  calendar: ReturnType<typeof evaluateThreeDayCalendar>;
  mode: FirstBaseWeekInput["mode"];
  undated: boolean;
  compact?: boolean;
}) {
  const { weeks, busiestWeek, peakLongRun, longestWeekday, longestGrowingDay } = calendar;
  if (!weeks.length) return null;
  const weekOne = weeks[0];
  const rhythm = mode.kind === "run_walk"
    ? `Run ${mode.runSeconds} sec / walk ${mode.walkSeconds} sec`
    : "Continuous running";
  const schedule = (
    <ol className="three-day-calendar-weeks" aria-label="All weeks of the three-day calendar">
      {weeks.map((week) => (
        <li key={week.week}>
          <details>
            <summary>Week {week.week} · {phases[week.phase]} · {displayCalendarDate(week.startDate)} · {formatTrainingMinutes(week.totalMinutes)} training min</summary>
            <ul className="first-base-schedule" aria-label={`Week ${week.week} outings`}>
              {week.workouts.map((run) => (
                <li key={run.date}>
                  <span><time dateTime={run.date}>{displayCalendarDate(run.date)}</time>
                    <small>{roles[run.role]} · {run.skipped ? "Planned skip" : "Required"}</small>
                    {run.measured && <small>Measured outing · Record elapsed time and distance</small>}
                  </span>
                  {!run.skipped && <span><strong>{displayOutingDuration(run.minutes)}</strong>
                    <small>{rhythm}</small>
                  </span>}
                </li>
              ))}
            </ul>
          </details>
        </li>
      ))}
    </ol>
  );
  return (
    <section aria-label="Three-day calendar schedule">
      <h4>What the whole plan asks of you</h4>
      <dl className="three-day-commitments">
        <dt>Opening week</dt><dd>Week 1 · {weekOne.totalMinutes} training minutes<small>{weekBreakdown(weekOne)}</small></dd>
        {busiestWeek && <><dt>Busiest training week</dt><dd>Week {busiestWeek.week} · {busiestWeek.totalMinutes} training minutes<small>{weekBreakdown(busiestWeek)}</small></dd></>}
        {peakLongRun && <><dt>Peak longer outing</dt><dd>{commitment(peakLongRun)}</dd></>}
        {longestGrowingDay && <><dt>Longest outing on your growing easy day</dt><dd>{commitment(longestGrowingDay)}</dd></>}
        {longestWeekday && <><dt>Longest Monday–Friday commitment in training</dt><dd>{commitment(longestWeekday)}</dd></>}
      </dl>
      <p>{weeks.some(w => w.workouts.some(run => run.skipped)) ? "Planned skips are excluded from required outings and weekly minutes." : "Each week includes three required outings."} Weekly training minutes and day limits exclude the marathon itself. Check your race-day availability separately. Your rhythm throughout is {rhythm.toLowerCase()}.</p>
      {undated && <p>These are example dates. The final week shows where a race could fit.</p>}
      {compact ? <details><summary>View all 20 weeks</summary>{schedule}</details> : schedule}
    </section>
  );
}
