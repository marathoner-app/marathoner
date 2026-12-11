import { useEffect, useMemo, useState, type ReactNode } from "react";
import { createFirebaseFiveDayAccountWeekClient } from "../services/firebaseFiveDayAccountWeekClient";
import { createFirebaseFiveDayWeekEvidenceClient } from "../services/firebaseFiveDayWeekEvidenceClient";
import { createFirebaseFiveDayNextWeekClient } from "../services/firebaseFiveDayNextWeekClient";
import { useTrainingData } from "../training/useTrainingData";
import { restoreFiveDayAccountWeek } from "../domain/training/fiveDayAccountWeek";
import { developmentWeekPlanIds, developmentWeekWorkoutId } from "../domain/training/developmentWeekIds";
import { milesToMeters } from "../domain/training/units";
import type { DateOnly } from "../domain/training/dates";
import type { FiveDayAccountWeekClient } from "../services/fiveDayAccountWeekClient";
import type { FiveDayNextWeekClient } from "../services/fiveDayNextWeekClient";
import InternalFiveDayAccountWeek from "./InternalFiveDayAccountWeek";

type CalendarDays = readonly { readonly date: DateOnly; readonly miles: number }[];

export default function InternalFiveDayAccountWeekLive({ ownerId, surface, children }: {
  ownerId: string;
  surface: "home" | "plan";
  children: (panel: ReactNode, updatingNextWorkout: boolean) => ReactNode;
}) {
  const training = useTrainingData();
  const activePlan = training.plans.find(plan => plan.status === "active");
  const [pending, setPending] = useState<"saving" | CalendarDays | null>(null);
  const { reload } = training;
  const { client, nextWeekClient } = useMemo(() => {
    const opening = createFirebaseFiveDayAccountWeekClient(ownerId);
    const followUp = createFirebaseFiveDayNextWeekClient(ownerId);

    async function publish<T>(save: () => Promise<T>, calendar: (result: T) => CalendarDays) {
      setPending("saving");
      try {
        const result = await save();
        setPending(calendar(result).filter(day => day.miles > 0));
        void reload();
        return result;
      } catch (error) {
        setPending(null);
        throw error;
      }
    }

    const client: FiveDayAccountWeekClient = {
      load: opening.load,
      save: (revision, mutation, requestId) => {
        const save = () => opening.save(revision, mutation, requestId);
        return mutation.kind === "startTraining" ? publish(save, saved => restoreFiveDayAccountWeek(saved).days) : save();
      },
    };
    const nextWeekClient: FiveDayNextWeekClient = {
      load: followUp.load,
      save: (...args) => publish(() => followUp.save(...args), saved => saved.week.days),
    };
    return { client, nextWeekClient };
  }, [ownerId, reload]);
  const evidenceClient = useMemo(() => createFirebaseFiveDayWeekEvidenceClient(ownerId), [ownerId]);

  // The same plan ID spans both weeks. Its previous workouts can arrive before the newly published ones.
  const calendarReady = pending !== null && pending !== "saving" && training.profile !== null
    && activePlan?.id === developmentWeekPlanIds.fiveDay
    && pending.every(day => training.workouts.some(workout =>
      workout.planId === activePlan.id && workout.id === developmentWeekWorkoutId(day.date)
      && workout.scheduledDate === day.date && workout.kind === "run" && workout.targetDistance === milesToMeters(day.miles)));
  useEffect(() => {
    if (calendarReady) setPending(null);
  }, [calendarReady]);

  return <InternalFiveDayAccountWeek ownerId={ownerId} client={client} evidenceClient={evidenceClient} nextWeekClient={nextWeekClient} surface={surface}
    trainingProfile={training.profile} activePlanId={activePlan?.id ?? null}>
    {panel => children(panel, pending !== null && !calendarReady)}
  </InternalFiveDayAccountWeek>;
}
