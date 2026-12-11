import { useContext, useEffect, useId, useMemo, useRef, useState } from "react";
import {
  createIanaTimeZone,
  dateOnlyInTimeZone,
  isIanaTimeZone,
  type IanaTimeZone,
} from "../domain/training/dates";
import { createFirebaseFirstBaseWeekClient } from "../services/firebaseFirstBaseWeekClient";
import type { UserProfile } from "../domain/training/types";
import type { TrainingPlanId } from "../domain/training/identifiers";
import { developmentWeekPlanIds } from "../domain/training/developmentWeekIds";
import { createFirebaseLearnToRunClient } from "../services/firebaseLearnToRunClient";
import { createFirebaseReturnWeekClient } from "../services/firebaseReturnWeekClient";
import { createFirebaseTwoDayFoundationClient } from "../services/firebaseTwoDayFoundationClient";
import { createThreeDayCalendarClient, ThreeDayCalendarAccountContext, type ThreeDayCalendarRequest } from "../services/threeDayCalendarClient";
import { firebaseWeekTransport } from "../services/firebaseWeekTransport";
import { PublishWeekContext } from "../training/usePublishedWeek";
import type { TwoDayFoundationClient } from "../services/twoDayFoundationClient";
import ThreeDayCalendarTrainingEntry from "./ThreeDayCalendarTrainingEntry";
import FirstBaseWeekRehearsal, { type FirstBaseWeekEntry } from "./FirstBaseWeekRehearsal";
import LearnToRunRehearsal from "./LearnToRunRehearsal";
import ReturnWeekRehearsal from "./ReturnWeekRehearsal";
import TwoDayFoundationRehearsal from "./TwoDayFoundationRehearsal";

const raceTransport = firebaseWeekTransport<ThreeDayCalendarRequest>("internalThreeDayCalendar");

type Pathway = "first-runs" | "two-days" | "return" | "base" | "marathon";
export interface RunnerPathwayEntryProps {
  readonly entryPoint: "setup" | "first-week" | "training-check";
  readonly ownerId: string;
  readonly timeZone?: IanaTimeZone;
  readonly profile?: UserProfile | null;
  readonly activePlanId?: TrainingPlanId | null;
  readonly baseWeekActive?: boolean;
}

export default function RunnerPathwayEntry({ entryPoint, ownerId, timeZone, profile, activePlanId, baseWeekActive }: RunnerPathwayEntryProps) {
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
  const [active, setActive] = useState<Pathway | null>(null);
  const [baseEntry, setBaseEntry] = useState<FirstBaseWeekEntry>();
  const handedOff = baseWeekActive && activePlanId === developmentWeekPlanIds.learnToRun;
  const personalBase = Boolean(baseEntry || handedOff);
  const [today, setToday] = useState(() => dateOnlyInTimeZone(new Date(), zone));
  const otherPlanActive = activePlanId != null && activePlanId !== developmentWeekPlanIds.learnToRun;
  const baseClient = useMemo(
    () => createFirebaseFirstBaseWeekClient(ownerId, deviceZone, personalBase),
    [ownerId, deviceZone, personalBase],
  );
  const starterClient = useMemo(
    () => createFirebaseLearnToRunClient(ownerId, zone),
    [ownerId, zone],
  );
  const personalTwoDay = activePlanId == null || activePlanId === developmentWeekPlanIds.twoDay;
  const publish = useContext(PublishWeekContext);
  const twoDayClient = useMemo<TwoDayFoundationClient>(() => {
    const client = createFirebaseTwoDayFoundationClient(ownerId, zone, personalTwoDay);
    if (!personalTwoDay) return client;
    return {
      load: client.load,
      save: (...args) => publish(() => client.save(...args), ({ week }) => ({
        planId: developmentWeekPlanIds.twoDay, phase: "base_building",
        outings: week.workouts.map(({ date, minutes }) => ({
          date, seconds: minutes * 60, kind: week.rhythm.kind === "continuous" ? "run" : "walk_run",
        })),
      })),
    };
  }, [ownerId, zone, personalTwoDay, publish]);
  const returnClient = useMemo(
    () => createFirebaseReturnWeekClient(ownerId, deviceZone),
    [ownerId, deviceZone],
  );

  const raceClient = useMemo(() => {
    if (active === "return") return createThreeDayCalendarClient(ownerId, "returnWeek", deviceZone, returnClient, raceTransport);
    if (active === "base" || active === "marathon") return createThreeDayCalendarClient(ownerId, personalBase ? "trainingFirstBaseWeek" : "firstBaseWeek", deviceZone, baseClient, raceTransport);
    return null;
  }, [active, ownerId, deviceZone, returnClient, baseClient, personalBase]);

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

  return (
    <ThreeDayCalendarAccountContext.Provider value={raceClient}>
      <section className="first-base-week-entry">
        <button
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
      <section className="first-base-week-entry">
        <button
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
      <section className="first-base-week-entry">
        <button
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
            <ReturnWeekRehearsal today={today} client={returnClient} onReviewRoutine={() => openBaseWeek()} />
          )}
        </div>
      </section>
      <section className="first-base-week-entry">
        <button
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
              onOpenStarter={() => { open("first-runs"); starterButton.current?.focus(); }}
              onOpenReturnWeek={() => {
                open("return");
                returnButton.current?.focus();
              }}
            />
          )}
        </div>
      </section>
      <section className="first-base-week-entry">
        <button type="button" aria-expanded={active === "marathon"} aria-controls={id + "-marathon"}
          onClick={() => open(active === "marathon" ? null : "marathon")}>Training Check for my marathon calendar</button>
        <div id={id + "-marathon"} hidden={active !== "marathon"}>
          {active === "marathon" && raceClient && <ThreeDayCalendarTrainingEntry key={ownerId} today={today} client={raceClient} />}
        </div>
      </section>
    </ThreeDayCalendarAccountContext.Provider>
  );
}
