import { useEffect, useState, type ReactNode } from "react";
import type { DateOnly, IanaTimeZone } from "../domain/training/dates";
import { returnBaseOpening } from "../domain/training/baseWeekCheck";
import { savedBaseBlock } from "../domain/training/baseWeekProgress";
import { previewThreeDayTrainingCheck, replayThreeDayTraining } from "../domain/training/threeDayTrainingCheck";
import { createFirebaseFirstBaseWeekClient } from "../services/firebaseFirstBaseWeekClient";
import { createFirebaseReturnWeekClient } from "../services/firebaseReturnWeekClient";
import { createThreeDayCalendarClient, type ThreeDayCalendarRequest } from "../services/threeDayCalendarClient";
import { firebaseWeekTransport } from "../services/firebaseWeekTransport";

const calendarTransport = firebaseWeekTransport<ThreeDayCalendarRequest>("internalThreeDayCalendar");
type Review = { path: "marathon" | "return" | "base"; due: DateOnly | undefined };
type Result = { kind: "ready"; review?: Review } | { kind: "error" };

export default function InternalSavedTrainingCheck({ ownerId, zone, today, enabled, children }: {
  today: DateOnly; enabled: boolean; ownerId: string; zone: IanaTimeZone; children: (review?: Review, refresh?: () => void) => ReactNode;
}) {
  const [result, setResult] = useState<Result>();
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!enabled) return;
    let current = true;
    const base = createFirebaseFirstBaseWeekClient(ownerId, zone);
    const returning = createFirebaseReturnWeekClient(ownerId, zone);
    const calendar = createThreeDayCalendarClient(ownerId, "firstBaseWeek", zone, base, calendarTransport);
    async function read(): Promise<Review | undefined> {
      const [race, back, foundation] = await Promise.all([calendar.loadCalendar(), returning.load(), base.load()]);
      if (race) {
        const state = replayThreeDayTraining(race.input, race.trainingChecks ?? []);
        const pending = [...state.reports].reverse().find(report => {
          const decision = previewThreeDayTrainingCheck(race.input, race.trainingChecks ?? [], report, today);
          return decision.proposal || decision.resumption;
        });
        const next = pending ? state.calendar.weeks.find(week => week.week === pending.week) : state.calendar.weeks.find(week => week.phase !== "race" && !state.reports.some(r => r.week === week.week));
        return { path: "marathon", due: next?.workouts.at(-1)?.date };
      }
      const baseWeek = foundation && (savedBaseBlock(foundation.week, foundation)?.week ?? foundation.week);
      const returnWeek = back && (back.followUp && savedBaseBlock(returnBaseOpening(back), back)?.week || back.week);
      const returnDate = returnWeek?.workouts.at(-1)?.date;
      const baseDate = baseWeek?.workouts.at(-1)?.date;
      if (baseDate && (!returnDate || baseDate >= returnDate)) return { path: "base", due: baseDate };
      if (returnDate) return { path: "return", due: returnDate };
    }
    void read().then(review => { if (current) setResult({ kind: "ready", review }); },
      () => { if (current) setResult({ kind: "error" }); });
    return () => { current = false; };
  }, [enabled, ownerId, zone, today, attempt]);
  if (!enabled) return children();
  if (result?.kind === "error") return <div role="alert">Couldn’t load your development account’s training check.
    <button type="button" onClick={() => { setResult(undefined); setAttempt(n => n + 1); }}>Try again</button>
  </div>;
  return result ? children(result.review, () => setAttempt(n => n + 1)) : null;
}
