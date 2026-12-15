import { useEffect, useState, type ReactNode } from "react";
import type { DateOnly, IanaTimeZone } from "../domain/training/dates";
import { loadFiveDayRace } from "../services/fiveDayMarathonClient";
import { addDays } from "../domain/training/rehearsalWeekCalendar";
import { reviewNumber } from "../domain/training/fiveDayPersonalCalendar";
import { returnBaseOpening } from "../domain/training/baseWeekCheck";
import { savedBaseBlock } from "../domain/training/baseWeekProgress";
import { nextThreeDayReview, replayThreeDayTraining } from "../domain/training/threeDayTrainingCheck";
import { createFirebaseFirstBaseWeekClient } from "../services/firebaseFirstBaseWeekClient";
import { createFirebaseReturnWeekClient } from "../services/firebaseReturnWeekClient";
import { createThreeDayCalendarClient, type ThreeDayCalendarRequest } from "../services/threeDayCalendarClient";
import { firebaseTrainingWeekTransport, firebaseWeekTransport } from "../services/firebaseWeekTransport";

const calendarTransport = firebaseWeekTransport<ThreeDayCalendarRequest>("internalThreeDayCalendar");
const personalTransport = firebaseTrainingWeekTransport<ThreeDayCalendarRequest>("internalThreeDayCalendar");
type Review = { path: "five-marathon" | "marathon" | "return" | "base"; due: DateOnly | undefined };
type Result = { kind: "ready"; review?: Review } | { kind: "error" };

export default function InternalSavedTrainingCheck({ fiveDayRace, personalMarathon, ownerId, zone, today, enabled, children }: {
  fiveDayRace?: boolean; personalMarathon?: boolean; today: DateOnly; enabled: boolean; ownerId: string; zone: IanaTimeZone; children: (review?: Review, refresh?: () => void) => ReactNode;
}) {
  const [result, setResult] = useState<Result>();
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!enabled) return;
    let current = true;
    const base = createFirebaseFirstBaseWeekClient(ownerId, zone);
    const returning = createFirebaseReturnWeekClient(ownerId, zone);
    const calendar = createThreeDayCalendarClient(ownerId, "firstBaseWeek", zone, base, personalMarathon ? personalTransport : calendarTransport);
    async function read(): Promise<Review | undefined> {
      if (fiveDayRace) {
        const { plan, facts } = await loadFiveDayRace(ownerId);
        if (!plan) throw new Error("Missing five-day race calendar.");
        return { path: "five-marathon", due: reviewNumber(plan, today) < 20 ? addDays(facts.start, 6) : undefined };
      }
      const race = await calendar.loadCalendar();
      if (personalMarathon && !race) throw new Error("Missing personal race calendar.");
      if (race) {
        const state = replayThreeDayTraining(race.input, race.trainingChecks ?? []);
        const next = nextThreeDayReview(race.input, state, today);
        return { path: "marathon", due: next?.workouts.at(-1)?.date };
      }
      const [back, foundation] = await Promise.all([returning.load(), base.load()]);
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
  }, [enabled, ownerId, zone, today, attempt, personalMarathon, fiveDayRace]);
  if (!enabled) return children();
  if (result?.kind === "error") return <div role="alert">Couldn’t load your development account’s training check.
    <button type="button" onClick={() => { setResult(undefined); setAttempt(n => n + 1); }}>Try again</button>
  </div>;
  return result ? children(result.review, () => setAttempt(n => n + 1)) : null;
}
