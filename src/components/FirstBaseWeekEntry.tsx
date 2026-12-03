import { useId, useMemo, useState } from "react";
import {
  createIanaTimeZone,
  dateOnlyInTimeZone,
  isIanaTimeZone,
  type DateOnly,
  type IanaTimeZone,
} from "../domain/training/dates";
import { createFirebaseFirstBaseWeekClient } from "../services/firebaseFirstBaseWeekClient";
import FirstBaseWeekRehearsal from "./FirstBaseWeekRehearsal";

const utc = createIanaTimeZone("UTC");

interface FirstBaseWeekEntryProps {
  readonly entryPoint: "setup" | "training-check";
  readonly ownerId: string;
  readonly timeZone?: IanaTimeZone;
}

export default function FirstBaseWeekEntry({
  entryPoint,
  ownerId,
  timeZone,
}: FirstBaseWeekEntryProps) {
  const panelId = useId();
  const [deviceZone] = useState(() => {
    const detected = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return isIanaTimeZone(detected) ? detected : utc;
  });
  const [reviewDate, setReviewDate] = useState<DateOnly | null>(null);
  const client = useMemo(
    () => createFirebaseFirstBaseWeekClient(ownerId, deviceZone),
    [ownerId, deviceZone],
  );
  function toggleReview() {
    setReviewDate(reviewDate === null ? dateOnlyInTimeZone(new Date(), timeZone ?? deviceZone) : null);
  }
  return (
    <section className="first-base-week-entry">
      <button
        type="button"
        aria-expanded={reviewDate !== null}
        aria-controls={panelId}
        onClick={toggleReview}
      >
        {entryPoint === "setup" ? "Explore a first base week" : "Training Check for base building"}
      </button>
      <div id={panelId} hidden={reviewDate === null}>
        {reviewDate && (
          <FirstBaseWeekRehearsal entryPoint={entryPoint} today={reviewDate} client={client} />
        )}
      </div>
    </section>
  );
}
