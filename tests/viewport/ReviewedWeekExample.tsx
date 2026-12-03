import { useState, type ReactNode } from "react";
import { createDateOnly, type DateOnly } from "../../src/domain/training/dates";
import { addDays } from "../../src/domain/training/rehearsalWeekCalendar";
import type { ReviewedWeekClient } from "../../src/services/reviewedWeekClient";
import ExampleCalendar from "./ExampleCalendar";

interface ExampleProps<Action, Plan extends { revision: number }> {
  evaluate(current: Plan | null, action: Action, date: DateOnly):
    | { kind: "hold"; reason: string }
    | { kind: "preview"; plan: Plan };
  children(today: DateOnly, client: ReviewedWeekClient<Action, Plan>): ReactNode;
}

export default function ReviewedWeekExample<Action, Plan extends { revision: number }>({
  evaluate, children,
}: ExampleProps<Action, Plan>) {
  const [client] = useState<ReviewedWeekClient<Action, Plan>>(() => {
    let record: Plan | null = null;
    return {
      async load() { return record; },
      async save(expectedRevision, action, date) {
        if ((record?.revision ?? 0) !== expectedRevision) throw new Error("Reopen the example week.");
        const decision = evaluate(record, action, date);
        if (decision.kind === "hold") throw new Error(decision.reason);
        record = decision.plan;
        return record;
      },
    };
  });

  return (
    <ExampleCalendar
      initialDate={createDateOnly("2026-12-07")}
      nextDate={(today) => addDays(today, 7)}
      advanceLabel="Move ahead one week"
    >
      {(today) => children(today, client)}
    </ExampleCalendar>
  );
}
