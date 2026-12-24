import { useState, type FormEvent } from "react";
import { fourDayNames } from "../domain/training/fourDayCalendar";
import type { FourDayFitInput } from "../domain/training/fourDayFit";

export interface FourDayIntakeValues {
  weeks?: import("../domain/training/fourDayHistory").RecentWeek[];
  raceDate: string;
  wednesdayLimit?: number | null;
  fit: FourDayFitInput;
}

export default function FourDayIntake({
  initial,
  onCompare,
  onEdit,
  accountToday,
  personal,
}: {
  initial?: FourDayIntakeValues;
  accountToday?: string;
  personal?: { available: readonly string[]; weekly: number; race: string | null; longest: number };
  onCompare: (values: FourDayIntakeValues) => void;
  onEdit: () => void;
}) {
  const [example, setExample] = useState(false);
  const [revision, setRevision] = useState(0);
  const prior = initial?.fit;
  const seconds = prior?.elapsedSecondsPerMile;
  const compareFive = personal?.available.includes("wednesday");
  const accountMode = accountToday !== undefined;
  const today = accountToday ?? new Date().toLocaleDateString("en-CA");

  function exampleRaceDate() {
    if (!accountMode) return "2027-05-23";
    const firstMonday = new Date(today + "T00:00:00Z");
    firstMonday.setUTCDate(firstMonday.getUTCDate() + ((8 - firstMonday.getUTCDay()) % 7));
    firstMonday.setUTCDate(firstMonday.getUTCDate() + 20 * 7 - 1);
    return firstMonday.toISOString().slice(0, 10);
  }

  function reset(useExample: boolean) {
    onEdit();
    setExample(useExample);
    setRevision(revision + 1);
  }

  function compare(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const value = (key: string) => String(data.get(key) ?? "").trim();
    const miles = (day: string) => Number(value(day));
    const limit = (day: string) => {
      const minutes = value(day + " limit");
      return minutes === "" ? null : Number(minutes);
    };
    const pace = value("pace");
    const [minutes, seconds] = pace.split(":").map(Number);

    onCompare({
      raceDate: value("race"),
      ...(compareFive && { wednesdayLimit: limit("Wednesday") }),
      fit: {
        usualMiles: [miles("Tuesday"), miles("Thursday"), miles("Saturday"), miles("Sunday")],
        repeatableWeeklyMiles: Number(value("weekly")),
        repeatableLongRunMiles: Number(value("long")),
        repeatableEasyRunMiles: Number(value("easy")),
        weeklyRhythmConfirmed: Boolean(personal) || data.has("rhythm"),
        spacingConfirmed: data.has("spacing"),
        earliestStartDate: value("start"),
        ...(pace && { elapsedSecondsPerMile: minutes * 60 + seconds }),
        dayLimitsMinutes: [limit("Tuesday"), limit("Thursday"), limit("Saturday"), limit("Sunday")],
      },
    });
  }

  return (
    <>
      {!personal && <><button type="button" onClick={() => reset(true)}>
        Load the 32-mile example
      </button>{" "}
      <button type="button" onClick={() => reset(false)}>
        Clear inputs
      </button></>}
      <form key={revision} onSubmit={compare} onChange={onEdit}>
        <fieldset>
          <legend>Your usual week</legend>
          <p>
            Enter the distances you usually run and any firm time limits. These calendars use
            Tuesday, Thursday, Saturday and a Sunday long run.
          </p>
          <div className="four-day-fields">
            {fourDayNames.map((day, index) => (
              <div key={day}>
                <label>
                  {day} miles{" "}
                  <input
                    type="number"
                    name={day}
                    min={personal ? "0.01" : "0"}
                    step="any"
                    required
                    defaultValue={prior?.usualMiles[index] ?? (example ? [6, 6, 6, 14][index] : "")}
                  />
                </label>
                <label>
                  {day} limit (minutes, optional){" "}
                  <input type="number" name={day + " limit"} defaultValue={prior?.dayLimitsMinutes[index] ?? ""} min="0" step="any" />
                </label>
              </div>
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend>What you can comfortably repeat</legend>
          <p>
            Think about your last four weeks. Count a planned recovery long run. A travel miss can
            still fit an established weekly rhythm if you returned comfortably.
          </p>
          <div className="four-day-fields">
            <label>
              Repeatable weekly miles{" "}
              <input
                name="weekly"
                type="number"
                min="0"
                step="any"
                required
                defaultValue={prior?.repeatableWeeklyMiles ?? personal?.weekly ?? (example ? 35 : "")}
              />
            </label>
            <label>
              Repeatable Sunday long run (miles){" "}
              <input
                name="long"
                type="number"
                min="0"
                step="any"
                required
                max={personal?.longest} defaultValue={prior?.repeatableLongRunMiles ?? (example ? 14 : "")}
              />
            </label>
            <label>
              Repeatable easy outing on other days (miles){" "}
              <input
                name="easy"
                type="number"
                min="0"
                step="any"
                required
                defaultValue={prior?.repeatableEasyRunMiles ?? (example ? 7 : "")}
              />
            </label>
          </div>
          {compareFive && <label>Wednesday limit (minutes, optional)
            <input type="number" name="Wednesday limit" defaultValue={initial?.wednesdayLimit ?? ""} min="0" max="1440" />
            <small>Only used when comparing a fifth day.</small>
          </label>}
          {!personal && <label>
            <input type="checkbox" name="rhythm" defaultChecked={example} /> I have an established
            weekly long run.
          </label>}
          <label>
            <input type="checkbox" name="spacing" defaultChecked={prior?.spacingConfirmed ?? example} /> These four days,
            including Saturday followed by Sunday, are familiar and recoverable for me.
          </label>
        </fieldset>
        <fieldset>
          <legend>Race and available time</legend>
          <div className="four-day-fields">
            <label>
              {accountMode ? "Earliest available start" : "Rehearsal date"}{" "}
              <input
                name="start"
                type="date"
                required
                min={accountMode ? today : undefined}
                defaultValue={prior?.earliestStartDate ?? (example && !accountMode ? "2027-01-04" : today)}
              />
            </label>
            <label>
              Sunday race date{" "}
              <input
                name="race"
                type="date"
                required
                defaultValue={initial?.raceDate ?? personal?.race ?? (example ? exampleRaceDate() : "")}
              />
            </label>
            <label>
              Recent elapsed pace (minutes:seconds per mile){" "}
              <input
                name="pace"
                type="text"
                placeholder="10:00"
                pattern="[0-9]+:[0-5][0-9]"
                defaultValue={seconds ? Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0") : example ? "10:00" : ""}
              />
            </label>
          </div>
          <p>
            {accountMode
              ? "The full block must fit from your earliest available start."
              : "The rehearsal date acts as today for plan selection and later week changes. The full block must fit from that date onward."}{" "}
            Include walk breaks and stops in your pace. A time limit needs a comparable elapsed
            pace.
          </p>
        </fieldset>
        <button type="submit">{personal ? "Compare marathon plans" : "Compare four-day plans"}</button>
      </form>
    </>
  );
}
