import { useEffect, useState } from "react";
import { dateOnlyInTimeZone, type IanaTimeZone } from "../domain/training/dates";

// A resumed WebView can retain yesterday's React tree without a new database snapshot.
export function useCalendarClock(zone?: IanaTimeZone) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    if (!zone) return;
    function refresh() {
      const current = new Date();
      setNow(previous => zone && dateOnlyInTimeZone(previous, zone) === dateOnlyInTimeZone(current, zone)
        ? previous : current);
    }
    refresh();
    const timer = window.setInterval(refresh, 30_000);
    window.addEventListener("focus", refresh);
    window.addEventListener("pageshow", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
      window.removeEventListener("pageshow", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [zone]);
  return now;
}
