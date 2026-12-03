import { useEffect, useState } from "react";
import type { DateOnly } from "../domain/training/dates";
import type { SavedThreeDayCalendar } from "../domain/training/threeDayCalendarAccount";
import type { ThreeDayCalendarAccount } from "../services/threeDayCalendarClient";
import AcceptedThreeDayCalendar from "./AcceptedThreeDayCalendar";
import "./FirstBaseWeekRehearsal.css";

export default function ThreeDayCalendarTrainingEntry({ today, client }: { today: DateOnly; client: ThreeDayCalendarAccount }) {
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState<{ client: ThreeDayCalendarAccount; attempt: number; calendar: SavedThreeDayCalendar | null; failed?: boolean } | null>(null);
  useEffect(() => {
    let active = true;
    client.loadCalendar().then(
      calendar => { if (active) setLoaded({ client, attempt, calendar }); },
      () => { if (active) setLoaded({ client, attempt, calendar: null, failed: true }); },
    );
    return () => { active = false; };
  }, [client, attempt]);
  const current = loaded?.client === client && loaded.attempt === attempt ? loaded : null;
  const reload = () => setAttempt(value => value + 1);
  return <div className="first-base-week">
    {!current ? <p role="status">Loading your marathon calendar…</p>
      : current.failed ? <div role="alert"><p>Your marathon calendar could not be loaded.</p>
        <button type="button" onClick={reload}>Reload saved calendar</button></div>
      : current.calendar ? <AcceptedThreeDayCalendar accepted={current.calendar} today={today} client={client}
        onSaved={calendar => setLoaded({ client, attempt, calendar })} reload={reload} />
      : <p>You can check in here once you accept a three-day marathon calendar from your base training.</p>}
  </div>;
}
