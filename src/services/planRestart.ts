import type { ActivePlanState, UserProfile } from "../domain/training";
import { dateOnlyInTimeZone } from "../domain/training/dates";
import type { TrainingOperation } from "../domain/training/foundingTraining";
import { createRunnerProfileDraft, type RunnerProfileDraft } from "../onboarding/runnerProfileDraft";
import { firebaseWeekTransport } from "./firebaseWeekTransport";

export function beginRestart(profile: UserProfile, state: ActivePlanState) {
  return {
    planId: state.activePlanId, revision: state.activePlanRevision,
    profileUpdatedAt: profile.updatedAt, today: dateOnlyInTimeZone(new Date(), profile.timeZone),
    draft: { ...createRunnerProfileDraft(null), displayName: profile.displayName ?? "",
      preferredDistanceUnit: profile.preferredDistanceUnit },
  };
}

export type Restart = ReturnType<typeof beginRestart> & { draft: RunnerProfileDraft };
export type Replacement = {
  operation: TrainingOperation;
  request: object;
  resolve(result: unknown): void;
  reject(reason: Error): void;
};

export async function requestRestart(owner: string, restart: Restart, operation: TrainingOperation, request: object) {
  const transport = firebaseWeekTransport<object>(operation);
  const verify = () => {
    if (transport.currentOwner() !== owner) throw new Error("Your account changed.");
  };
  verify();
  const result = await transport.call({ ...request, expectedOwnerId: owner, restart });
  verify();
  return result;
}

// The starting-week editors expect a transport. Their Save only stages the exact
// dated request. The enclosing confirmation owns the write and any retry.
export function previewTransport(owner: string, stage: (choice: Replacement) => void, operation: TrainingOperation) {
  return {
    currentOwner: () => owner,
    async call(request: object) {
      if ("action" in request && request.action === "load") return { plan: null };
      const wire: Record<string, unknown> = { ...request };
      delete wire.trainingWeek;
      return new Promise<unknown>((resolve, reject) => stage({ operation, request: wire, resolve, reject }));
    },
  };
}
