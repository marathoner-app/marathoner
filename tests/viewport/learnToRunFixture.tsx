import { useState } from "react";
import { createRoot } from "react-dom/client";
import LearnToRunRehearsal from "../../src/components/LearnToRunRehearsal";
import FirstBaseWeekRehearsal, { type FirstBaseWeekEntry } from "../../src/components/FirstBaseWeekRehearsal";
import { createDateOnly } from "../../src/domain/training/dates";
import "../../src/index.css";

export function LearnToRunExample() {
  const [today, setToday] = useState(createDateOnly("2026-12-07"));
  const [base, setBase] = useState<{ entry?: FirstBaseWeekEntry } | null>(null);

  function advanceWeek() {
    const date = new Date(today + "T00:00:00Z");
    date.setUTCDate(date.getUTCDate() + 7);
    setToday(createDateOnly(date.toISOString().slice(0, 10)));
  }

  return (
    <>
      <aside className="first-base-week" aria-label="Example calendar">
        <div className="first-base-actions">
          <span>
            Example date <time dateTime={today}>{today}</time>
          </span>
          <button type="button" onClick={advanceWeek}>
            Move ahead one week
          </button>
        </div>
      </aside>
      <div hidden={base !== null}>
        <LearnToRunRehearsal today={today} onOpenBaseWeek={entry => setBase({ entry })} />
      </div>
      {base && (
        <FirstBaseWeekRehearsal entryPoint="training-check" today={today} starterEntry={base.entry}
          onOpenStarter={() => setBase(null)} />
      )}
    </>
  );
}

const root = document.getElementById("root");
if (root) createRoot(root).render(<LearnToRunExample />);
