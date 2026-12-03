import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it } from "vitest";
import { createDateOnly } from "../domain/training/dates";
import { evaluateThreeDayCalendar, THREE_DAY_CALENDAR_VERSION } from "../domain/training/threeDayCalendar";
import { applyThreeDayCalendarCheck, type SavedThreeDayCalendar } from "../domain/training/threeDayCalendarAccount";
import { replayThreeDayTraining } from "../domain/training/threeDayTrainingCheck";
import ThreeDayRemainingCalendar from "./ThreeDayRemainingCalendar";

const date = createDateOnly;
const initial: SavedThreeDayCalendar = {
  revision: 1, version: THREE_DAY_CALENDAR_VERSION, acceptedOn: date("2026-10-25"),
  source: "firstBaseWeek", sourceRevision: 23, longerDate: date("2026-10-11"), lighterDate: date("2026-10-18"),
  mode: { kind: "run_walk", runSeconds: 180, walkSeconds: 60 }, input: {
    earliestStartDate: "2026-10-26", raceDate: "2027-03-14", fixedDay: "tuesday", growingDay: "thursday",
    longDay: "sunday", familiarLongMinutes: 30, ordinarySwapWeeks: [15, 17], dayLimitsMinutes: { thursday: 50 }, cutoffMinutes: 360,
  },
};
const calendar = evaluateThreeDayCalendar(initial.input);
function checkIns(minutes: number, throughWeek: number, recovered?: boolean) {
  let saved = initial;
  for (const week of calendar.weeks.slice(0, throughWeek)) {
    const reviewDate = week.workouts[2].date;
    saved = applyThreeDayCalendarCheck(saved, { kind: "report", report: {
      week: week.week, safety: "clear", results: week.workouts.map(run => ({
        date: run.date, outcome: week.week === 3 && run.role === "long" ? "travel_miss" : "comfortable",
      })),
      ...(week.week === 6 ? { recovered: true } : week.week === 8 && recovered !== undefined ? { recovered } : {}),
    } }, reviewDate);
    if (week.week === 3) saved = applyThreeDayCalendarCheck(saved, { kind: "repeat", week: 3,
      targetDate: calendar.weeks[4].workouts[2].date, minutes: 60 }, reviewDate);
    if (week.week === 6) saved = applyThreeDayCalendarCheck(saved, { kind: "resume", week: 6,
      targetDate: calendar.weeks[6].workouts[2].date, minutes }, reviewDate);
  }
  return saved;
}
function panel(saved: SavedThreeDayCalendar) {
  return <ThreeDayRemainingCalendar accepted={saved} state={replayThreeDayTraining(saved.input, saved.trainingChecks ?? [])}
    today={date("2026-12-20")} />;
}
const region = () => screen.getByRole("region", { name: "What fits before race day?" });

it("only introduces this comparison after a choice is saved and withholds future numbers until the runner checks in", () => {
  const view = render(panel(initial));
  expect(screen.queryByRole("region", { name: "What fits before race day?" })).toBeNull();
  for (const saved of [checkIns(75, 6), checkIns(75, 7), checkIns(75, 8), checkIns(75, 8, false)]) {
    view.rerender(panel(saved));
    expect(region()).toHaveTextContent("You selected 75 minutes for Sun, Dec 13, 2026.");
    expect(within(region()).queryByRole("table")).toBeNull();
    expect(within(region()).queryByText("Compare a later race date")).toBeNull();
  }
});

it.each([
  { minutes: 60, opening: 75, openingTotal: 150, peak: 155, extraWeeks: 6, later: "Sun, Apr 25, 2027" },
  { minutes: 75, opening: 95, openingTotal: 170, peak: 175, extraWeeks: 4, later: "Sun, Apr 11, 2027" },
])("shows the dated comparison for a completed $minutes and keeps later-race and familiar-week views read-only", async example => {
  const { minutes, opening, openingTotal, peak, extraWeeks, later } = example;
  const saved = checkIns(minutes, 8, true);
  const before = JSON.stringify(saved);
  const user = userEvent.setup();
  render(panel(saved));
  const view = within(region());
  expect(region()).toHaveTextContent(`You reported ${minutes} minutes comfortably on Sun, Dec 13, 2026.`);
  expect(region()).toHaveTextContent("84 days to your race on Sun, Mar 14, 2027");
  const table = view.getByRole("table", { name: "Longer outings before taper" });
  const rows = within(table).getAllByRole("row");
  expect(rows).toHaveLength(6);
  expect(rows[1]).toHaveTextContent("Sun, Dec 27, 2026");
  expect(rows[1]).toHaveTextContent("Measured outing");
  expect(within(rows[1]).getAllByRole("cell")[0]).toHaveTextContent("135 min210 min that week");
  expect(within(rows[1]).getAllByRole("cell")[1]).toHaveTextContent(`${opening} min${openingTotal} min that week`);
  expect(region()).toHaveTextContent("The full build to 210 minutes would not fit before this taper at that spacing.");
  expect(region()).toHaveTextContent("It cannot establish readiness to race or predict your finish.");
  expect(rows.at(-1)).toHaveTextContent(`${peak} min`);
  await user.click(view.getByText("See the outings that stay in place"));
  expect(view.getByRole("list", { name: "Unchanged outings and dates" })).toHaveTextContent(/Week 15 · Tue, Feb 2, 2027 · 55 min \/ Thu, Feb 4, 2027 · 30 min/);
  await user.click(view.getByText("Hold my familiar week"));
  expect(view.getByText("Tuesday 30 min · Thursday 35 min · Sunday 30 min")).toBeVisible();
  await user.click(view.getByText("Compare a later race date"));
  expect(view.getByText(new RegExp(`That adds ${extraWeeks} weeks`))).toBeVisible();
  expect(view.getByText(later, { exact: true })).toBeVisible();
  expect(view.getByText(/Your selected race remains/)).toHaveTextContent("Sun, Mar 14, 2027");
  expect(JSON.stringify(saved)).toBe(before);
});
