import { pairedTestFlight } from "../training/runnerBuild";
import { createFiveDayNextWeekClient, type FiveDayNextWeekRequest } from "./fiveDayNextWeekClient";
import { firebaseTrainingWeekTransport, testFlightWeekTransport } from "./firebaseWeekTransport";

const transport = pairedTestFlight
  ? testFlightWeekTransport<FiveDayNextWeekRequest>("nextWeek")
  : firebaseTrainingWeekTransport<FiveDayNextWeekRequest>("nextWeek");

export function createFirebaseFiveDayNextWeekClient(ownerId: string) {
  return createFiveDayNextWeekClient(ownerId, transport);
}
