import { useId } from "react";
import type { TrainingPlan } from "../domain/training/types";

const date = new Intl.DateTimeFormat("en-US", { dateStyle: "long", timeZone: "UTC" });
const labels = {
  finished: "Marathon finished",
  partial: "Started but did not finish",
  missed: "Did not start",
};

export default function MarathonResultSummary({ plan, openPlan }: {
  plan: TrainingPlan; openPlan?: () => void;
}) {
  const title = useId();
  if (!plan.raceOutcome || !plan.targetRaceDate) return null;
  return <section className="next-workout-summary" aria-labelledby={title}>
    <p className="next-workout-label">Training block closed</p>
    <h2 id={title}>{labels[plan.raceOutcome]}</h2>
    <p><time dateTime={plan.targetRaceDate}>{date.format(new Date(plan.targetRaceDate))}</time> · Self-reported</p>
    <p className="next-workout-instructions">Your result is saved. Only runs logged in Track count toward your mileage.</p>
    {openPlan && <button type="button" onClick={openPlan}>View race week</button>}
  </section>;
}
