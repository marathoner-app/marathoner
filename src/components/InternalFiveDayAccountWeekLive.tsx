import { useMemo, type ReactNode } from "react";
import { createFirebaseFiveDayAccountWeekClient } from "../services/firebaseFiveDayAccountWeekClient";
import { createFirebaseFiveDayWeekEvidenceClient } from "../services/firebaseFiveDayWeekEvidenceClient";
import { createFirebaseFiveDayNextWeekClient } from "../services/firebaseFiveDayNextWeekClient";
import InternalFiveDayAccountWeek from "./InternalFiveDayAccountWeek";

export default function InternalFiveDayAccountWeekLive({ ownerId, surface, children }: {
  ownerId: string;
  surface: "home" | "plan";
  children: (panel: ReactNode) => ReactNode;
}) {
  const client = useMemo(() => createFirebaseFiveDayAccountWeekClient(ownerId), [ownerId]);
  const evidenceClient = useMemo(() => createFirebaseFiveDayWeekEvidenceClient(ownerId), [ownerId]);
  const nextWeekClient = useMemo(() => createFirebaseFiveDayNextWeekClient(ownerId), [ownerId]);
  return <InternalFiveDayAccountWeek ownerId={ownerId} client={client} evidenceClient={evidenceClient} nextWeekClient={nextWeekClient} surface={surface}>
    {children}
  </InternalFiveDayAccountWeek>;
}
