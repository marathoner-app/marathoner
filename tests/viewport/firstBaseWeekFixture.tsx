import { createRoot } from "react-dom/client";
import FirstBaseWeekRehearsal from "../../src/components/FirstBaseWeekRehearsal";
import { createDateOnly, type DateOnly } from "../../src/domain/training/dates";
import { FIRST_BASE_WEEK_VERSION, firstBaseWeekStart, type FirstBaseWeekInput } from "../../src/domain/training/firstBaseWeek";
import type { BaseWeekCheckAction } from "../../src/domain/training/baseWeekCheck";
import { acceptedFirstBaseWeek, acceptedFirstBaseWeekCheck } from "../../src/domain/training/firstBaseWeekAccount";
import { savedBaseBlock } from "../../src/domain/training/baseWeekProgress";
import type { FirstBaseWeekClient } from "../../src/services/firstBaseWeekClient";
import { addDays } from "../../src/domain/training/rehearsalWeekCalendar";
import { acceptThreeDayCalendar, applyThreeDayCalendarCheck, type SavedThreeDayCalendar } from "../../src/domain/training/threeDayCalendarAccount";
import { ThreeDayCalendarAccountContext, type ThreeDayCalendarAccount } from "../../src/services/threeDayCalendarClient";
import { readyThreeDayBase } from "../../src/test/threeDayCalendarBase";
import { formatTrainingMinutes } from "../../src/domain/training/trainingMinutes";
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

function baseMilestoneExample(stage: "second-day" | "three-day-opening" | "marathon-calendar") {
  let record = stage === "marathon-calendar" ? readyThreeDayBase(createDateOnly("2025-09-03"), params.has("exactSeconds") ? 1552 / 60 : 20) : acceptedFirstBaseWeek({
    version: FIRST_BASE_WEEK_VERSION, reviewDate: intakeDate, weekStart: firstBaseWeekStart(intakeDate), input: example,
  }, 1);
  const block = () => savedBaseBlock(record.week, record)!;
  let today = stage === "marathon-calendar" ? block().week.workouts[2].date : checkInDate;
  function acceptWeek(choice: BaseWeekCheckAction["choice"]) {
    const week = savedBaseBlock(record.week, record)?.week ?? record.week;
    record = acceptedFirstBaseWeekCheck(record, {
      choice, repeatable: true, safety: "clear",
      ...(choice === "build_second" && { secondDay: "saturday" }),
      results: week.workouts.map(({ date }) => ({ date, outcome: "comfortable" })),
    }, today);
    today = addDays(today, 7);
  }
  if (stage !== "marathon-calendar") {
    for (const choice of ["build", "build", "repeat", "build", "build"] as const) acceptWeek(choice);
  }
  if (stage === "three-day-opening") {
    // Saturday reaches 30 in the saved schedule. The runner has yet to report how those 30 felt.
    for (const choice of [
      "build_second", "build_second_toward_30", "build_second_toward_30",
      "repeat", "build_second_toward_30", "build_second_toward_30",
    ] as const) acceptWeek(choice);
  }
  let accepted: SavedThreeDayCalendar | null = null;
  function calendarClient(date: DateOnly): ThreeDayCalendarAccount {
    return {
      async loadCalendar() { return accepted; },
      async load() { return { calendar: accepted, sourceRevision: record.revision }; },
      async saveCheck(revision, action) {
        if (!accepted || accepted.revision !== revision) throw new Error("Reopen the saved practice calendar.");
        accepted = applyThreeDayCalendarCheck(accepted, action, date);
        return accepted;
      },
      async accept(candidate, revision) {
        if (accepted || revision !== record.revision) throw new Error("Reopen your saved practice account.");
        accepted = acceptThreeDayCalendar(candidate, "firstBaseWeek", revision, block(), date);
        return accepted;
      },
    };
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
  return { today, client, calendarClient, totalMinutes: savedBaseBlock(record.week, record)!.week.totalMinutes };
}

const stage = params.get("stage");
const milestone = stage === "second-day" || stage === "three-day-opening" || stage === "marathon-calendar" ? baseMilestoneExample(stage) : undefined;
const root = document.getElementById("root");
if (!root) throw new Error("The first base week preview needs a root element.");
createRoot(root).render(
  <ExampleCalendar
    initialDate={milestone?.today ?? intakeDate}
    nextDate={(today) => today === intakeDate ? checkInDate : addDays(today, 7)}
    advanceLabel="Move to the end of the base week"
  >
    {(today) => (
      <ThreeDayCalendarAccountContext.Provider value={milestone?.calendarClient(today) ?? null}>
        {milestone && <p>Practice account. Reload to return to the {formatTrainingMinutes(milestone.totalMinutes)}-minute week.</p>}
        <FirstBaseWeekRehearsal
          entryPoint={params.get("entry") === "training-check" ? "training-check" : "setup"}
          today={today}
          client={milestone?.client}
          initialInput={params.has("blank") ? undefined : example}
        />
      </ThreeDayCalendarAccountContext.Provider>
    )}
  </ExampleCalendar>,
);
