import { useContext } from "react";
import { TrainingDataContext } from "../training/TrainingDataContext";
import { previewRecommendationChanges } from "./previewRecommendationChanges";
import { getClosedBetaProvisionalMethodologyManifest } from "../domain/methodology/closedBetaProvisionalMethodologyRegistry";
import {
  resolveClosedBetaRecommendationDecisionReviewModel,
  resolveRecommendationDecisionReviewModel,
} from "../recommendations/recommendationDecisionReviewContent";
import { firebaseRecommendationDecisionClient } from "../services/firebaseRecommendationDecisionClient";
import RecommendationDecisionInbox from "./RecommendationDecisionInbox";

export default function RecommendationDecisionSurfaceLive() {
  const training = useContext(TrainingDataContext);
  const manifest = getClosedBetaProvisionalMethodologyManifest();
  return (
    <RecommendationDecisionInbox
      decisionClient={firebaseRecommendationDecisionClient}
      resolveReviewModel={(evidence) => {
        if (manifest === null) return resolveRecommendationDecisionReviewModel(evidence);
        const model = resolveClosedBetaRecommendationDecisionReviewModel(evidence, manifest);
        if (!model || !training) return null;
        const changes = previewRecommendationChanges(evidence, training);
        return changes ? { ...model, changes } : null;
      }}
    />
  );
}
