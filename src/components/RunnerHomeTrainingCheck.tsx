import { foundingBeta, pairedTestFlight } from "../training/runnerBuild";
import { WeekReview } from "./WorkoutReview";
import { useCalendarClock } from "../training/useCalendarClock";
import { lazy, useMemo, useState, type ComponentType, type ReactNode } from "react";
import { dateOnlyInTimeZone, type DateOnly } from "../domain/training/dates";
import { isTwoDayTestFlightAccount } from "../domain/training/testFlightRunnerAccounts";
import { getFirebaseApp } from "../services/firebaseClient";
import { useTrainingData } from "../training/useTrainingData";
import type { RunnerPathwayEntryProps } from "./RunnerPathwayEntry";
import PathwayTrainingCheck from "./PathwayTrainingCheck";
import ClosedBetaAdaptationSurface from "./ClosedBetaAdaptationSurface";
import type { ClosedBetaProvisionalMethodologyManifest } from "../domain/methodology/closedBetaProvisionalMethodology";
import { developmentWeekPlanIds } from "../domain/training/developmentWeekIds";
import { addDays } from "../domain/training/rehearsalWeekCalendar";
import { runnerReviewPath, weeklyReviewEvidence } from "./runnerTrainingCheckRoute";

const UsualWeek = foundingBeta ? lazy(() => import("./UsualWeek")) : null;

function FiveDayChoice({ ownerId, children }: { ownerId: string; children: ReactNode }) {
  const [usual, setUsual] = useState(false);
  return <>
    <button type="button" onClick={() => setUsual(!usual)}>
      {usual ? "Compare five days" : "Use my usual distances"}
    </button>
    {usual && UsualWeek ? <UsualWeek ownerId={ownerId} /> : children}
  </>;
}

const InternalSavedTrainingCheck = foundingBeta || import.meta.env.MODE === "internal-plan-rehearsal"
  ? lazy(() => import("./InternalSavedTrainingCheck")) : null;

const SevenDayTraining = foundingBeta || import.meta.env.MODE === "internal-plan-rehearsal"
  ? lazy(() => import("./SevenDayTraining")) : null;

const MarathonResultCheck = lazy(() => import("./MarathonResultCheck"));

