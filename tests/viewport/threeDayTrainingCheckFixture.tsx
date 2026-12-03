import { useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import ThreeDayCalendarTrainingEntry from "../../src/components/ThreeDayCalendarTrainingEntry";
import { savedBaseBlock } from "../../src/domain/training/baseWeekProgress";
import { createDateOnly, type DateOnly } from "../../src/domain/training/dates";
import { addDays } from "../../src/domain/training/rehearsalWeekCalendar";
import { evaluateThreeDayCalendar } from "../../src/domain/training/threeDayCalendar";
import { acceptThreeDayCalendar, applyThreeDayCalendarCheck, earliestThreeDayCalendarStart } from "../../src/domain/training/threeDayCalendarAccount";
import type { ThreeDayCalendarAccount } from "../../src/services/threeDayCalendarClient";
import { readyThreeDayBase } from "../../src/test/threeDayCalendarBase";
import "../../src/index.css";
import "../../src/components/FirstBaseWeekRehearsal.css";

const base = readyThreeDayBase(createDateOnly("2025-09-03"));
const block = savedBaseBlock(base.week, base)!;
const acceptedOn = block.week.workouts[2].date;
const first = earliestThreeDayCalendarStart(block, acceptedOn);
let calendar = acceptThreeDayCalendar({
  earliestStartDate: first, raceDate: addDays(first, 139),
  fixedDay: "tuesday", growingDay: "thursday", longDay: "sunday",
  familiarLongMinutes: 30, dayLimitsMinutes: { thursday: 50 }, ordinarySwapWeeks: [15, 17],
  cutoffMinutes: 360,
}, "firstBaseWeek", base.revision, block, acceptedOn);
const weeks = evaluateThreeDayCalendar(calendar.input).weeks;
const start = new URLSearchParams(location.search).get("start");
const initialWeek = start === "opening" ? 1 : start === "after-repeat" ? 6 : 3;
for (const week of weeks.slice(0, initialWeek - 1)) {
  // Use the same sequence of explicit actions as a signed-in runner. An approved
  // repeat changes week 5's target before week 5 is reported comfortable.
  const travel = week.week === 3;
  const reviewDate = week.workouts[2].date;
  calendar = applyThreeDayCalendarCheck(calendar, { kind: "report", report: {
    week: week.week, safety: "clear", results: week.workouts.map(({ date, role }) => ({
      date, outcome: travel && role === "long" ? "travel_miss" : "comfortable",
    })),
  } }, reviewDate);
  if (travel) calendar = applyThreeDayCalendarCheck(calendar, {
    kind: "repeat", week: week.week, targetDate: weeks[4].workouts[2].date, minutes: 60,
  }, reviewDate);
}
function practiceClient(today: DateOnly): ThreeDayCalendarAccount {
  return {
    async loadCalendar() { return calendar; },
    async load() { return { calendar, sourceRevision: base.revision }; },
    async accept() { throw new Error("The practice account already has a marathon calendar."); },
    async saveCheck(expectedRevision, action) {
      if (expectedRevision !== calendar.revision) throw new Error("Reopen the latest practice calendar.");
      calendar = applyThreeDayCalendarCheck(calendar, action, today);
      return calendar;
    },
  };
}

export function Practice() {
  const [index, setIndex] = useState(initialWeek - 1);
  const [visit, setVisit] = useState(0);
  const today = weeks[index].workouts[2].date;
  const client = useMemo(() => practiceClient(today), [today]);
  return <>
    <aside className="first-base-week" aria-label="Practice account">
      <h1>Three-day marathon Training Check</h1>
      <p>{initialWeek === 1 ? "Start with the first week of an accepted plan." : initialWeek === 6
        ? "The runner missed the 75-minute Sunday for travel, approved a repeat of 60 minutes, and completed it comfortably. This is the following lighter week."
        : "This runner reported all three outings comfortable in weeks 1 and 2. Week 1 had a 60-minute Sunday and week 2 had a familiar 30-minute Sunday."}
        {" "}Try a check-in, then reopen the calendar to see what was saved. Refreshing the page resets this fictional account.</p>
      <nav aria-label="Choose a practice example"><a href="?start=opening">First week</a>{" · "}
        <a href="?start=week-three">75-minute Sunday</a>{" · "}<a href="?start=after-repeat">After a comfortable repeat</a></nav>
      <div className="first-base-actions">
        <span>Practice date <time dateTime={today}>{today}</time></span>
        {index < weeks.length - 1 && <button type="button" onClick={() => setIndex(index + 1)}>Advance one training week</button>}
        <button type="button" onClick={() => setVisit(visit + 1)}>Reopen practice calendar</button>
      </div>
    </aside>
    <ThreeDayCalendarTrainingEntry key={visit} today={today} client={client} />
  </>;
}

const root = document.getElementById("root");
if (!root) throw new Error("The practice calendar needs a root element.");
createRoot(root).render(<Practice />);
