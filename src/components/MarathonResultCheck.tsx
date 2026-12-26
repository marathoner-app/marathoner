import { useRef, useState } from "react";
import type { DateOnly } from "../domain/training/dates";
import type { MarathonOutcome, RaceResultDecision } from "../domain/training/marathonResult";
import { loadFourDayTraining, saveFourDayTraining } from "../services/fourDayTrainingClient";
import { loadFiveDayRace, saveFiveDayRace } from "../services/fiveDayMarathonClient";
import { CheckProgress, QuickAnswer } from "./CheckControls";
import "./InternalFiveDayAccountWeek.css";

type Props = {
  ownerId: string;
  days: 4 | 5;
  raceDate: DateOnly;
  saved?: MarathonOutcome;
  disabled: boolean;
};

const choices = [
  ["finished", "Finished the marathon"],
  ["partial", "Started but did not finish"],
  ["missed", "Did not start"],
] as const;

async function record({ ownerId, days }: Props, decision: RaceResultDecision) {
  // Read before submitting, including on retry. A lost reply may already have
  // closed the block. The server also checks the revision and owner atomically.
  if (days === 4) {
    const review = await loadFourDayTraining(ownerId);
    if (review.plan?.race?.raceDate !== decision.raceDate) throw new Error("Calendar changed.");
    if (review.plan.raceOutcome) return review.plan.raceOutcome;
    return (await saveFourDayTraining(ownerId, review, decision)).raceOutcome;
  }
  const { plan, facts } = await loadFiveDayRace(ownerId);
  if (plan?.accepted.comparison.raceDate !== decision.raceDate) throw new Error("Calendar changed.");
  if (plan.raceOutcome) return plan.raceOutcome;
  return (await saveFiveDayRace(ownerId, plan.revision, { ...decision, digest: facts.digest }, crypto.randomUUID())).raceOutcome;
}

export default function MarathonResultCheck(props: Props) {
  const [selected, choose] = useState<MarathonOutcome>();
  const [receipt, setReceipt] = useState<MarathonOutcome>();
  const [status, setStatus] = useState<"idle" | "saving" | "error">("idle");
  const saving = useRef(false);
  const result = props.saved ?? receipt;
  async function submit() {
    if (!selected || props.disabled || saving.current || result) return;
    saving.current = true;
    setStatus("saving");
    try {
      const confirmed = await record(props, { kind: "raceResult", outcome: selected, raceDate: props.raceDate });
      if (!confirmed) throw new Error("Missing result.");
      setReceipt(confirmed);
    } catch {
      setStatus("error");
    } finally {
      saving.current = false;
    }
  }
  return <section className="first-base-week five-day-account-week" aria-label="Marathon result">
    {result ? <div role="status">
      <h3>Training block closed</h3>
      <p>{choices.find(([value]) => value === result)?.[1]} · Self-reported</p>
      <p>Your calendar and Track history are unchanged. No new plan starts.</p>
    </div> : <fieldset disabled={props.disabled || status === "saving"}>
      <h3>{new Date(props.raceDate).toLocaleDateString("en-US", { dateStyle: "long", timeZone: "UTC" })}</h3>
      <QuickAnswer label="How did race day go?" value={selected ?? ""} choices={choices} change={choose} />
      <p>Walk breaks count in full. Saving closes this training block and keeps your logged runs unchanged.</p>
      {status === "error" && <p role="alert">We couldn’t confirm your result. Try again to check what was saved.</p>}
      {status === "saving" ? <CheckProgress>Saving your result…</CheckProgress> :
        <button type="button" className="first-base-primary" disabled={!selected} onClick={() => void submit()}>
          {status === "error" ? "Try again" : "Save race result"}
        </button>}
    </fieldset>}
  </section>;
}
