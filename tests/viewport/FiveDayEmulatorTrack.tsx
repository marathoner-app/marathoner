import { useState } from "react";
import { httpsCallable, type Functions } from "firebase/functions";
import { isMaterialCommandResult } from "../../src/domain/materialCommands/contract";
import { restoreFiveDayAccountWeek } from "../../src/domain/training/fiveDayAccountWeek";
import { addDays } from "../../src/domain/training/rehearsalWeekCalendar";
import type { FiveDayAccountWeekClient } from "../../src/services/fiveDayAccountWeekClient";
import { fiveDayTrackCommand } from "../support/fiveDayTrackCommand";

// Only mounted from the loopback fixture after it signs in a fictional runner.
export default function FiveDayEmulatorTrack({ client, functions }: {
  client: FiveDayAccountWeekClient; functions: Functions;
}) {
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  async function record(wednesday: boolean) {
    setBusy(true);
    try {
      const plan = await client.load();
      if (!plan || plan.revision !== 2) {
        setMessage("Accept the 25-mile practice week first.");
        return;
      }
      const { startDate } = restoreFiveDayAccountWeek(plan);
      const date = addDays(startDate, wednesday ? 2 : 0);
      const miles = wednesday ? 4 : 2;
      // Stable IDs let a maintainer press this more than once without creating extra runs.
      const request = fiveDayTrackCommand(date, miles, `five-day-example-${date}-${miles}mi`);
      const { data } = await httpsCallable(functions, "submitMaterialCommand")(request);
      if (!isMaterialCommandResult(data) || data.status !== "run_completed") throw new Error();
      setMessage(`Recorded ${miles} miles on ${date}. Open or refresh Wednesday Training Check.`);
    } catch {
      setMessage("The example run could not be recorded. Check the local emulators and try again.");
    } finally {
      setBusy(false);
    }
  }
  return <section aria-label="Local Track examples">
    <h2>Try a Track entry</h2>
    <p>These buttons record activities for this fictional account using the same command as Track.</p>
    <button type="button" disabled={busy} onClick={() => void record(true)}>Record 4 miles on Wednesday</button>{" "}
    <button type="button" disabled={busy} onClick={() => void record(false)}>Record 2 miles on Monday</button>
    <p role="status">{message}</p>
  </section>;
}
