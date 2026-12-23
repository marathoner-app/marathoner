import manifestText from "virtual:closed-beta-provisional-methodology-manifest";
import type {
  ClosedBetaAdaptationRecommendationCommand,
  ClosedBetaAdaptationRecommendationResult,
} from "../domain/recommendations/closedBetaAdaptationRecommendation";
import type { AdaptationDecision } from "../domain/training/adaptationEvaluation";
import type {
  GuidanceArtifactVersion,
  GuidanceReviewEvidenceV1,
  GuidanceReviewerRole,
  GuidanceReviewState,
} from "../domain/guidance";
import { createGuidanceArtifactVersion } from "../domain/guidance";
import type {
  RecommendationAction,
  RecommendationEvidenceV2,
} from "../domain/recommendations";
import type { ClosedBetaProvisionalMethodologyManifest } from "../domain/methodology/closedBetaProvisionalMethodology";
import { isUtcDateTime } from "../domain/training";
import { isIdentifierValue } from "../domain/training/identifiers";
import type { RecommendationDecisionReviewModel } from "../components/RecommendationDecisionReview";

const STABLE_ARTIFACT_VERSION_PATTERN =
  /^[a-z][a-z0-9-]*@\d+\.\d+\.\d+$/;
const DRAFT_ARTIFACT_VERSION_PATTERN =
  /^[a-z][a-z0-9-]*@\d+\.\d+\.\d+-draft$/;

const draftContentVersion = createGuidanceArtifactVersion(
  "beta-guidance@0.1.0-draft",
);

type NoChangeDecision = Extract<AdaptationDecision, `no_change_${string}`>;
type Explanation = { readonly title: string; readonly message: string };

const unchanged = {
  title: "Your schedule hasn’t changed",
  message: "The check returned no change, but the reason is unavailable. Your workout dates and targets are the same. There’s nothing to approve.",
};

// These are explanations of confirmed decisions, never rules for choosing one.
const noChangeExplanations = {
  no_change_recovery_already_scheduled: {
    title: "Your plan already makes room for recovery",
    message: "Next week already limits your training load. Your workouts stay as scheduled. If you skipped a run, there’s no extra run to make up.",
  },
  no_change_insufficient_pattern: {
    title: "More effort ratings would help",
    message: "Fewer than four recent planned runs have effort ratings. That’s too little to see a pattern. Your schedule stays the same. You can add how each run felt in Track.",
  },
  no_change_single_hard_effort: {
    title: "One run felt harder than expected",
    message: "Only one of your last four ratings was hard. One hard run alone doesn’t call for a change. Your next workouts stay as scheduled.",
  },
  no_change_wait_for_week_completion: {
    title: "This week is still in progress",
    message: "You skipped two runs and still have a workout pending. The rest of the week stays as scheduled, with no make-up runs added. Record how the remaining workouts went before checking again.",
  },
  no_change_do_not_stack: {
    title: "No make-up run needed",
    message: "The check found no suitable way to reschedule the skipped training. Leave it off the calendar instead of doubling up. Your next workout stays the same.",
  },
  no_change_on_track: {
    title: "Your training is on track",
    message: "Your recent runs and effort ratings didn’t point to a change. Your workouts stay as scheduled. There’s nothing else to do.",
  },
} satisfies Record<NoChangeDecision, Explanation>;

export function resolveNoChangeExplanation(
  result: Extract<ClosedBetaAdaptationRecommendationResult, { status: "no_change" }>,
  command: ClosedBetaAdaptationRecommendationCommand,
  manifest: ClosedBetaProvisionalMethodologyManifest | null,
): Explanation {
  if (import.meta.env.PROD && manifestText === null) return unchanged;
  if (
    !manifest ||
    manifest.reviewState !== "provisional_unreviewed" ||
    manifest.publicationState !== "closed_beta_only" ||
    manifest.firebaseEnvironment !== "beta" ||
    manifest.manifestVersion !== command.manifestVersion ||
    command.commandId !== result.commandId ||
    // The build verifies every artifact digest for this versioned set.
    manifest.manifestVersion !== "closed-beta-provisional-methodology@0.2.0"
  ) return unchanged;

  const versions = Object.fromEntries(manifest.artifacts.map(({ kind, version }) => [kind, version]));
  if (
    !DRAFT_ARTIFACT_VERSION_PATTERN.test(versions.plan) ||
    !DRAFT_ARTIFACT_VERSION_PATTERN.test(versions.adaptation) ||
    versions.adaptation !== command.adaptationArtifactVersion ||
    versions.guidance !== draftContentVersion
  ) return unchanged;

  for (const [decision, explanation] of Object.entries(noChangeExplanations)) {
    const reason = decision.slice("no_change_".length);
    if (
      result.reasonCode === "ADAPT-NO-CHANGE-" + reason.toUpperCase().replace(/_/g, "-") &&
      result.explanationKey === "adaptation.no_change." + reason
    ) return explanation;
  }
  return unchanged;
}

