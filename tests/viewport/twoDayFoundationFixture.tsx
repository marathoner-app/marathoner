import { useState } from "react";
import { createRoot } from "react-dom/client";
import TwoDayFoundationRehearsal from "../../src/components/TwoDayFoundationRehearsal";
import { createDateOnly } from "../../src/domain/training/dates";
import { evaluateTwoDayFoundation, type SavedTwoDayFoundation } from "../../src/domain/training/twoDayFoundation";
import type { TwoDayFoundationClient } from "../../src/services/twoDayFoundationClient";
import "../../src/index.css";

function exampleClient(): TwoDayFoundationClient {
  let record: SavedTwoDayFoundation | null = null;
  return {
    async load() {
      return record;
    },
    async save(expectedRevision, action, date) {
      if ((record?.revision ?? 0) !== expectedRevision) throw new Error("Reopen the example week.");
      const decision = evaluateTwoDayFoundation(record, action, date);
      if (decision.kind === "hold") throw new Error(decision.reason);
      record = decision.plan;
      return record;
    },
  };
}

export function TwoDayFoundationExample() {
  const [today, setToday] = useState(createDateOnly("2026-12-07"));
  const [client] = useState(exampleClient);

  function advanceWeek() {
    const date = new Date(today + "T00:00:00Z");
    date.setUTCDate(date.getUTCDate() + 7);
    setToday(createDateOnly(date.toISOString().slice(0, 10)));
  }

  return (
    <>
      <aside className="first-base-week" aria-label="Example calendar">
        <div className="first-base-actions">
          <span>Example date <time dateTime={today}>{today}</time></span>
          <button type="button" onClick={advanceWeek}>Move ahead one week</button>
        </div>
      </aside>
      <TwoDayFoundationRehearsal today={today} client={client} />
    </>
  );
}

const root = document.getElementById("root");
if (root) createRoot(root).render(<TwoDayFoundationExample />);
