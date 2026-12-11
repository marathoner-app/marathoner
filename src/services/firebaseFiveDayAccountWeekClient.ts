import { createFiveDayAccountWeekClient, type FiveDayAccountWeekRequest } from "./fiveDayAccountWeekClient";
import { firebaseTrainingWeekTransport, testFlightWeekTransport } from "./firebaseWeekTransport";

const transport = import.meta.env.MODE === "ios-beta"
  ? testFlightWeekTransport<FiveDayAccountWeekRequest>("fiveDay")
  : firebaseTrainingWeekTransport<FiveDayAccountWeekRequest>("internalFiveDayAccountWeek");

export function createFirebaseFiveDayAccountWeekClient(ownerId: string) {
  return createFiveDayAccountWeekClient(ownerId, transport);
}
