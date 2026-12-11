import {
  decodeFiveDayWednesdayEvidence, type FiveDayWednesdayEvidence, type FiveDayWednesdayMutation,
} from "../domain/training/fiveDayWednesdayEvidence";
import {
  createFiveDayEvidenceClient, matchesSavedOuting, type EvidenceSnapshot, type EvidenceRequest, type FiveDayEvidenceClient,
} from "./fiveDayEvidenceClient";
import type { WeekTransport } from "./reviewedWeekClient";

export type FiveDayWednesdayEvidenceSnapshot = EvidenceSnapshot<FiveDayWednesdayEvidence>;
export type FiveDayWednesdayEvidenceRequest = EvidenceRequest<FiveDayWednesdayMutation>;
export type FiveDayWednesdayEvidenceClient = FiveDayEvidenceClient<FiveDayWednesdayEvidence, FiveDayWednesdayMutation>;

export function createFiveDayWednesdayEvidenceClient(
  ownerId: string, transport: WeekTransport<FiveDayWednesdayEvidenceRequest>,
): FiveDayWednesdayEvidenceClient {
  return createFiveDayEvidenceClient(ownerId, transport, decodeFiveDayWednesdayEvidence,
    (evidence, mutation) => evidence.weekStart === mutation.weekStart && matchesSavedOuting(evidence, mutation));
}
