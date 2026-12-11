import { createFiveDayNextWeekClient, type FiveDayNextWeekRequest } from "./fiveDayNextWeekClient";
import { firebaseWeekTransport } from "./firebaseWeekTransport";

const transport = firebaseWeekTransport<FiveDayNextWeekRequest>("internalFiveDayNextWeek");

export function createFirebaseFiveDayNextWeekClient(ownerId: string) {
  return createFiveDayNextWeekClient(ownerId, transport);
}
