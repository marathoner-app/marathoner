import { useContext, useEffect, useId, useMemo, useRef, useState } from "react";
import {
  createIanaTimeZone,
  dateOnlyInTimeZone,
  isIanaTimeZone,
  type IanaTimeZone,
} from "../domain/training/dates";
import { createFirebaseFirstBaseWeekClient } from "../services/firebaseFirstBaseWeekClient";
import { useReturnCalendarClient } from "../training/useReturnCalendarClient";
import type { UserProfile, CompletedRun } from "../domain/training/types";
import type { TrainingPlanId } from "../domain/training/identifiers";
import { developmentWeekPlanIds } from "../domain/training/developmentWeekIds";
import { createFirebaseLearnToRunClient } from "../services/firebaseLearnToRunClient";
import { createFirebaseReturnWeekClient } from "../services/firebaseReturnWeekClient";
import { createFirebaseTwoDayFoundationClient } from "../services/firebaseTwoDayFoundationClient";
import { displayCalendarDate } from "./threeDayCalendarLabels";
import { createThreeDayCalendarClient, marathonTargets, ThreeDayCalendarAccountContext, type ThreeDayCalendarRequest } from "../services/threeDayCalendarClient";
import { PublishWeekContext } from "../training/usePublishedWeek";
import { firebaseTrainingWeekTransport, firebaseWeekTransport } from "../services/firebaseWeekTransport";
import { useTwoDayCalendarClient } from "../training/useTwoDayCalendarClient";
import PlanGoal, { FutureGoalProvider } from "./FuturePlanGoal";
import FourDayTraining from "./FourDayTraining";
import FiveDayMarathonReview from "./FiveDayMarathonReview";
import ThreeDayCalendarTrainingEntry from "./ThreeDayCalendarTrainingEntry";
import FirstBaseWeekRehearsal, { type FirstBaseWeekEntry } from "./FirstBaseWeekRehearsal";
import LearnToRunRehearsal from "./LearnToRunRehearsal";
import ReturnWeekRehearsal from "./ReturnWeekRehearsal";
import TwoDayFoundationRehearsal from "./TwoDayFoundationRehearsal";

const raceTransport = firebaseWeekTransport<ThreeDayCalendarRequest>("threeDay");

const personalRaceTransport = firebaseTrainingWeekTransport<ThreeDayCalendarRequest>("threeDay");

type Pathway = "first-runs" | "two-days" | "return" | "base" | "marathon" | "five-marathon" | "four-days";
export interface RunnerPathwayEntryProps {
  readonly personalMarathon?: boolean;
  readonly returnRuns?: readonly CompletedRun[];
  readonly directPath?: Pathway;
  readonly entryPoint: "setup" | "first-week" | "training-check";
  readonly ownerId: string;
  readonly timeZone?: IanaTimeZone;
  readonly profile?: UserProfile | null;
  readonly activePlanId?: TrainingPlanId | null;
  readonly baseWeekActive?: boolean;
}

export default function RunnerPathwayEntry(props: RunnerPathwayEntryProps) {
  const { ownerId, profile, personalMarathon, directPath, activePlanId } = props;
  const review = <RunnerReview {...props} />;
  if (!profile || (!personalMarathon && directPath !== "four-days")) return review;
  return <FutureGoalProvider key={ownerId} ownerId={ownerId} profile={profile} planId={activePlanId}>
    {review}
    {(directPath === "marathon" || directPath === "five-marathon") &&
      <div className="first-base-week"><PlanGoal /></div>}
  </FutureGoalProvider>;
}

