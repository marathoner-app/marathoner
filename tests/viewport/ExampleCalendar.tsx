import { useState, type ReactNode } from "react";
import type { DateOnly } from "../../src/domain/training/dates";

interface Props {
  initialDate: DateOnly;
  nextDate(current: DateOnly): DateOnly | null;
  advanceLabel: string;
  children(today: DateOnly): ReactNode;
}

export default function ExampleCalendar({ initialDate, nextDate, advanceLabel, children }: Props) {
  const [today, setToday] = useState(initialDate);
  const next = nextDate(today);
  return (
    <>
      <aside className="first-base-week" aria-label="Example calendar">
        <div className="first-base-actions">
          <span>Example date <time dateTime={today}>{today}</time></span>
          {next && <button type="button" onClick={() => setToday(next)}>{advanceLabel}</button>}
        </div>
      </aside>
      {children(today)}
    </>
  );
}
