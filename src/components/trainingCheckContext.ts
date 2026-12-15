import { createContext, useContext } from "react";
import type { DateOnly } from "../domain/training/dates";
import type { Weekday } from "../domain/training/types";

export interface TrainingCheckEvidence {
  readonly reportUnconfirmedSave?: (unconfirmed: boolean) => void;
  readonly dayLimits?: Partial<Record<Weekday, number>>;
  readonly pace?: number | null;
  readonly days: readonly Weekday[];
  readonly linkedMinutes: ReadonlyMap<DateOnly, number>;
}

export const TrainingCheckContext = createContext<TrainingCheckEvidence | null>(null);
export const useTrainingCheck = () => useContext(TrainingCheckContext);