export interface RecommendationDecisionContentKey {
  readonly action: RecommendationAction;
  readonly reasonCode: string;
  readonly explanationKey: string;
  readonly basePlanArtifactVersion: string;
  readonly adaptationArtifactVersion: string;
}

export interface VersionedRecommendationDecisionContent {
  readonly contentVersion: GuidanceArtifactVersion;
  readonly reviewState: GuidanceReviewState;
  readonly requiredReviewerRoles: readonly GuidanceReviewerRole[];
  readonly reviewEvidence?: GuidanceReviewEvidenceV1;
  readonly key: RecommendationDecisionContentKey;
  readonly model: Omit<RecommendationDecisionReviewModel, "contentState" | "changes">;
}

export const productionRecommendationDecisionContent:
  readonly VersionedRecommendationDecisionContent[] = [];

export function createDraftRecommendationDecisionContent({
  basePlanArtifactVersion,
  adaptationArtifactVersion,
}: Pick<
  RecommendationDecisionContentKey,
  "basePlanArtifactVersion" | "adaptationArtifactVersion"
>): readonly VersionedRecommendationDecisionContent[] {
  if (
    !DRAFT_ARTIFACT_VERSION_PATTERN.test(basePlanArtifactVersion) ||
    !DRAFT_ARTIFACT_VERSION_PATTERN.test(adaptationArtifactVersion)
  ) {
    return [];
  }

  return [
    {
      contentVersion: draftContentVersion,
      reviewState: "draft",
      requiredReviewerRoles: ["endurance_methodology"],
      key: {
        action: "repeat_period",
        reasonCode: "ADAPT-REPEAT-MISSED-WEEK",
        explanationKey: "adaptation.repeat.missed_week",
        basePlanArtifactVersion,
        adaptationArtifactVersion,
      },
      model: {
        title: "Repeat this training week before progressing",
        observation:
          "Two of the four planned runs in the completed week were skipped.",
        meaning:
          "The week was not completed as planned, and the draft rules found enough time before race day to repeat it without moving later weeks.",
        recommendation:
          "Use this week's four workout targets on next week's existing dates.",
        impact:
          "Only next week's targets would repeat. Later weeks and the race date would stay unchanged, and no target would increase.",
      },
    },
    {
      contentVersion: draftContentVersion,
      reviewState: "draft",
      requiredReviewerRoles: ["endurance_methodology"],
      key: {
        action: "hold_progression",
        reasonCode: "ADAPT-HOLD-REPEATED-HARD-EFFORT",
        explanationKey: "adaptation.hold.repeated_hard_effort",
        basePlanArtifactVersion,
        adaptationArtifactVersion,
      },
      model: {
        title: "Give next week another steady pass",
        observation:
          "At least two of the four most recent planned runs felt harder than expected.",
        meaning:
          "The pattern appeared across more than one run, and the next week would otherwise progress.",
        recommendation:
          "Keep next week's dates and purposes, but cap each target at the matching target from your latest fully completed week.",
        impact:
          "Only next week's targets would be held. Later weeks and the race date would stay unchanged, and no target would increase.",
      },
    },
    {
      contentVersion: draftContentVersion,
      reviewState: "draft",
      requiredReviewerRoles: ["endurance_methodology"],
      key: {
        action: "reschedule",
        reasonCode: "ADAPT-RESCHEDULE-SINGLE-MISS",
        explanationKey: "adaptation.reschedule.single_miss",
        basePlanArtifactVersion,
        adaptationArtifactVersion,
      },
      model: {
        title: "Move the missed run within this week",
        observation:
          "One easy or recovery run was skipped, and the draft rules found a confirmed open date within two days.",
        meaning:
          "The run can move without changing its purpose or target or creating an unsupported schedule.",
        recommendation:
          "Move only the missed workout to the confirmed open date.",
        impact:
          "Every other workout and the race date would stay unchanged. The moved workout would keep the same purpose and target.",
      },
    },
  ];
}

function hasExactApprovedReview(
  content: VersionedRecommendationDecisionContent,
): boolean {
  const evidence = content.reviewEvidence;

  return (
    content.reviewState === "approved" &&
    STABLE_ARTIFACT_VERSION_PATTERN.test(content.contentVersion) &&
    content.requiredReviewerRoles.length > 0 &&
    evidence !== undefined &&
    evidence.reviewedVersion === content.contentVersion &&
    isUtcDateTime(evidence.decidedAt) &&
    isIdentifierValue(evidence.recordId) &&
    content.requiredReviewerRoles.every((role) =>
      evidence.reviewerRoles.includes(role),
    )
  );
}

