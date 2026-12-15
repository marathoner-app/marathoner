import { useContext, useMemo } from "react";
import { developmentWeekPlanIds } from "../domain/training/developmentWeekIds";
import { currentReturnWeek } from "../domain/training/returnWeek";
import type { ReturnWeekClient } from "../services/returnWeekClient";
import { PublishWeekContext } from "./usePublishedWeek";

export function useReturnCalendarClient(client: ReturnWeekClient, personal: boolean) {
  const publish = useContext(PublishWeekContext);
  return useMemo<ReturnWeekClient>(() => {
    if (!personal) return client;
    return {
      load: client.load,
      save: (...args) => publish(() => client.save(...args), plan => ({
        planId: developmentWeekPlanIds.returning, phase: "base_building",
        outings: currentReturnWeek(plan).workouts.map(({ date, minutes }) => ({
          date, seconds: minutes * 60, kind: plan.mode.kind === "continuous" ? "run" : "walk_run",
        })),
      })),
    };
  }, [client, personal, publish]);
}
