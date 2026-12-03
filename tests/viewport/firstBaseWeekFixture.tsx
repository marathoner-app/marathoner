import { createRoot } from "react-dom/client";
import FirstBaseWeekRehearsal from "../../src/components/FirstBaseWeekRehearsal";
import { createDateOnly } from "../../src/domain/training/dates";
import type { FirstBaseWeekInput } from "../../src/domain/training/firstBaseWeek";
import { addDays } from "../../src/domain/training/rehearsalWeekCalendar";
import ExampleCalendar from "./ExampleCalendar";
import "../../src/index.css";

const example: FirstBaseWeekInput = {
  outings: [
    { day: "monday", minutes: 20 },
    { day: "wednesday", minutes: 20 },
    { day: "saturday", minutes: 20 },
  ],
  longerDay: "wednesday",
  mode: { kind: "run_walk", runSeconds: 180, walkSeconds: 60 },
  weeks: ["comfortable_full", "travel_miss", "comfortable_full"],
  ready: true,
  repeatable: true,
  safety: "clear",
};

const params = new URLSearchParams(location.search);
const intakeDate = createDateOnly("2026-12-02");
const checkInDate = createDateOnly("2026-12-13");

const root = document.getElementById("root");
if (!root) throw new Error("The first base week preview needs a root element.");
createRoot(root).render(
  <ExampleCalendar
    initialDate={intakeDate}
    nextDate={(today) => today === intakeDate ? checkInDate : addDays(today, 7)}
    advanceLabel="Move to the end of the base week"
  >
    {(today) => (
      <FirstBaseWeekRehearsal
        entryPoint={params.get("entry") === "training-check" ? "training-check" : "setup"}
        today={today}
        initialInput={params.has("blank") ? undefined : example}
      />
    )}
  </ExampleCalendar>,
);
