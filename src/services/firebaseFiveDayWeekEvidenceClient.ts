import { createFiveDayWeekEvidenceClient, type FiveDayWeekEvidenceRequest } from "./fiveDayWeekEvidenceClient";
import { firebaseFiveDayTrainingTransport } from "./firebaseWeekTransport";

const transport = firebaseFiveDayTrainingTransport<FiveDayWeekEvidenceRequest>("internalFiveDayWeekEvidence");

export function createFirebaseFiveDayWeekEvidenceClient(ownerId: string) {
  return createFiveDayWeekEvidenceClient(ownerId, transport);
}
