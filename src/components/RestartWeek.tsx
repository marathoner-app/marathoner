import { useEffect, useMemo, useState } from "react";
import type { CompletedRun, UserProfile } from "../domain/training";
import type { RoutineReview } from "../domain/training/usualWeek";
import type { SevenDayReview } from "../domain/training/sevenDayMaintenance";
import { spacedDays } from "../domain/training/learnToRun";
import { fitsFiveDayTrainingStart } from "../domain/training/fiveDayAccountWeek";
import { runnerProfileDraftToInput } from "../onboarding/runnerProfileDraft";
import type { FourDayReview } from "../services/fourDayTrainingClient";
import { createFirstBaseWeekClient } from "../services/firstBaseWeekClient";
import { createTwoDayFoundationClient } from "../services/twoDayFoundationClient";
import { createReturnWeekClient } from "../services/returnWeekClient";
import { createLearnToRunClient } from "../services/learnToRunClient";
import { previewTransport, requestRestart, type Replacement, type Restart } from "../services/planRestart";
import { PublishWeekContext } from "../training/usePublishedWeek";
import { TrainingCheckContext } from "./trainingCheckContext";
import { runnerReviewPath } from "./runnerTrainingCheckRoute";
import LearnToRunRehearsal from "./LearnToRunRehearsal";
import FirstBaseWeekRehearsal from "./FirstBaseWeekRehearsal";
import TwoDayFoundationRehearsal from "./TwoDayFoundationRehearsal";
import ReturnWeekRehearsal from "./ReturnWeekRehearsal";
import { FiveDayStart } from "./InternalFiveDayAccountWeek";
import { BaseWeek } from "./FourDayTraining";
import { Editor as UsualWeek } from "./UsualWeek";
import { Review as SevenDayWeek } from "./SevenDayTraining";

type Props = {
  restart: Restart;
  stored: UserProfile;
  runs: readonly CompletedRun[];
  stage(choice: Replacement): void;
};

type Review = { routine: RoutineReview } | { four: FourDayReview } | { seven: SevenDayReview };
const noFit = <p role="status">We couldn’t fit a starting week to these answers. Check your running frequency, available days and long run day. Your current plan stays active.</p>;

function StartingWeek({ restart, stored, runs, stage }: Props) {
  const { id, timeZone, createdAt, updatedAt } = stored;
  const { today, draft } = restart;
  const profile: UserProfile = { id, createdAt, updatedAt, ...runnerProfileDraftToInput(draft, timeZone) };
  const clients = useMemo(() => ({
    first: createLearnToRunClient(id, previewTransport(id, stage, "firstRuns"), timeZone),
    base: createFirstBaseWeekClient(id, previewTransport(id, stage, "base"), timeZone, true),
    two: createTwoDayFoundationClient(id, previewTransport(id, stage, "twoDay"), timeZone),
    returning: createReturnWeekClient(id, previewTransport(id, stage, "return"), timeZone),
  }), [id, stage, timeZone]);
  const [custom, setCustom] = useState(false);
  const path = runnerReviewPath(profile, null, false, false, false, true, true);
  const routine = custom || path === "usual";
  const operation = routine ? "base" : path === "four-days" ? "fourDay" : path === "seven-days" ? "sevenDay" : null;
  const [review, setReview] = useState<Review | null>();
  useEffect(() => {
    if (!operation) return;
    let current = true;
    requestRestart(id, restart, operation, { action: "load", ...(routine && { routine: true }) })
      .then(result => {
        if (!current) return;
        if (routine) setReview({ routine: result as RoutineReview });
        else if (operation === "fourDay") setReview({ four: result as FourDayReview });
        else setReview({ seven: result as SevenDayReview });
      }, () => { if (current) setReview(null); });
    return () => { current = false; };
  }, [id, operation, restart, routine]);

  function choose(op: "base" | "fourDay" | "fiveDay" | "sevenDay", mutation: object) {
    void previewTransport(id, stage, op).call({ action: "save", requestId: crypto.randomUUID(),
      expectedRevision: 0, mutation, ...(routine && { routine: true }) }).catch(() => { /* preview dismissed */ });
  }

  if (path === "first-runs" && !spacedDays(draft.availableTrainingDays).length) {
    return <p role="status">This run/walk week needs three days with a rest day between outings. Change your days or keep your current plan.</p>;
  }
  if (path === "first-runs") return <LearnToRunRehearsal today={today} client={clients.first} profile={profile} activePlanId={null} />;
  if (path === "base") return <FirstBaseWeekRehearsal entryPoint="setup" today={today} client={clients.base} reportedRoutine={profile} />;
  if (path === "two-days") return <TwoDayFoundationRehearsal today={today} client={clients.two} />;
  if (path === "return") return <ReturnWeekRehearsal today={today} client={clients.returning} runs={runs} />;
  if (!path) return noFit;

  const five = fitsFiveDayTrainingStart(profile, 24) && <FiveDayStart profile={profile} busy={false}
    allowOptional allowMarathon={fitsFiveDayTrainingStart(profile, 30)} save={choice => choose("fiveDay", choice)} />;
  return <section className="first-base-week">
    {path !== "usual" && <button type="button" onClick={() => { setReview(undefined); setCustom(!custom); }}>
      {custom ? "Back to suggested week" : "Use my usual distances"}
    </button>}
    {operation === null ? five : review === null ? noFit : !review ? <p role="status">Checking your schedule…</p>
      : "routine" in review ? <UsualWeek review={review.routine} busy={false} save={runs => choose("base", {
        start: review.routine.start, runs, confirmed: true, comfortable: false, digest: review.routine.digest,
      })} />
      : "four" in review ? <BaseWeek facts={review.four.facts} save={decision => choose("fourDay", { decision, digest: review.four.facts.digest })} />
      : <SevenDayWeek restarting ownerId={id} review={review.seven} fiveDays={five} busy={false} accept={choice => choose("sevenDay", choice)} />}
  </section>;
}

export default function RestartWeek(props: Props) {
  const evidence = useMemo(() => ({ days: props.restart.draft.availableTrainingDays, linkedMinutes: new Map() }), [props.restart]);
  return <TrainingCheckContext.Provider value={evidence}>
    <PublishWeekContext.Provider value={save => save()}>
      <StartingWeek {...props} />
    </PublishWeekContext.Provider>
  </TrainingCheckContext.Provider>;
}
