import { useMemo, type ReactNode } from "react";
import { createFirebaseFiveDayAccountWeekClient } from "../services/firebaseFiveDayAccountWeekClient";
import InternalFiveDayAccountWeek from "./InternalFiveDayAccountWeek";

export default function InternalFiveDayAccountWeekLive({ ownerId, surface, children }: {
  ownerId: string;
  surface: "home" | "plan";
  children: (panel: ReactNode) => ReactNode;
}) {
  const client = useMemo(() => createFirebaseFiveDayAccountWeekClient(ownerId), [ownerId]);
  return <InternalFiveDayAccountWeek ownerId={ownerId} client={client} surface={surface}>
    {children}
  </InternalFiveDayAccountWeek>;
}