function isInternalDraftContent(
  content: VersionedRecommendationDecisionContent,
): boolean {
  return (
    content.reviewState === "draft" &&
    DRAFT_ARTIFACT_VERSION_PATTERN.test(content.contentVersion) &&
    content.requiredReviewerRoles.length > 0 &&
    content.reviewEvidence === undefined
  );
}

function hasCompleteModel(
  model: VersionedRecommendationDecisionContent["model"],
): boolean {
  return Object.values(model).every(
    (value) => value.trim().length > 0 && value.trim() === value,
  );
}

function contentKeysMatch(
  content: VersionedRecommendationDecisionContent,
  key: RecommendationDecisionContentKey,
): boolean {
  const contentKey = content.key;

  return (
    contentKey.action === key.action &&
    contentKey.reasonCode === key.reasonCode &&
    contentKey.explanationKey === key.explanationKey &&
    contentKey.basePlanArtifactVersion === key.basePlanArtifactVersion &&
    contentKey.adaptationArtifactVersion === key.adaptationArtifactVersion
  );
}

function contentKeyFromEvidence(
  evidence: RecommendationEvidenceV2,
): RecommendationDecisionContentKey | null {
  const { evaluationInput, evaluationResult } = evidence;

  if (
    evaluationInput.basePlanArtifactVersion !==
      evaluationResult.provenance.basePlanArtifactVersion ||
    evaluationInput.adaptationArtifactVersion !==
      evaluationResult.provenance.adaptationArtifactVersion
  ) {
    return null;
  }

  return {
    action: evaluationResult.action,
    reasonCode: evaluationResult.reasonCode,
    explanationKey: evaluationResult.explanationKey,
    basePlanArtifactVersion: evaluationInput.basePlanArtifactVersion,
    adaptationArtifactVersion: evaluationInput.adaptationArtifactVersion,
  };
}

export function resolveRecommendationDecisionReviewModel(
  evidence: RecommendationEvidenceV2,
  contentRegistry: readonly VersionedRecommendationDecisionContent[] =
    productionRecommendationDecisionContent,
): RecommendationDecisionReviewModel | null {
  const evidenceKey = contentKeyFromEvidence(evidence);
  if (evidenceKey === null) return null;

  const matches = contentRegistry.filter(
    (content) =>
      hasExactApprovedReview(content) &&
      hasCompleteModel(content.model) &&
      contentKeysMatch(content, evidenceKey),
  );

  if (matches.length !== 1) return null;

  return {
    ...matches[0]!.model,
    contentState: "reviewed",
  };
}

export function resolveInternalRecommendationDecisionReviewModel(
  key: RecommendationDecisionContentKey,
  contentRegistry: readonly VersionedRecommendationDecisionContent[],
): RecommendationDecisionReviewModel | null {
  const matches = contentRegistry.filter(
    (content) =>
      isInternalDraftContent(content) &&
      hasCompleteModel(content.model) &&
      contentKeysMatch(content, key),
  );

  if (matches.length !== 1) return null;

  return {
    ...matches[0]!.model,
    contentState: "internal_preview",
  };
}

export function resolveClosedBetaRecommendationDecisionReviewModel(
  evidence: RecommendationEvidenceV2,
  manifest: ClosedBetaProvisionalMethodologyManifest,
): RecommendationDecisionReviewModel | null {
  const evidenceKey = contentKeyFromEvidence(evidence);
  if (evidenceKey === null) return null;

  const artifacts = Object.fromEntries(
    manifest.artifacts.map(({ kind, version }) => [kind, version]),
  );
  if (
    manifest.reviewState !== "provisional_unreviewed" ||
    manifest.publicationState !== "closed_beta_only" ||
    artifacts.plan !== evidenceKey.basePlanArtifactVersion ||
    artifacts.adaptation !== evidenceKey.adaptationArtifactVersion
  ) {
    return null;
  }

  const registry = createDraftRecommendationDecisionContent({
    basePlanArtifactVersion: evidenceKey.basePlanArtifactVersion,
    adaptationArtifactVersion: evidenceKey.adaptationArtifactVersion,
  });
  const matches = registry.filter(
    (content) =>
      isInternalDraftContent(content) &&
      hasCompleteModel(content.model) &&
      content.contentVersion === artifacts.guidance &&
      contentKeysMatch(content, evidenceKey),
  );

  if (matches.length !== 1) return null;
  return { ...matches[0]!.model, contentState: "provisional" };
}
