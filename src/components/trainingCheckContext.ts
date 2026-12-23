import { createContext, useContext, type ReactNode } from "react";
import type { DateOnly } from "../domain/training/dates";
import type { Weekday, WorkoutAssessment } from "../domain/training/types";

export interface TrainingCheckEvidence {
  readonly reportUnconfirmedSave?: (unconfirmed: boolean) => void;
  readonly dayLimits?: Partial<Record<Weekday, number>>;
  readonly pace?: number | null;
  readonly days: readonly Weekday[];
  readonly reviewWeek?: (end: DateOnly) => ReactNode;
  readonly assessments?: ReadonlyMap<DateOnly, WorkoutAssessment | "matched">;
  readonly linkedMinutes: ReadonlyMap<DateOnly, number>;
}

// Keep server-derived reviews current when the runner corrects a match inside the open dialog.
export function assessmentKey(evidence: TrainingCheckEvidence | null) {
  return JSON.stringify(Array.from(evidence?.assessments ?? []).sort());
}

export const TrainingCheckContext = createContext<TrainingCheckEvidence | null>(null);
export const useTrainingCheck = () => useContext(TrainingCheckContext);
