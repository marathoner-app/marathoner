import { useState } from "react";
import { httpsCallable, type Functions } from "firebase/functions";
import { isMaterialCommandResult } from "../../src/domain/materialCommands/contract";
import { restoreFiveDayAccountWeek } from "../../src/domain/training/fiveDayAccountWeek";
import type { Weekday } from "../../src/domain/training/types";
import type { FiveDayAccountWeekClient } from "../../src/services/fiveDayAccountWeekClient";
import { fiveDayTrackCommand } from "../support/fiveDayTrackCommand";

const examples = [
  ["monday", "Monday (2 optional miles)"], ["tuesday", "Tuesday"], ["wednesday", "Wednesday"],
  ["thursday", "Thursday"], ["friday", "Friday (2 optional miles)"], ["saturday", "Saturday"], ["sunday", "Sunday"],
] as const;

// The loopback fixture mounts this control after signing in a fictional runner.
export default function FiveDayEmulatorTrack({ client, functions }: {
  client: FiveDayAccountWeekClient; functions: Functions;
}) {
  const [day, setDay] = useState<Weekday>("wednesday");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  async function record() {
    setBusy(true);
    try {
      const plan = await client.load();
      if (!plan?.accepted) {
        setMessage("Accept the 25-mile practice week first.");
        return;
      }
      const outing = restoreFiveDayAccountWeek(plan).days.find(outing => outing.day === day);
      if (!outing) throw new Error("Missing dated outing");
      const { date } = outing;
      const miles = outing.kind === "off" ? 2 : outing.miles;
      // Repeating the example returns Track's original receipt for that activity.
      const request = fiveDayTrackCommand(date, miles, `five-day-example-${date}-${miles}mi`);
      const { data } = await httpsCallable(functions, "submitMaterialCommand")(request);
      if (!isMaterialCommandResult(data) || data.status !== "run_completed") throw new Error();
      setMessage(`Recorded ${miles} miles on ${date}. Open or refresh Training Check.`);
    } catch {
      setMessage("The example run could not be recorded. Check the local emulators and try again.");
    } finally {
      setBusy(false);
    }
  }
  return <section aria-label="Local Track examples">
    <h2>Try a Track entry</h2>
    <label>Example outing{" "}
      <select disabled={busy} value={day} onChange={event => {
        const choice = examples.find(([value]) => value === event.target.value);
        if (choice) { setDay(choice[0]); setMessage(""); }
      }}>
        {examples.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select>
    </label>{" "}
    <button type="button" disabled={busy} onClick={() => void record()}>Record example run</button>
    <p role="status">{message}</p>
  </section>;
}
