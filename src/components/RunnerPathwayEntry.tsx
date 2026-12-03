import { useEffect, useId, useMemo, useRef, useState } from "react";
import {
  createIanaTimeZone,
  dateOnlyInTimeZone,
  isIanaTimeZone,
  type IanaTimeZone,
} from "../domain/training/dates";
import { createFirebaseFirstBaseWeekClient } from "../services/firebaseFirstBaseWeekClient";
import { createFirebaseLearnToRunClient } from "../services/firebaseLearnToRunClient";
import FirstBaseWeekRehearsal from "./FirstBaseWeekRehearsal";
import LearnToRunRehearsal from "./LearnToRunRehearsal";

type Pathway = "first-runs" | "base";
interface RunnerPathwayEntryProps {
  readonly entryPoint: "setup" | "training-check";
  readonly ownerId: string;
  readonly timeZone?: IanaTimeZone;
}

export default function RunnerPathwayEntry({ entryPoint, ownerId, timeZone }: RunnerPathwayEntryProps) {
  const id = useId();
  const baseButton = useRef<HTMLButtonElement>(null);
  const [deviceZone] = useState(() => {
    const detected = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return isIanaTimeZone(detected) ? detected : createIanaTimeZone("UTC");
  });
  const zone = timeZone ?? deviceZone;
  const [active, setActive] = useState<Pathway | null>(null);
  const [today, setToday] = useState(() => dateOnlyInTimeZone(new Date(), zone));
  const baseClient = useMemo(
    () => createFirebaseFirstBaseWeekClient(ownerId, deviceZone),
    [ownerId, deviceZone],
  );
  const starterClient = useMemo(
    () => createFirebaseLearnToRunClient(ownerId, deviceZone),
    [ownerId, deviceZone],
  );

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
    setToday(dateOnlyInTimeZone(new Date(), zone));
    setActive(pathway);
  }

  return (
    <>
      <section className="first-base-week-entry">
        <button
          type="button"
          aria-expanded={active === "first-runs"}
          aria-controls={id + "-first-runs"}
          onClick={() => open(active === "first-runs" ? null : "first-runs")}
        >
          {entryPoint === "setup" ? "Start with run/walk" : "Training Check for first runs"}
        </button>
        <div id={id + "-first-runs"} hidden={active !== "first-runs"}>
          {active === "first-runs" && (
            <LearnToRunRehearsal
              today={today}
              client={starterClient}
              onOpenBaseWeek={() => {
                open("base");
                baseButton.current?.focus();
              }}
            />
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
          {entryPoint === "setup" ? "Explore a first base week" : "Training Check for base building"}
        </button>
        <div id={id + "-base"} hidden={active !== "base"}>
          {active === "base" && (
            <FirstBaseWeekRehearsal entryPoint={entryPoint} today={today} client={baseClient} />
          )}
        </div>
      </section>
    </>
  );
}
