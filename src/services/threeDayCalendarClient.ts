import { developmentWeekPlanIds } from "../domain/training/developmentWeekIds";
import { personalThreeDayOutings } from "../domain/training/threeDayPersonalCalendar";
import type { PublishedWeek } from "../training/usePublishedWeek";
import { createContext, useContext, type ReactNode } from "react";
import { canonicalJson } from "../domain/materialCommands/contract";
import type { IanaTimeZone } from "../domain/training/dates";
import { THREE_DAY_CALENDAR_VERSION, type ThreeDayCalendarInput } from "../domain/training/threeDayCalendar";
import {
  decodeSavedThreeDayCalendar, type SavedThreeDayCalendar, type ThreeDaySource,
} from "../domain/training/threeDayCalendarAccount";
import { THREE_DAY_CHECK_VERSION, type ThreeDayTrainingAction } from "../domain/training/threeDayTrainingCheck";
import type { WeekTransport } from "./reviewedWeekClient";

export interface ThreeDayCalendarAccount {
  readonly personal?: boolean;
  readonly futureGoal?: ReactNode;
  loadCalendar(): Promise<SavedThreeDayCalendar | null>;
  load(): Promise<{ calendar: SavedThreeDayCalendar | null; sourceRevision: number | null }>;
  saveCheck(expectedRevision: number, action: ThreeDayTrainingAction, requestId: string): Promise<SavedThreeDayCalendar>;
  accept(input: ThreeDayCalendarInput, sourceRevision: number, requestId: string): Promise<SavedThreeDayCalendar>;
}

export const ThreeDayCalendarAccountContext = createContext<ThreeDayCalendarAccount | null>(null);
export const useThreeDayCalendarAccount = () => useContext(ThreeDayCalendarAccountContext);

export type ThreeDayCalendarRequest =
  | { action: "load"; expectedOwnerId: string }
  | { action: "save"; expectedOwnerId: string; expectedRevision: 0; requestId: string; mutation: {
      version: typeof THREE_DAY_CALENDAR_VERSION; source: ThreeDaySource; sourceRevision: number;
      input: ThreeDayCalendarInput; deviceTimeZone: IanaTimeZone;
    } }
  | { action: "save"; expectedOwnerId: string; expectedRevision: number; requestId: string; mutation: {
      version: typeof THREE_DAY_CHECK_VERSION; action: ThreeDayTrainingAction; deviceTimeZone: IanaTimeZone;
    } };

export function createThreeDayCalendarClient(
  ownerId: string, source: ThreeDaySource, deviceTimeZone: IanaTimeZone,
  baseClient: { load(): Promise<{ revision: number } | null> }, transport: WeekTransport<ThreeDayCalendarRequest>,
): ThreeDayCalendarAccount {
  function checkOwner() {
    if (!ownerId || transport.currentOwner() !== ownerId) throw new Error("Your account changed. Reopen your calendar.");
  }
  async function request(envelope: ThreeDayCalendarRequest) {
    checkOwner();
    const response = await transport.call(envelope);
    checkOwner();
    if (!response || typeof response !== "object" || !("plan" in response)) throw new Error("Unreadable race calendar response.");
    return response.plan === null ? null : decodeSavedThreeDayCalendar(response.plan);
  }
  const loadCalendar = () => request({ action: "load", expectedOwnerId: ownerId });
  return {
    loadCalendar,
    async load() {
      checkOwner();
      const [calendar, base] = await Promise.all([loadCalendar(), baseClient.load()]);
      checkOwner();
      return { calendar, sourceRevision: base?.revision ?? null };
    },
    async saveCheck(expectedRevision, action, requestId) {
      const calendar = await request({ action: "save", expectedOwnerId: ownerId, expectedRevision, requestId,
        mutation: { version: THREE_DAY_CHECK_VERSION, action, deviceTimeZone } });
      if (!calendar || calendar.revision !== expectedRevision + 1 ||
          canonicalJson(calendar.trainingChecks?.at(-1)?.action ?? null) !== canonicalJson(action)) {
        throw new Error("The training check-in could not be confirmed. Reopen your calendar.");
      }
      return calendar;
    },
    async accept(input, sourceRevision, requestId) {
      const calendar = await request({ action: "save", expectedOwnerId: ownerId, expectedRevision: 0, requestId,
        mutation: { version: THREE_DAY_CALENDAR_VERSION, source, sourceRevision, input, deviceTimeZone } });
      if (!calendar || calendar.revision !== 1 || calendar.source !== source || calendar.sourceRevision !== sourceRevision ||
          canonicalJson(calendar.input) !== canonicalJson(input)) {
        throw new Error("The race calendar acceptance could not be confirmed. Reopen it before trying again.");
      }
      return calendar;
    },
  };
}

export function marathonTargets(plan: SavedThreeDayCalendar): PublishedWeek {
  return {
    planId: developmentWeekPlanIds.threeDay, phase: "marathon_training",
    outings: personalThreeDayOutings(plan).map(run => ({
      date: run.date, originalDate: run.originalDate, skipped: run.skipped, kind: run.kind, seconds: run.targetDuration, meters: run.targetDistance,
    })),
  };
}