const cues = {
  usual: "Check how the week felt before repeating your usual runs.",
  "seven-days": "See your recorded miles and decide whether to repeat your seven days.",
  "two-days": "See how your two outings went and decide whether to repeat the week.",
  "first-runs": "Tell us how the run/walk intervals felt before choosing your next week.",
  base: "Review the outing you’ve been building and decide how long to go next week.",
  return: "Review how your outings felt before choosing what comes next.",
  "four-days": "Compare a four-day calendar or keep building your weekly long run.",
  "five-marathon": "Review your five outings and decide how next week should feel.",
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
  const now = useCalendarClock(profile?.timeZone);
  const { lastDate, linkedMinutes, assessments } = useMemo(() => weeklyReviewEvidence(ownerId, plan?.id ?? null, training.workouts, training.runs),
    [ownerId, plan?.id, training.workouts, training.runs]);
  if (!profile) return fallback;
  const base = training.workouts.some(w => w.planId === plan?.id && w.phase === "base_building" && w.scheduledDate === lastDate);
  const fullCalendar = !practiceOnly && (foundingBeta ||
    (SevenDayTraining && getFirebaseApp().options.projectId === "demo-marathoner"));
  const personalPath = runnerReviewPath(profile, plan?.id ?? null, base, pairedTestFlight, pairedTestFlight && isTwoDayTestFlightAccount(ownerId),
    Boolean(fullCalendar), foundingBeta);
  const fourDays = personalPath === "four-days";
  if (fourDays && !practiceOnly && !fullCalendar) return fallback;
  const scheduling = plan?.id === developmentWeekPlanIds.fourMarathon;
  const personalMarathon = Boolean(InternalSavedTrainingCheck && fullCalendar &&
    (personalPath === "five-marathon" || personalPath === "marathon" || personalPath === "base" || personalPath === "return"));
  const personalReturn = personalMarathon && personalPath === "return";
  const activeMarathon = personalMarathon && (personalPath === "marathon" || personalPath === "five-marathon");
  const ready = training.status === "current" && !training.pendingSources.some(key => ["workouts", "runs", "plans"].includes(key)) && !updating;
  const today = dateOnlyInTimeZone(now, profile.timeZone);
  const raceDays = scheduling ? 4 : personalPath === "five-marathon" ? 5 : null;
  if (raceDays && fullCalendar && plan?.targetRaceDate && today >= plan.targetRaceDate) {
    return <PathwayTrainingCheck title="How did race day go?"
      copy="Record your result to close this training block." action="Record race result"
      available={!plan.raceOutcome && ready} reviewKey={plan.id + "/" + plan.targetRaceDate}
      evidence={{ days: profile.availableTrainingDays ?? [], linkedMinutes }}>
      <MarathonResultCheck ownerId={ownerId} raceDate={plan.targetRaceDate} days={raceDays}
        disabled={!ready || !training.canWrite} saved={plan.raceOutcome} />
    </PathwayTrainingCheck>;
  }
  function renderReview(review?: { path: "return" | "base" | "marathon" | "five-marathon"; due: DateOnly | undefined }, refresh?: () => void) {
    const practice = activeMarathon ? undefined : review;
    if (practiceOnly && !practice) return null;
    const path = practice?.path ?? personalPath;
    if (!path || !profile) return fallback;
    const reviewing = Boolean(plan || practice);
    // The last adjustable week starts on the Tuesday before the final training Sunday.
    const adjusting = scheduling && !practiceOnly;
    const advanceSchedule = activeMarathon && Boolean(review?.due && today < review.due) && (path === "five-marathon" || path === "marathon");
    const due = advanceSchedule || (adjusting ? Boolean(lastDate && today < addDays(lastDate, -12))
      : review ? Boolean(review.due && today >= review.due) : !plan || Boolean(lastDate && today >= lastDate));
    const reviewEnd = review?.due ?? lastDate;
    const reviewWeek = !practice && plan && !adjusting ? (end: DateOnly) =>
      <WeekReview unit={profile.preferredDistanceUnit ?? "mile"} update={training.updateRun} disabled={!ready || !training.canWrite}
        end={end} runs={training.runs} workouts={training.workouts.filter(w => w.userId === ownerId && w.planId === plan.id)} />
      : undefined;
    const check = <PathwayTrainingCheck
          startAfterSetup={!reviewing && ready ? startAfterSetup : undefined}
          backLabel={practiceOnly ? "Back to Plan" : "Back to Home"} onDismiss={refresh} refreshOnDismiss={adjusting || activeMarathon}
          title={advanceSchedule ? "Does your schedule still fit?" : adjusting ? "How does next week look?" : reviewing ? "How did your week go?" : "Your first training week"}
          copy={advanceSchedule ? "Review an upcoming date before your weekly check-in." : adjusting ? "Review recent effort or adjust a run around your schedule." : practice ? "Practice calendar · " + cues[path] : plan ? cues[path] : "Review a week built around your starting point and the days you can run."}
          action={reviewing ? "Review my week" : "Review my starting week"} available={due && !plan?.raceOutcome && !updating && (path !== "five-days" || fiveDayReviewAvailable)} reviewKey={path + "/" + (review?.due ?? lastDate ?? "start") + (fourDays ? "/" + (training.activePlanState?.activePlanRevision ?? 0) : "")}
          evidence={{ days: profile.availableTrainingDays ?? [], linkedMinutes: practice ? new Map() : linkedMinutes,
            assessments: practice ? undefined : assessments, reviewWeek }}>
          {!advanceSchedule && path !== "marathon" && reviewEnd && reviewWeek?.(reviewEnd)}
          {!ready && !updating && <div role="status">Waiting for your current training week…
            <button type="button" onClick={() => void training.reload()}>Retry loading training</button></div>}
          <fieldset className="pathway-check-content" disabled={!ready}>
          {path === "usual" ? UsualWeek && <UsualWeek key={ownerId} ownerId={ownerId} />
            : path === "seven-days" ? SevenDayTraining && <SevenDayTraining key={ownerId} ownerId={ownerId} fiveDays={fiveDayWeek} />
            : path === "five-days" && !plan && UsualWeek ? <FiveDayChoice key={ownerId} ownerId={ownerId}>{fiveDayWeek}</FiveDayChoice>
            : path === "five-days" ? fiveDayWeek : <Entry ownerId={ownerId} directPath={path}
            entryPoint={reviewing ? "training-check" : "first-week"} activePlanId={practice ? null : plan?.id ?? null}
            personalMarathon={personalMarathon && !practice}
            returnRuns={personalReturn && !practice ? training.runs.filter(run => run.userId === ownerId) : undefined}
            profile={profile} baseWeekActive={!practice && base} timeZone={profile.timeZone} />}
          </fieldset>
        </PathwayTrainingCheck>;
    if (practiceOnly) return check;
    return <ClosedBetaAdaptationSurface manifest={manifest} activePlanState={training.activePlanState}
      workouts={training.workouts} runs={training.runs} pathway={check} />;
  }
  if (InternalSavedTrainingCheck) {
    const checkPractice = !foundingBeta && !plan && !fourDays && profile.experienceLevel !== "not_running" &&
      personalPath !== "seven-days" && personalPath !== "five-days" && personalPath !== "two-days" && !personalReturn;
    // Saving feedback keeps the report open. A published change returns to Home and refreshes the next due week.
    return <InternalSavedTrainingCheck
      key={activeMarathon ? training.activePlanState?.activePlanRevision : "base"}
      fiveDayRace={activeMarathon && personalPath === "five-marathon"} personalMarathon={activeMarathon} today={today} enabled={activeMarathon || practiceOnly || checkPractice}
      ownerId={ownerId} zone={profile.timeZone}>{renderReview}</InternalSavedTrainingCheck>;
  }
  return renderReview();
}
