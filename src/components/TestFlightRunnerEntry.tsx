import { useEffect, useMemo, useState } from "react";
import { createIanaTimeZone, dateOnlyInTimeZone, isIanaTimeZone } from "../domain/training/dates";
import { developmentWeekPlanIds } from "../domain/training/developmentWeekIds";
import { createFirstBaseWeekClient, type FirstBaseWeekRequest } from "../services/firstBaseWeekClient";
import { createLearnToRunClient, type LearnToRunRequest } from "../services/learnToRunClient";
import { testFlightWeekTransport } from "../services/firebaseWeekTransport";
import FirstBaseWeekRehearsal, { type FirstBaseWeekEntry } from "./FirstBaseWeekRehearsal";
import LearnToRunRehearsal from "./LearnToRunRehearsal";
import { isTwoDayTestFlightAccount } from "../domain/training/testFlightRunnerAccounts";
import { createTwoDayFoundationClient, type TwoDayFoundationRequest } from "../services/twoDayFoundationClient";
import { useTwoDayCalendarClient } from "../training/useTwoDayCalendarClient";
import TwoDayFoundationRehearsal from "./TwoDayFoundationRehearsal";
import type { RunnerPathwayEntryProps } from "./RunnerPathwayEntry";

const twoDayTransport = testFlightWeekTransport<TwoDayFoundationRequest>("twoDay");
const starterTransport = testFlightWeekTransport<LearnToRunRequest>("firstRuns");
const baseTransport = testFlightWeekTransport<FirstBaseWeekRequest>("base");

export default function TestFlightRunnerEntry({ directPath, ownerId, entryPoint, profile, activePlanId, baseWeekActive, timeZone }: RunnerPathwayEntryProps) {
  const zone = useMemo(() => {
    const local = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return timeZone ?? (isIanaTimeZone(local) ? local : createIanaTimeZone("UTC"));
  }, [timeZone]);
  const starter = useMemo(() => createLearnToRunClient(ownerId, starterTransport, zone), [ownerId, zone]);
  const base = useMemo(() => createFirstBaseWeekClient(ownerId, baseTransport, zone, true), [ownerId, zone]);
  const storage = useMemo(() => createTwoDayFoundationClient(ownerId, twoDayTransport, zone), [ownerId, zone]);
  const twoDay = useTwoDayCalendarClient(storage, true);
  const [open, setOpen] = useState<"starter" | "base" | "two-day" | null>(directPath === "two-days" ? "two-day" : directPath === "base" ? "base" : directPath === "first-runs" ? "starter" : null);
  const [entry, setEntry] = useState<FirstBaseWeekEntry>();
  const [today, setToday] = useState(() => dateOnlyInTimeZone(new Date(), zone));
  useEffect(() => {
    const refresh = () => setToday(dateOnlyInTimeZone(new Date(), zone));
    refresh();
    const timer = window.setInterval(refresh, 60000);
    window.addEventListener("focus", refresh);
    return () => { window.clearInterval(timer); window.removeEventListener("focus", refresh); };
  }, [zone]);
  if (isTwoDayTestFlightAccount(ownerId)) {
    if (activePlanId && activePlanId !== developmentWeekPlanIds.twoDay) return null;
    return <section className="first-base-week-entry">
      <button hidden={Boolean(directPath)} type="button" aria-expanded={open === "two-day"} onClick={() => setOpen(open ? null : "two-day")}>
        {activePlanId ? "Training Check for my two-day week" : "Keep my two usual runs"}
      </button>
      {open === "two-day" && <TwoDayFoundationRehearsal today={today} client={twoDay} />}
    </section>;
  }
  if (activePlanId && activePlanId !== developmentWeekPlanIds.learnToRun) return null;
  const activeBase = baseWeekActive && activePlanId === developmentWeekPlanIds.learnToRun;
  return <section className="first-base-week-entry">
    <button hidden={Boolean(directPath)} type="button" aria-expanded={open !== null} onClick={() => {
      setEntry(undefined);
      setOpen(open ? null : activeBase ? "base" : "starter");
    }}>{activeBase ? "Training Check for base building" : activePlanId ? "Training Check for first runs" : "Start with run/walk"}</button>
    {open === "starter" && <LearnToRunRehearsal today={today} client={starter} profile={profile}
      activePlanId={activePlanId} baseWeekActive={activeBase} requireCreditedBaseHandoff onOpenBaseWeek={handoff => {
        setEntry(handoff); setOpen("base");
      }} />}
    {open === "base" && <FirstBaseWeekRehearsal entryPoint={entryPoint === "first-week" ? "setup" : entryPoint}
      today={today} client={base} starterEntry={entry} onOpenStarter={() => setOpen("starter")} />}
  </section>;
}
