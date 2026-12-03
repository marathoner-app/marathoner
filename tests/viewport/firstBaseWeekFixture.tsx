import { createRoot } from "react-dom/client";
import FirstBaseWeekRehearsal from "../../src/components/FirstBaseWeekRehearsal";
import { createDateOnly } from "../../src/domain/training/dates";
import type { FirstBaseWeekInput } from "../../src/domain/training/firstBaseWeek";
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
const root = document.getElementById("root");
if (!root) throw new Error("The first base week preview needs a root element.");
createRoot(root).render(
  <FirstBaseWeekRehearsal
    entryPoint={params.get("entry") === "training-check" ? "training-check" : "setup"}
    today={createDateOnly("2026-12-02")}
    initialInput={params.has("blank") ? undefined : example}
  />,
);
