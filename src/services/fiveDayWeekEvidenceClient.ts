import {
  decodeFiveDayWeekEvidence, type FiveDayWeekEvidence, type FiveDayWeekMutation,
} from "../domain/training/fiveDayWeekEvidence";
import {
  createFiveDayEvidenceClient, matchesSavedOuting, type EvidenceSnapshot, type EvidenceRequest, type FiveDayEvidenceClient,
} from "./fiveDayEvidenceClient";
import type { WeekTransport } from "./reviewedWeekClient";

export type FiveDayWeekEvidenceSnapshot = EvidenceSnapshot<FiveDayWeekEvidence>;
export type FiveDayWeekEvidenceRequest = EvidenceRequest<FiveDayWeekMutation>;
export type FiveDayWeekEvidenceClient = FiveDayEvidenceClient<FiveDayWeekEvidence, FiveDayWeekMutation>;

export function createFiveDayWeekEvidenceClient(
  ownerId: string, transport: WeekTransport<FiveDayWeekEvidenceRequest>,
): FiveDayWeekEvidenceClient {
  return createFiveDayEvidenceClient(ownerId, transport, decodeFiveDayWeekEvidence, (evidence, mutation) => {
    const outing = evidence.days.find(day => day.date === mutation.date);
    return evidence.weekStart === mutation.weekStart && outing !== undefined && matchesSavedOuting(outing, mutation);
  });
}
