import { createFiveDayAccountWeekClient, type FiveDayAccountWeekRequest } from "./fiveDayAccountWeekClient";
import { firebaseFiveDayTrainingTransport } from "./firebaseWeekTransport";

const transport = firebaseFiveDayTrainingTransport<FiveDayAccountWeekRequest>("internalFiveDayAccountWeek");

export function createFirebaseFiveDayAccountWeekClient(ownerId: string) {
  return createFiveDayAccountWeekClient(ownerId, transport);
}
