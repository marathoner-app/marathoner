import { lazy, useEffect, useMemo, useState, type ComponentType, type ReactNode } from "react";
import { dateOnlyInTimeZone, type DateOnly } from "../domain/training/dates";
import { isTwoDayTestFlightAccount } from "../domain/training/testFlightRunnerAccounts";
import { getFirebaseApp } from "../services/firebaseClient";
import { useTrainingData } from "../training/useTrainingData";
import type { RunnerPathwayEntryProps } from "./RunnerPathwayEntry";
import PathwayTrainingCheck from "./PathwayTrainingCheck";
import ClosedBetaAdaptationSurface from "./ClosedBetaAdaptationSurface";
import type { ClosedBetaProvisionalMethodologyManifest } from "../domain/methodology/closedBetaProvisionalMethodology";
import { runnerReviewPath, weeklyReviewEvidence } from "./runnerTrainingCheckRoute";

const InternalSavedTrainingCheck = import.meta.env.MODE === "internal-plan-rehearsal"
  ? lazy(() => import("./InternalSavedTrainingCheck")) : null;

const cues = {
  "two-days": "See how your two outings went and decide whether to repeat the week.",
  "first-runs": "Tell us how the run/walk intervals felt before choosing your next week.",
  base: "Review the outing you’ve been building and decide how long to go next week.",
  return: "Review how your first outings back felt before choosing what comes next.",
  "five-days": "Check your recorded runs and compare next week’s distances.",
  marathon: "Review your longer outing and recovery before choosing the next one.",
};

export default function RunnerHomeTrainingCheck({ ownerId, Entry, fiveDayWeek, fiveDayReviewAvailable, manifest, fallback, updating, startAfterSetup, practiceOnly = false }: {
  ownerId: string; Entry: ComponentType<RunnerPathwayEntryProps>; fiveDayWeek: ReactNode;
  startAfterSetup?: () => void;
  practiceOnly?: boolean; fiveDayReviewAvailable: boolean;
  manifest: ClosedBetaProvisionalMethodologyManifest | null; fallback: ReactNode; updating: boolean;
}) {
  const training = useTrainingData();
  const plan = training.plans.find(p => p.status === "active");
  const profile = training.profile;
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const refresh = () => setNow(new Date());
    const timer = window.setInterval(refresh, 60_000);
    window.addEventListener("focus", refresh);
    return () => { window.clearInterval(timer); window.removeEventListener("focus", refresh); };
  }, []);
  const { lastDate, linkedMinutes } = useMemo(() => weeklyReviewEvidence(ownerId, plan?.id ?? null, training.workouts, training.runs),
    [ownerId, plan?.id, training.workouts, training.runs]);
  if (!profile) return fallback;
  const base = training.workouts.some(w => w.planId === plan?.id && w.phase === "base_building" && w.scheduledDate === lastDate);
  const personalPath = runnerReviewPath(profile, plan?.id ?? null, base, import.meta.env.MODE === "ios-beta", isTwoDayTestFlightAccount(ownerId));
  const personalReturn = InternalSavedTrainingCheck && personalPath === "return" &&
    !practiceOnly && getFirebaseApp().options.projectId === "demo-marathoner";
  const ready = training.status === "current" && !training.pendingSources.some(key => ["workouts", "runs", "plans"].includes(key)) && !updating;
  const today = dateOnlyInTimeZone(now, profile.timeZone);
  function renderReview(practice?: { path: "return" | "base" | "marathon"; due: DateOnly | undefined }, refresh?: () => void) {
    if (practiceOnly && !practice) return null;
    const path = practice?.path ?? personalPath;
    if (!path || !profile) return fallback;
    const reviewing = Boolean(plan || practice);
    const due = practice ? Boolean(practice.due && today >= practice.due) : !plan || Boolean(lastDate && today >= lastDate);
    const check = <PathwayTrainingCheck
          startAfterSetup={!reviewing && ready ? startAfterSetup : undefined}
          backLabel={practiceOnly ? "Back to Plan" : "Back to Home"} onDismiss={refresh} title={reviewing ? "How did your week go?" : "Your first training week"}
          copy={practice ? "Practice calendar · " + cues[path] : plan ? cues[path] : "Review a week built around your starting point and the days you can run."}
          action={reviewing ? "Review my week" : "Review my starting week"} available={due && !updating && (path !== "five-days" || fiveDayReviewAvailable)} reviewKey={path + "/" + (practice?.due ?? lastDate ?? "start")}
          evidence={{ days: profile.availableTrainingDays ?? [], linkedMinutes: practice ? new Map() : linkedMinutes }}>
          {/* The five-day forms already announce their own saving status. */}
          {!ready && !(updating && path === "five-days") && <div role="status">{updating ? "Saving your week…" : "Waiting for your current training week…"}
            {!updating && <button type="button" onClick={() => void training.reload()}>Retry loading training</button>}</div>}
          <fieldset className="pathway-check-content" disabled={!ready}>
          {path === "five-days" ? fiveDayWeek : <Entry ownerId={ownerId} directPath={path}
            entryPoint={reviewing ? "training-check" : "first-week"} activePlanId={practice ? null : plan?.id ?? null}
            returnRuns={personalReturn && !practice ? training.runs.filter(run => run.userId === ownerId) : undefined}
            profile={profile} baseWeekActive={!practice && base} timeZone={profile.timeZone} />}
          </fieldset>
        </PathwayTrainingCheck>;
    if (practiceOnly) return check;
    return <ClosedBetaAdaptationSurface manifest={manifest} activePlanState={training.activePlanState}
      workouts={training.workouts} runs={training.runs} pathway={check} />;
  }
  if (InternalSavedTrainingCheck) {
    return <InternalSavedTrainingCheck today={today} enabled={practiceOnly || !plan && profile.experienceLevel !== "not_running" && personalPath !== "five-days" && personalPath !== "two-days" && !personalReturn} ownerId={ownerId} zone={profile.timeZone}>{renderReview}</InternalSavedTrainingCheck>;
  }
  return renderReview();
}
