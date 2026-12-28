import { foundingBeta, pairedTestFlight } from "../training/runnerBuild";
import { fiveDayCalendarTargets } from "../domain/training/fiveDayOptional";
import { getFirebaseApp } from "../services/firebaseClient";
import { bindVisiblePlan } from "../services/firebaseWeekTransport";
import { useLayoutEffect, useMemo, type ReactNode } from "react";
import { createFirebaseFiveDayAccountWeekClient } from "../services/firebaseFiveDayAccountWeekClient";
import { createFirebaseFiveDayWeekEvidenceClient } from "../services/firebaseFiveDayWeekEvidenceClient";
import { createFirebaseFiveDayNextWeekClient } from "../services/firebaseFiveDayNextWeekClient";
import { isTwoDayTestFlightAccount } from "../domain/training/testFlightRunnerAccounts";
import { useTrainingData } from "../training/useTrainingData";
import { fitsFiveDayTrainingStart, restoreFiveDayAccountWeek } from "../domain/training/fiveDayAccountWeek";
import { developmentWeekPlanIds } from "../domain/training/developmentWeekIds";
import { milesToMeters } from "../domain/training/units";
import { PublishWeekContext, usePublishedWeek, type PublishedWeek, type WeekUpdate } from "../training/usePublishedWeek";
import type { DateOnly } from "../domain/training/dates";
import type { FiveDayAccountWeekClient } from "../services/fiveDayAccountWeekClient";
import type { FiveDayNextWeekClient } from "../services/fiveDayNextWeekClient";
import InternalFiveDayAccountWeek from "./InternalFiveDayAccountWeek";

type CalendarDays = readonly { readonly date: DateOnly; readonly miles: number }[];

function fiveDayCalendar(days: CalendarDays): PublishedWeek {
  return {
    planId: developmentWeekPlanIds.fiveDay,
    phase: "base_building",
    outings: days.filter(day => day.miles > 0).map(day => ({
      date: day.date, kind: "run", meters: milesToMeters(day.miles),
    })),
  };
}

export default function RunnerTrainingWeeks({ ownerId, surface, children }: {
  ownerId: string;
  surface: "home" | "plan";
  children: (panel: ReactNode, weekUpdate: WeekUpdate, fiveDayReviewAvailable: boolean, receipt: string) => ReactNode;
}) {
  const training = useTrainingData();
  const approval = training.activePlanState?.approvedAt;
  useLayoutEffect(() => foundingBeta ? bindVisiblePlan(ownerId, approval) : undefined, [ownerId, approval]);
  const activePlan = training.plans.find(plan => plan.status === "active");
  const { publish, weekUpdate, receipt } = usePublishedWeek(training);
  const { reload } = training;
  const { client, nextWeekClient } = useMemo(() => {
    const opening = createFirebaseFiveDayAccountWeekClient(ownerId);
    const followUp = createFirebaseFiveDayNextWeekClient(ownerId);

    function publishAndReload<T>(save: () => Promise<T>, days: (saved: T) => CalendarDays) {
      return publish(save, saved => {
        void reload();
        return fiveDayCalendar(days(saved));
      });
    }

    const client: FiveDayAccountWeekClient = {
      load: opening.load,
      save: (revision, mutation, requestId) => {
        const save = () => opening.save(revision, mutation, requestId);
        return mutation.kind === "startTraining" ? publishAndReload(save, saved => fiveDayCalendarTargets(restoreFiveDayAccountWeek(saved))) : save();
      },
    };
    const nextWeekClient: FiveDayNextWeekClient = {
      load: followUp.load,
      save: (...args) => publishAndReload(() => followUp.save(...args), saved => fiveDayCalendarTargets(saved.week)),
    };
    return { client, nextWeekClient };
  }, [ownerId, publish, reload]);
  const evidenceClient = useMemo(() => createFirebaseFiveDayWeekEvidenceClient(ownerId), [ownerId]);

  const fullCalendar = surface === "home" && (foundingBeta || (import.meta.env.MODE === "internal-plan-rehearsal"
    && getFirebaseApp().options.projectId === "demo-marathoner"));
  const allowMarathon = fullCalendar && (activePlan ? activePlan.id === developmentWeekPlanIds.fiveDay : fitsFiveDayTrainingStart(training.profile, 30));

  return <PublishWeekContext.Provider value={publish}>
    {pairedTestFlight && isTwoDayTestFlightAccount(ownerId) ? children(null, weekUpdate, false, receipt) :
    <InternalFiveDayAccountWeek approval={approval} allowOptional={fullCalendar} allowMarathon={allowMarathon} ownerId={ownerId} client={client} evidenceClient={evidenceClient}
      nextWeekClient={nextWeekClient} surface={surface} trainingProfile={training.profile} activePlanId={activePlan?.id ?? null}>
      {(panel, reviewAvailable) => children(panel, weekUpdate, reviewAvailable, receipt)}
    </InternalFiveDayAccountWeek>}
  </PublishWeekContext.Provider>;
}
