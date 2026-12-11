import { formatTrainingMinutes } from "./elapsedDuration";
import { useState } from "react";
import { SECOND_DAY_TARGET_MINUTES } from "../domain/training/baseBlock";
import { fourDayNames, fourDayOpenings } from "../domain/training/fourDayCalendar";

interface Props {
  dayName: string;
  usualMinutes: number;
  proposedMinutes: number;
}

export default function BasePlanOpeningComparison({ dayName, usualMinutes, proposedMinutes }: Props) {
  const [opening, setOpening] = useState("");
  const fourDay = fourDayOpenings.find((plan) => opening === plan.opening + "-" + plan.split);
  const minutesToOpening = SECOND_DAY_TARGET_MINUTES - proposedMinutes;
  return (
    <details>
      <summary>Compare with a marathon plan</summary>
      <label>
        Which opening week would you like to work toward?
        <select value={opening} onChange={(event) => setOpening(event.target.value)}>
          <option value="">Choose an opening week</option>
          <option value="three-day">Three-day completion plan (draft)</option>
          <optgroup label="Four-day, 20-week plan">
            {fourDayOpenings.map((plan) => {
              const [weekly, long] = plan.opening.split("/");
              const key = plan.opening + "-" + plan.split;
              return (
                <option key={key} value={key}>
                  {weekly} mi/week · {long} mi long · {plan.split === "similar" ? "similar easy days" : "longer Thursday"}
                </option>
              );
            })}
          </optgroup>
        </select>
      </label>
      {opening === "three-day" && (
        <p>
          The draft starts with two {SECOND_DAY_TARGET_MINUTES}-minute easy outings and a 60-minute longer outing in its
          longer week. Your {dayName} options are {formatTrainingMinutes(usualMinutes)} or {formatTrainingMinutes(proposedMinutes)} minutes.
          {minutesToOpening > 0
            ? ` At ${formatTrainingMinutes(proposedMinutes)} minutes, you would be ${formatTrainingMinutes(minutesToOpening)} ${minutesToOpening === 1 ? "minute" : "minutes"} short of one opening easy outing.`
            : " The proposed outing would cover the duration of one opening easy outing."}
          {" "}Readiness also depends on how consistently you can manage the whole week and the time before your race.
        </p>
      )}
      {fourDay && (
        <p>
          This opening schedules {fourDayNames.map((day, index) => `${fourDay.miles[index]} miles on ${day}`).join(", ")}.
          {" "}To compare your {dayName} outing with one of those easy runs, record how far you
          comfortably go in {formatTrainingMinutes(usualMinutes)} or {formatTrainingMinutes(proposedMinutes)} minutes, including walk breaks and stops.
          The full plan also calls for a fourth running day.
        </p>
      )}
    </details>
  );
}
