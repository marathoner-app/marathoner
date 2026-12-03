import { createContext, useContext } from "react";
import { canonicalJson } from "../domain/materialCommands/contract";
import type { IanaTimeZone } from "../domain/training/dates";
import { THREE_DAY_CALENDAR_VERSION, type ThreeDayCalendarInput } from "../domain/training/threeDayCalendar";
import {
  decodeSavedThreeDayCalendar, type SavedThreeDayCalendar, type ThreeDaySource,
} from "../domain/training/threeDayCalendarAccount";
import type { WeekTransport } from "./reviewedWeekClient";

export interface ThreeDayCalendarAccount {
  load(): Promise<{ calendar: SavedThreeDayCalendar | null; sourceRevision: number | null }>;
  accept(input: ThreeDayCalendarInput, sourceRevision: number, requestId: string): Promise<SavedThreeDayCalendar>;
}

export const ThreeDayCalendarAccountContext = createContext<ThreeDayCalendarAccount | null>(null);
export const useThreeDayCalendarAccount = () => useContext(ThreeDayCalendarAccountContext);

export type ThreeDayCalendarRequest =
  | { action: "load"; expectedOwnerId: string }
  | { action: "save"; expectedOwnerId: string; expectedRevision: 0; requestId: string; mutation: {
      version: typeof THREE_DAY_CALENDAR_VERSION; source: ThreeDaySource; sourceRevision: number;
      input: ThreeDayCalendarInput; deviceTimeZone: IanaTimeZone;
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
  return {
    async load() {
      checkOwner();
      const [calendar, base] = await Promise.all([request({ action: "load", expectedOwnerId: ownerId }), baseClient.load()]);
      checkOwner();
      return { calendar, sourceRevision: base?.revision ?? null };
    },
    async accept(input, sourceRevision, requestId) {
      const calendar = await request({ action: "save", expectedOwnerId: ownerId, expectedRevision: 0, requestId,
        mutation: { version: THREE_DAY_CALENDAR_VERSION, source, sourceRevision, input, deviceTimeZone } });
      if (!calendar || calendar.source !== source || calendar.sourceRevision !== sourceRevision ||
          canonicalJson(calendar.input) !== canonicalJson(input)) {
        throw new Error("The race calendar acceptance could not be confirmed. Reopen it before trying again.");
      }
      return calendar;
    },
  };
}
