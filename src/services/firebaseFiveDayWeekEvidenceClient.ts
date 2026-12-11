import { createFiveDayWeekEvidenceClient, type FiveDayWeekEvidenceRequest } from "./fiveDayWeekEvidenceClient";
import { firebaseTrainingWeekTransport, testFlightWeekTransport } from "./firebaseWeekTransport";

const transport = import.meta.env.MODE === "ios-beta"
  ? testFlightWeekTransport<FiveDayWeekEvidenceRequest>("weeklyCheck")
  : firebaseTrainingWeekTransport<FiveDayWeekEvidenceRequest>("internalFiveDayWeekEvidence");

export function createFirebaseFiveDayWeekEvidenceClient(ownerId: string) {
  return createFiveDayWeekEvidenceClient(ownerId, transport);
}
