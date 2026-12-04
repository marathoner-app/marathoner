import { createFiveDayAccountWeekClient, type FiveDayAccountWeekRequest } from "./fiveDayAccountWeekClient";
import { firebaseWeekTransport } from "./firebaseWeekTransport";

const transport = firebaseWeekTransport<FiveDayAccountWeekRequest>("internalFiveDayAccountWeek");

export function createFirebaseFiveDayAccountWeekClient(ownerId: string) {
  return createFiveDayAccountWeekClient(ownerId, transport);
}
