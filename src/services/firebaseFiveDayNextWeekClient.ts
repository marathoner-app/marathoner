import { createFiveDayNextWeekClient, type FiveDayNextWeekRequest } from "./fiveDayNextWeekClient";
import { firebaseTrainingWeekTransport, testFlightWeekTransport } from "./firebaseWeekTransport";

const transport = import.meta.env.MODE === "ios-beta"
  ? testFlightWeekTransport<FiveDayNextWeekRequest>("nextWeek")
  : firebaseTrainingWeekTransport<FiveDayNextWeekRequest>("internalFiveDayNextWeek");

export function createFirebaseFiveDayNextWeekClient(ownerId: string) {
  return createFiveDayNextWeekClient(ownerId, transport);
}
