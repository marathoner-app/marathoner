import { pairedTestFlight } from "../training/runnerBuild";
import { createFiveDayWeekEvidenceClient, type FiveDayWeekEvidenceRequest } from "./fiveDayWeekEvidenceClient";
import { firebaseTrainingWeekTransport, testFlightWeekTransport } from "./firebaseWeekTransport";

const transport = pairedTestFlight
  ? testFlightWeekTransport<FiveDayWeekEvidenceRequest>("weeklyCheck")
  : firebaseTrainingWeekTransport<FiveDayWeekEvidenceRequest>("weeklyCheck");

export function createFirebaseFiveDayWeekEvidenceClient(ownerId: string) {
  return createFiveDayWeekEvidenceClient(ownerId, transport);
}
