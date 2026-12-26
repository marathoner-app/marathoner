import { isFamiliarLongMinutes } from "../domain/training/threeDayCalendar";
import { formatTrainingMinutes, readTrainingMinutes } from "./elapsedDuration";
import { useId, useState } from "react";
import { COMPLETION_LONG_MINUTES, SECOND_DAY_TARGET_MINUTES, type BaseBlockState } from "../domain/training/baseBlock";
import type { BaseWeekCheckAction } from "../domain/training/baseWeekCheck";
import type { DateOnly } from "../domain/training/dates";
import ThreeDayOpeningReadiness from "./ThreeDayOpeningReadiness";

interface Props {
  block: BaseBlockState;
  today: DateOnly;
  savedRevision?: number;
  results?: BaseWeekCheckAction["results"];
  onShorterChange?: (minutes: number | null) => void;
  offerLighterWeek?: boolean;
}

export default function ThreeDayOpeningComparison({ block, today, savedRevision, results = [], onShorterChange, offerLighterWeek }: Props) {
  const [shorterInput, setShorterInput] = useState("");
  const hintId = useId();
  const bridge = block.completionBridge;
  if (!bridge) return null;
  const familiarMinutes = bridge.longCycle?.familiarMinutes;
  const shorter = familiarMinutes ?? readTrainingMinutes(shorterInput);
  const validShorter = isFamiliarLongMinutes(shorter);
  const longDay = bridge.longerDay[0].toUpperCase() + bridge.longerDay.slice(1);
  const scheduledLong = block.week.workouts.find((run) => run.longer)!;
  const scheduledLongTurn = block.lastCheck.action.choice === "build_bridge_long" || block.lastCheck.action.choice === "repeat_bridge_long";
  const twoEasy = 2 * SECOND_DAY_TARGET_MINUTES;
  const mode = block.week.mode;
  return (
    <section aria-label="Three-day marathon opening">
      <h3>How your week compares</h3>
      <p>
        The draft plan keeps your three weekdays. A longer {longDay} alternates with your usual shorter, easy {longDay}.
        {" "}{mode.kind === "run_walk"
          ? `The minutes include your ${mode.runSeconds} seconds running and ${mode.walkSeconds} seconds walking.`
          : "Use an easy, continuous effort."}
      </p>
      <table className="base-week-comparison three-day-opening">
        <caption>Your week and the draft three-day opening</caption>
        <thead>
          <tr>
            <th scope="col">Day</th>
            <th scope="col">Your base week</th>
            <th scope="col">Longer week</th>
            <th scope="col">Lighter week</th>
          </tr>
        </thead>
        <tbody>
          {block.week.workouts.map((run) => {
            const currentComfort = results.some((report) => report.date === run.date && report.outcome === "comfortable");
            const lastComfortable = currentComfort
              ? run.minutes : bridge.days.find((day) => day.day === run.day)?.lastComfortableMinutes;
            const target = run.longer ? COMPLETION_LONG_MINUTES : SECOND_DAY_TARGET_MINUTES;
            // A routine lighter week supplies its own outcome while the longer target keeps its evidence.
            const cycle = run.longer ? bridge.longCycle : null;
            const comparisonMinutes = cycle && !(currentComfort && cycle.phase === "long" && scheduledLongTurn)
              ? cycle.lastComfortableLongMinutes : lastComfortable;
            const gap = comparisonMinutes == null ? null : Math.max(0, target - comparisonMinutes);
            return (
              <tr key={run.day}>
                <th scope="row">{run.day[0].toUpperCase() + run.day.slice(1)}</th>
                <td>
                  {formatTrainingMinutes(run.minutes)} min scheduled
                  <small>{lastComfortable == null ? "Comfort unconfirmed" : `${formatTrainingMinutes(lastComfortable)} min reported comfortable`}</small>
                </td>
                <td>
                  {target} min
                  {cycle && comparisonMinutes != null && <small>{formatTrainingMinutes(comparisonMinutes)} min on your last comfortable longer outing</small>}
                  {gap !== null && <small>{gap ? `${formatTrainingMinutes(gap)} min to build` : "Duration covered"}</small>}
                </td>
                <td>{run.longer ? validShorter ? `${formatTrainingMinutes(shorter)} min` : "Your shorter outing" : `${SECOND_DAY_TARGET_MINUTES} min`}</td>
              </tr>
            );
          })}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row">Total</th>
            <td>{formatTrainingMinutes(block.week.totalMinutes)} min scheduled</td>
            <td>{twoEasy + COMPLETION_LONG_MINUTES} min</td>
            <td>{validShorter ? `${formatTrainingMinutes(twoEasy + shorter)} min` : `${twoEasy} min + your shorter outing`}</td>
          </tr>
        </tfoot>
      </table>
      {familiarMinutes ? (
        <small>Your alternating schedule uses {formatTrainingMinutes(familiarMinutes)} easy minutes on the lighter {longDay}.</small>
      ) : (
        <>
          <label>
            Usual shorter {longDay} (minutes or m:ss)
            <input type="text"
              value={shorterInput} onChange={(event) => {
                const minutes = readTrainingMinutes(event.target.value);
                setShorterInput(event.target.value);
                onShorterChange?.(isFamiliarLongMinutes(minutes) ? minutes : null);
              }}
              aria-invalid={Boolean(shorterInput) && !validShorter} aria-describedby={hintId} />
          </label>
          <small id={hintId}>{shorterInput && !validShorter
            ? `Enter at least one minute and less than ${COMPLETION_LONG_MINUTES} minutes, for example 35 or 35:52.`
            : offerLighterWeek
              ? "Enter a familiar easy outing under 60 minutes to try a lighter week. Your two easy days stay the same."
              : "Optional. Use a duration you already do on easier weeks to compare the draft marathon opening."}</small>
          {validShorter && shorter !== scheduledLong.minutes && scheduledLong.minutes < COMPLETION_LONG_MINUTES && (
            <p>
              The draft comparison uses {formatTrainingMinutes(shorter)} minutes. If you choose to build from a comfortable {formatTrainingMinutes(scheduledLong.minutes)}-minute {longDay},
              your following base week returns to {formatTrainingMinutes(scheduledLong.minutes)} minutes.
            </p>
          )}
        </>
      )}
      <ThreeDayOpeningReadiness
        block={block} today={today} savedRevision={savedRevision}
        familiarLongMinutes={validShorter ? shorter : null}
        currentResults={results.length === 3 && results.every((report) => report.outcome !== "unknown") ? results : undefined}
      />
    </section>
  );
}
