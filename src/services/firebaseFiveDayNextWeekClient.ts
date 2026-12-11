import { createFiveDayNextWeekClient, type FiveDayNextWeekRequest } from "./fiveDayNextWeekClient";
import { firebaseFiveDayTrainingTransport, testFlightWeekTransport } from "./firebaseWeekTransport";

const transport = import.meta.env.MODE === "ios-beta"
  ? testFlightWeekTransport<FiveDayNextWeekRequest>("nextWeek")
  : firebaseFiveDayTrainingTransport<FiveDayNextWeekRequest>("internalFiveDayNextWeek");

export function createFirebaseFiveDayNextWeekClient(ownerId: string) {
  return createFiveDayNextWeekClient(ownerId, transport);
}
