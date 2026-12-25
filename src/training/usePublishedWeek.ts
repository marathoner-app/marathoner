import { createContext, useCallback, useEffect, useRef, useState } from "react";
import type { DateOnly } from "../domain/training/dates";
import type { TrainingPlanId } from "../domain/training/identifiers";
import { developmentWeekWorkoutId } from "../domain/training/developmentWeekIds";
import type { TrainingDataContextValue } from "./TrainingDataContext";

export interface PublishedWeek {
  confirmation?: string;
  planId: TrainingPlanId;
  phase: "base_building" | "learn_to_run" | "marathon_training";
  outings: readonly { date: DateOnly; originalDate?: DateOnly; skipped?: boolean; kind: "run" | "walk_run"; meters?: number; seconds?: number; notes?: string }[];
}

export type WeekUpdate = "saving" | "saved" | null;

type PublishWeek = <T>(save: () => Promise<T>, calendar: (saved: T) => PublishedWeek) => Promise<T>;
export const PublishWeekContext = createContext<PublishWeek>(save => save());

export function usePublishedWeek(training: TrainingDataContextValue) {
  const [pending, setPending] = useState<"saving" | PublishedWeek | null>(null);
  const [receipt, setReceipt] = useState("");
  const latest = useRef(0);
  const publish = useCallback<PublishWeek>(async (save, calendar) => {
    const attempt = ++latest.current;
    setReceipt("");
    setPending("saving");
    try {
      const saved = await save();
      if (attempt === latest.current) setPending(calendar(saved));
      return saved;
    } catch (error) {
      if (attempt === latest.current) setPending(null);
      throw error;
    }
  }, []);

  // The plan ID can stay the same across weeks. Wait for the accepted dates and targets.
  const ready = pending !== null && pending !== "saving" && training.profile !== null
    && training.plans.some(plan => plan.status === "active" && plan.id === pending.planId)
    && pending.outings.every(outing => training.workouts.some(workout =>
      workout.planId === pending.planId && workout.id === developmentWeekWorkoutId(outing.originalDate ?? outing.date)
      && (!outing.skipped || workout.status === "skipped")
      && workout.scheduledDate === outing.date && workout.phase === pending.phase && workout.kind === outing.kind
      && (outing.notes === undefined || workout.notes === outing.notes)
      && workout.targetDistance === outing.meters && workout.targetDuration === outing.seconds));
  useEffect(() => {
    if (!ready) return;
    setReceipt(pending.confirmation ?? "Calendar updated. See your workouts in Plan.");
    setPending(null);
  }, [ready, pending]);
  useEffect(() => {
    if (!receipt) return;
    const timer = setTimeout(() => setReceipt(""), 8000);
    return () => clearTimeout(timer);
  }, [receipt]);
  const weekUpdate: WeekUpdate = !pending || ready ? null : pending === "saving" ? "saving" : "saved";
  return { publish, weekUpdate, receipt };
}
