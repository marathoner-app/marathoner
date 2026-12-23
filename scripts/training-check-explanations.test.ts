import { expect, it } from "vitest";
import { createDateOnly, createPlannedWorkoutId } from "../src/domain/training";
import { resolveNoChangeExplanation } from "../src/recommendations/recommendationDecisionReviewContent";
import { closedBetaMethodologyManifestFixture as manifest } from "../src/test/closedBetaMethodologyManifest";
import { adaptationRules } from "./beta-adaptation-test-support";

it("has an explanation for every no-change pair in the pinned adaptation rules", () => {
  const command = {
    schemaVersion: 1,
    commandId: "check-explanations",
    manifestVersion: manifest.manifestVersion,
    adaptationArtifactVersion: adaptationRules.adaptationArtifactVersion,
    triggerWorkoutId: createPlannedWorkoutId("matched-workout"),
    evaluationDate: createDateOnly("2026-11-09"),
    confirmedRescheduleTargetDate: null,
  } as const;
  const outcomes = adaptationRules.outcomes.filter(rule => rule.kind === "no_change");
  expect(outcomes).toHaveLength(6);
  const titles = outcomes.map(({ reasonCode, explanationKey }) =>
    resolveNoChangeExplanation({
      status: "no_change", commandId: command.commandId, reasonCode, explanationKey,
    }, command, manifest).title,
  );
  expect(titles).not.toContain("Your schedule hasn’t changed");
  expect(new Set(titles).size).toBe(outcomes.length);
});
