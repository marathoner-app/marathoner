import { useContext, useMemo } from "react";
import { developmentWeekPlanIds } from "../domain/training/developmentWeekIds";
import type { TwoDayFoundationClient } from "../services/twoDayFoundationClient";
import { PublishWeekContext } from "./usePublishedWeek";

export function useTwoDayCalendarClient(client: TwoDayFoundationClient, personal: boolean) {
  const publish = useContext(PublishWeekContext);
  return useMemo<TwoDayFoundationClient>(() => {
    if (!personal) return client;
    return {
      load: client.load,
      save: (...args) => publish(() => client.save(...args), ({ week }) => ({
        planId: developmentWeekPlanIds.twoDay, phase: "base_building",
        outings: week.workouts.map(({ date, minutes }) => ({
          date, seconds: minutes * 60, kind: week.rhythm.kind === "continuous" ? "run" : "walk_run",
        })),
      })),
    };
  }, [client, personal, publish]);
}