function RunnerReview({ personalMarathon, returnRuns, directPath, entryPoint, ownerId, timeZone, profile, activePlanId, baseWeekActive }: RunnerPathwayEntryProps) {
  const id = useId();
  const baseButton = useRef<HTMLButtonElement>(null);
  const starterButton = useRef<HTMLButtonElement>(null);
  const twoDayButton = useRef<HTMLButtonElement>(null);
  const returnButton = useRef<HTMLButtonElement>(null);
  const [deviceZone] = useState(() => {
    const detected = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return isIanaTimeZone(detected) ? detected : createIanaTimeZone("UTC");
  });
  const zone = timeZone ?? deviceZone;
  const [active, setActive] = useState<Pathway | null>(directPath ?? null);
  const [baseEntry, setBaseEntry] = useState<FirstBaseWeekEntry>();
  const handedOff = baseWeekActive && activePlanId === developmentWeekPlanIds.learnToRun;
  const reportedBase = Boolean(directPath && active === "base" && !activePlanId && !baseEntry);
  const personalBase = Boolean(reportedBase || baseEntry || handedOff);
  const [today, setToday] = useState(() => dateOnlyInTimeZone(new Date(), zone));
  const otherPlanActive = activePlanId != null && activePlanId !== developmentWeekPlanIds.learnToRun;
  const baseClient = useMemo(
    () => createFirebaseFirstBaseWeekClient(ownerId, zone, personalBase),
    [ownerId, zone, personalBase],
  );
  const starterClient = useMemo(
    () => createFirebaseLearnToRunClient(ownerId, zone),
    [ownerId, zone],
  );
  const personalTwoDay = activePlanId == null || activePlanId === developmentWeekPlanIds.twoDay;
  const twoDayStorage = useMemo(() => createFirebaseTwoDayFoundationClient(ownerId, zone, personalTwoDay), [ownerId, zone, personalTwoDay]);
  const twoDayClient = useTwoDayCalendarClient(twoDayStorage, personalTwoDay);
  const personalReturn = returnRuns !== undefined && directPath === "return" &&
    (!activePlanId || activePlanId === developmentWeekPlanIds.returning);
  const returnStorage = useMemo(
    () => createFirebaseReturnWeekClient(ownerId, zone, personalReturn),
    [ownerId, zone, personalReturn],
  );
  const returnClient = useReturnCalendarClient(returnStorage, personalReturn);

  const publish = useContext(PublishWeekContext);
  const raceClient = useMemo(() => {
    if (personalMarathon && (active === "marathon" || active === "base" && personalBase || active === "return" && personalReturn)) {
      const client = createThreeDayCalendarClient(ownerId, active === "return" ? "trainingReturnWeek" : "trainingFirstBaseWeek",
        zone, active === "return" ? returnClient : baseClient, personalRaceTransport);
      return {
        ...client, personal: true, futureGoal: <PlanGoal />,
        accept: (...args: Parameters<typeof client.accept>) => publish(() => client.accept(...args), marathonTargets),
        saveCheck: (...args: Parameters<typeof client.saveCheck>) => args[1].kind === "report"
          ? client.saveCheck(...args) : publish(() => client.saveCheck(...args), saved => ({
            ...marathonTargets(saved),
            confirmation: "targetDate" in args[1]
              ? displayCalendarDate(args[1].targetDate) + " is now " + args[1].minutes + " min."
              : "Schedule updated.",
          })),
      };
    }
    if (active === "return" && !personalReturn) return createThreeDayCalendarClient(ownerId, "returnWeek", deviceZone, returnClient, raceTransport);
    if (active === "base" || active === "marathon") return createThreeDayCalendarClient(ownerId, personalBase ? "trainingFirstBaseWeek" : "firstBaseWeek", deviceZone, baseClient, raceTransport);
    return null;
  }, [active, ownerId, deviceZone, personalReturn, returnClient, baseClient, personalBase, personalMarathon, publish, zone]);

  useEffect(() => {
    if (!active) return;
    const refreshDate = () => setToday(dateOnlyInTimeZone(new Date(), zone));
    const timer = window.setInterval(refreshDate, 60_000);
    window.addEventListener("focus", refreshDate);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", refreshDate);
    };
  }, [active, zone]);

  function open(pathway: Pathway | null) {
    setBaseEntry(undefined);
    setToday(dateOnlyInTimeZone(new Date(), zone));
    setActive(pathway);
  }

  function openBaseWeek(entry?: FirstBaseWeekEntry) {
    open("base");
    setBaseEntry(entry);
    baseButton.current?.focus();
  }

  if (active === "four-days") return <FourDayTraining ownerId={ownerId} />;
  if (active === "five-marathon") return personalMarathon
    ? <FiveDayMarathonReview ownerId={ownerId} today={today} /> : null;

  return (
    <ThreeDayCalendarAccountContext.Provider value={raceClient}>
      <section hidden={Boolean(directPath && active !== "first-runs")} className="first-base-week-entry">
        <button hidden={Boolean(directPath)}
          ref={starterButton}
          type="button"
          aria-expanded={active === "first-runs"}
          aria-controls={id + "-first-runs"}
          onClick={() => open(active === "first-runs" ? null : "first-runs")}
        >
          {otherPlanActive || handedOff ? "View run/walk training" :
            entryPoint === "training-check" || activePlanId === developmentWeekPlanIds.learnToRun
              ? "Training Check for first runs" : "Start with run/walk"}
        </button>
        <div id={id + "-first-runs"} hidden={active !== "first-runs"}>
          {active === "first-runs" && (
            <LearnToRunRehearsal
              today={today}
              client={starterClient}
              profile={profile}
              activePlanId={activePlanId}
              baseWeekActive={handedOff}
              onOpenTwoDayWeek={() => {
                open("two-days");
                twoDayButton.current?.focus();
              }}
              onOpenBaseWeek={openBaseWeek}
            />
          )}
        </div>
      </section>
      <section hidden={Boolean(directPath && active !== "two-days")} className="first-base-week-entry">
        <button hidden={Boolean(directPath)}
          ref={twoDayButton}
          type="button"
          aria-expanded={active === "two-days"}
          aria-controls={id + "-two-days"}
          onClick={() => open(active === "two-days" ? null : "two-days")}
        >
          {!personalTwoDay ? "Explore a two-day practice week" : entryPoint === "training-check" ? "Training Check for my two-day week" : "Keep my two usual runs"}
        </button>
        <div id={id + "-two-days"} hidden={active !== "two-days"}>
          {active === "two-days" && (
            <TwoDayFoundationRehearsal key={ownerId} today={today} client={twoDayClient} />
          )}
        </div>
      </section>
      <section hidden={Boolean(directPath && active !== "return")} className="first-base-week-entry">
        <button hidden={Boolean(directPath)}
          ref={returnButton}
          type="button"
          aria-expanded={active === "return"}
          aria-controls={id + "-return"}
          onClick={() => open(active === "return" ? null : "return")}
        >
          {entryPoint === "training-check" ? "Training Check for my return week" : "Return after a travel break"}
        </button>
        <div id={id + "-return"} hidden={active !== "return"}>
          {active === "return" && (
            <ReturnWeekRehearsal today={today} client={returnClient} runs={personalReturn ? returnRuns : undefined}
              onReviewRoutine={personalReturn ? undefined : () => openBaseWeek()} />
          )}
        </div>
      </section>
      <section hidden={Boolean(directPath && active !== "base")} className="first-base-week-entry">
        <button hidden={Boolean(directPath)}
          ref={baseButton}
          type="button"
          aria-expanded={active === "base"}
          aria-controls={id + "-base"}
          onClick={() => open(active === "base" ? null : "base")}
        >
          {entryPoint === "training-check" ? "Training Check for base building" : "Explore a first base week"}
        </button>
        <div id={id + "-base"} hidden={active !== "base"}>
          {active === "base" && (
            <FirstBaseWeekRehearsal
              entryPoint={entryPoint === "first-week" ? "setup" : entryPoint}
              today={today}
              client={baseClient}
              starterEntry={baseEntry}
              reportedRoutine={reportedBase ? profile ?? undefined : undefined}
              onOpenStarter={() => { open("first-runs"); starterButton.current?.focus(); }}
              onOpenReturnWeek={directPath ? undefined : () => {
                open("return");
                returnButton.current?.focus();
              }}
            />
          )}
        </div>
      </section>
      <section hidden={Boolean(directPath && active !== "marathon")} className="first-base-week-entry">
        <button hidden={Boolean(directPath)} type="button" aria-expanded={active === "marathon"} aria-controls={id + "-marathon"}
          onClick={() => open(active === "marathon" ? null : "marathon")}>Training Check for my marathon calendar</button>
        <div id={id + "-marathon"} hidden={active !== "marathon"}>
          {active === "marathon" && raceClient && <ThreeDayCalendarTrainingEntry key={ownerId} today={today} client={raceClient} />}
        </div>
      </section>
    </ThreeDayCalendarAccountContext.Provider>
  );
}
