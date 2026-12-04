import { createFiveDayWednesdayEvidenceClient, type FiveDayWednesdayEvidenceRequest } from "./fiveDayWednesdayEvidenceClient";
import { firebaseWeekTransport } from "./firebaseWeekTransport";

const transport = firebaseWeekTransport<FiveDayWednesdayEvidenceRequest>("internalFiveDayWednesdayEvidence");

export function createFirebaseFiveDayWednesdayEvidenceClient(ownerId: string) {
  return createFiveDayWednesdayEvidenceClient(ownerId, transport);
}
