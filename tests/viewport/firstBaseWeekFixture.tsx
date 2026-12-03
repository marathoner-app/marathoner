import { createRoot } from "react-dom/client";
import FirstBaseWeekRehearsal from "../../src/components/FirstBaseWeekRehearsal";
import { createDateOnly } from "../../src/domain/training/dates";
import { FIRST_BASE_WEEK_VERSION, firstBaseWeekStart, type FirstBaseWeekInput } from "../../src/domain/training/firstBaseWeek";
import type { BaseWeekCheckAction } from "../../src/domain/training/baseWeekCheck";
import { acceptedFirstBaseWeek, acceptedFirstBaseWeekCheck } from "../../src/domain/training/firstBaseWeekAccount";
import { savedBaseBlock } from "../../src/domain/training/baseWeekProgress";
import type { FirstBaseWeekClient } from "../../src/services/firstBaseWeekClient";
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

function baseMilestoneExample(stage: "second-day" | "three-day-opening") {
  let record = acceptedFirstBaseWeek({
    version: FIRST_BASE_WEEK_VERSION, reviewDate: intakeDate, weekStart: firstBaseWeekStart(intakeDate), input: example,
  }, 1);
  let today = checkInDate;
  function acceptWeek(choice: BaseWeekCheckAction["choice"]) {
    const week = savedBaseBlock(record.week, record)?.week ?? record.week;
    record = acceptedFirstBaseWeekCheck(record, {
      choice, repeatable: true, safety: "clear",
      ...(choice === "build_second" && { secondDay: "saturday" }),
      results: week.workouts.map(({ date }) => ({ date, outcome: "comfortable" })),
    }, today);
    today = addDays(today, 7);
  }
  for (const choice of ["build", "build", "repeat", "build", "build"] as const) acceptWeek(choice);
  if (stage === "three-day-opening") {
    // Saturday reaches 30 in the saved schedule. The runner has yet to report how those 30 felt.
    for (const choice of [
      "build_second", "build_second_toward_30", "build_second_toward_30",
      "repeat", "build_second_toward_30", "build_second_toward_30",
    ] as const) acceptWeek(choice);
  }
  const client: FirstBaseWeekClient = {
    async load() { return record; },
    async save() { throw new Error("The example already has an accepted base block."); },
    async saveCheck(revision, check, date) {
      if (revision !== record.revision) throw new Error("Reopen the example week.");
      record = acceptedFirstBaseWeekCheck(record, check, date);
      return record;
    },
  };
  return { today, client, totalMinutes: savedBaseBlock(record.week, record)!.week.totalMinutes };
}

const stage = params.get("stage");
const milestone = stage === "second-day" || stage === "three-day-opening" ? baseMilestoneExample(stage) : undefined;
const root = document.getElementById("root");
if (!root) throw new Error("The first base week preview needs a root element.");
createRoot(root).render(
  <ExampleCalendar
    initialDate={milestone?.today ?? intakeDate}
    nextDate={(today) => today === intakeDate ? checkInDate : addDays(today, 7)}
    advanceLabel="Move to the end of the base week"
  >
    {(today) => (
      <>
        {milestone && <p>Practice account. Reload to return to the {milestone.totalMinutes}-minute week.</p>}
        <FirstBaseWeekRehearsal
          entryPoint={params.get("entry") === "training-check" ? "training-check" : "setup"}
          today={today}
          client={milestone?.client}
          initialInput={params.has("blank") ? undefined : example}
        />
      </>
    )}
  </ExampleCalendar>,
);
