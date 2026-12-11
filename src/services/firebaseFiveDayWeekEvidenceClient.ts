import { createFiveDayWeekEvidenceClient, type FiveDayWeekEvidenceRequest } from "./fiveDayWeekEvidenceClient";
import { firebaseFiveDayTrainingTransport, testFlightWeekTransport } from "./firebaseWeekTransport";

const transport = import.meta.env.MODE === "ios-beta"
  ? testFlightWeekTransport<FiveDayWeekEvidenceRequest>("weeklyCheck")
  : firebaseFiveDayTrainingTransport<FiveDayWeekEvidenceRequest>("internalFiveDayWeekEvidence");

export function createFirebaseFiveDayWeekEvidenceClient(ownerId: string) {
  return createFiveDayWeekEvidenceClient(ownerId, transport);
}
