import { createFiveDayAccountWeekClient, type FiveDayAccountWeekRequest } from "./fiveDayAccountWeekClient";
import { firebaseFiveDayTrainingTransport, testFlightWeekTransport } from "./firebaseWeekTransport";

const transport = import.meta.env.MODE === "ios-beta"
  ? testFlightWeekTransport<FiveDayAccountWeekRequest>("fiveDay")
  : firebaseFiveDayTrainingTransport<FiveDayAccountWeekRequest>("internalFiveDayAccountWeek");

export function createFirebaseFiveDayAccountWeekClient(ownerId: string) {
  return createFiveDayAccountWeekClient(ownerId, transport);
}
