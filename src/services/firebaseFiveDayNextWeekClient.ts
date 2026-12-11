import { createFiveDayNextWeekClient, type FiveDayNextWeekRequest } from "./fiveDayNextWeekClient";
import { firebaseFiveDayTrainingTransport } from "./firebaseWeekTransport";

const transport = firebaseFiveDayTrainingTransport<FiveDayNextWeekRequest>("internalFiveDayNextWeek");

export function createFirebaseFiveDayNextWeekClient(ownerId: string) {
  return createFiveDayNextWeekClient(ownerId, transport);
}
