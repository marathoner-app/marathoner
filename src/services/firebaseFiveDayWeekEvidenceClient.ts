import { createFiveDayWeekEvidenceClient, type FiveDayWeekEvidenceRequest } from "./fiveDayWeekEvidenceClient";
import { firebaseWeekTransport } from "./firebaseWeekTransport";

const transport = firebaseWeekTransport<FiveDayWeekEvidenceRequest>("internalFiveDayWeekEvidence");

export function createFirebaseFiveDayWeekEvidenceClient(ownerId: string) {
  return createFiveDayWeekEvidenceClient(ownerId, transport);
}
