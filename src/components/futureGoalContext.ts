import { createContext, useContext } from "react";
import type { SavedGoal, FuturePlanGoal } from "../domain/training/futurePlanGoal";
import type { UserProfile } from "../domain/training/types";

interface GoalState {
  profile: UserProfile;
  planId?: string | null;
  saved?: SavedGoal | null;
  busy: boolean;
  failed: boolean;
  reload: () => void;
  save: (goal: FuturePlanGoal) => Promise<boolean>;
}

export const GoalContext = createContext<GoalState | null>(null);
export const usePlanGoal = () => useContext(GoalContext);
