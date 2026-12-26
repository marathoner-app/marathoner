import { pairedTestFlight } from "../training/runnerBuild";
import { createFiveDayAccountWeekClient, type FiveDayAccountWeekRequest } from "./fiveDayAccountWeekClient";
import { firebaseTrainingWeekTransport, testFlightWeekTransport } from "./firebaseWeekTransport";

const transport = pairedTestFlight
  ? testFlightWeekTransport<FiveDayAccountWeekRequest>("fiveDay")
  : firebaseTrainingWeekTransport<FiveDayAccountWeekRequest>("fiveDay");

export function createFirebaseFiveDayAccountWeekClient(ownerId: string) {
  return createFiveDayAccountWeekClient(ownerId, transport);
}
