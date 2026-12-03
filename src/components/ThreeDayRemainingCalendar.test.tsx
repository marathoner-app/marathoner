import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import type { ThreeDayCalendarAccount } from "../services/threeDayCalendarClient";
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

function approvedWeekNine() {
  return applyThreeDayCalendarCheck(checkIns(60, 8, true), {
    kind: "remaining", week: 8, targetDate: date("2026-12-27"), minutes: 75,
  }, date("2026-12-20"));
}

function comfortableWeek(saved: SavedThreeDayCalendar, week: number, recovered?: boolean) {
  const { workouts } = calendar.weeks[week - 1];
  return applyThreeDayCalendarCheck(saved, { kind: "report", report: {
    week, safety: "clear", results: workouts.map(({ date }) => ({ date, outcome: "comfortable" })),
    ...(recovered === undefined ? {} : { recovered }),
  } }, workouts.at(-1)!.date);
}
function panel(saved: SavedThreeDayCalendar, saveCheck = vi.fn<ThreeDayCalendarAccount["saveCheck"]>(), onSaved = vi.fn<(s: SavedThreeDayCalendar) => void>(), reload = vi.fn<() => void>(), today = date("2026-12-20")) {
  return <ThreeDayRemainingCalendar accepted={saved} state={replayThreeDayTraining(saved.input, saved.trainingChecks ?? [])}
    today={today} client={{ saveCheck }} onSaved={onSaved} reload={reload} />;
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

it.each([
  { proven: 60, choice: "Try 75 minutes", minutes: 75, total: 150 },
  { proven: 75, choice: "Repeat 75 minutes", minutes: 75, total: 150 },
])("saves only the explicitly chosen $choice from a confirmed $proven, then shows the receipt after reopening", async ({ proven, choice, minutes, total }) => {
  const accepted = checkIns(proven, 8, true);
  const onSaved = vi.fn<(saved: SavedThreeDayCalendar) => void>();
  let saved = accepted;
  const saveCheck = vi.fn<ThreeDayCalendarAccount["saveCheck"]>(async (_, action) => {
    saved = applyThreeDayCalendarCheck(accepted, action, date("2026-12-20"));
    return saved;
  });
  const user = userEvent.setup();
  const mounted = render(panel(accepted, saveCheck, onSaved));
  const review = () => within(region()).getByRole("button", { name: "Review next longer outing" });
  const reviewChoice = () => within(region()).getByRole("radio", { name: choice });
  await user.click(review());
  expect(screen.getByText(/Both other outings stay in place/)).toHaveTextContent("Tuesday 30 min · Thursday 45 min");
  expect(screen.getByText(/Both other outings stay in place/)).toHaveTextContent("stays a measured outing");
  expect(screen.getByRole("button", { name: "Save this outing" })).toBeDisabled();
  expect(reviewChoice()).toHaveAccessibleDescription(expect.stringContaining(`${total} minutes for week 9.`));
  await user.click(reviewChoice());
  await user.click(screen.getByRole("button", { name: "Cancel" }));
  expect(review()).toHaveFocus();
  expect(saveCheck).not.toHaveBeenCalled();
  await user.click(review());
  expect(reviewChoice()).not.toBeChecked();
  await user.click(reviewChoice());
  await user.dblClick(screen.getByRole("button", { name: "Save this outing" }));
  expect(saveCheck).toHaveBeenCalledTimes(1);
  expect(saveCheck).toHaveBeenCalledWith(accepted.revision, {
    kind: "remaining", week: 8, targetDate: "2026-12-27", minutes,
  }, expect.any(String));
  expect(onSaved).toHaveBeenCalledWith(saved);
  mounted.rerender(panel(saved, saveCheck, onSaved));
  expect(screen.getByRole("heading", { name: "Saved longer outing" })).toHaveFocus();
  mounted.unmount();
  render(panel(saved, saveCheck, onSaved));
  expect(region()).toHaveTextContent(`Sun, Dec 27, 2026 · ${minutes} minutes · Week 9 total ${total} minutes.`);
  expect(region()).toHaveTextContent("Your weekly report records what you actually completed.");
  expect(screen.queryByRole("button", { name: "Save this outing" })).toBeNull();
  expect(saveCheck).toHaveBeenCalledTimes(1);
});

it("requires reloading after an unconfirmed save and then shows the newer safety concern", async () => {
  const saved = checkIns(60, 8, true);
  const reload = vi.fn();
  const onSaved = vi.fn();
  const saveCheck = vi.fn<ThreeDayCalendarAccount["saveCheck"]>().mockRejectedValue(new Error("Stale revision"));
  const user = userEvent.setup();
  const mounted = render(panel(saved, saveCheck, onSaved, reload));
  await user.click(screen.getByRole("button", { name: "Review next longer outing" }));
  await user.click(screen.getByRole("radio", { name: "Try 75 minutes" }));
  await user.click(screen.getByRole("button", { name: "Save this outing" }));
  expect(await screen.findByRole("alert")).toHaveTextContent(/could not be confirmed/);
  expect(onSaved).not.toHaveBeenCalled();
  expect(screen.getByRole("button", { name: "Save this outing" })).toBeDisabled();
  await user.click(screen.getByRole("button", { name: "Reload saved calendar" }));
  expect(reload).toHaveBeenCalledTimes(1);
  const report = replayThreeDayTraining(saved.input, saved.trainingChecks).reports.find(r => r.week === 8)!;
  const latest = applyThreeDayCalendarCheck(saved, { kind: "report", report: { ...report, safety: "concern" } }, date("2026-12-20"));
  mounted.rerender(panel(latest, saveCheck));
  expect(region()).toHaveTextContent(/reported safety concern/);
  expect(screen.queryByRole("button", { name: "Review next longer outing" })).toBeNull();
  expect(saveCheck).toHaveBeenCalledTimes(1);
});

it("keeps a saved outing visible beside a later safety concern and offers no new change", () => {
  const today = date("2026-12-20");
  const saved = applyThreeDayCalendarCheck(checkIns(75, 8, true), {
    kind: "remaining", week: 8, targetDate: date("2026-12-27"), minutes: 95,
  }, today);
  const report = replayThreeDayTraining(saved.input, saved.trainingChecks).reports.find(r => r.week === 8)!;
  const corrected = applyThreeDayCalendarCheck(saved, { kind: "report", report: { ...report, safety: "concern" } }, today);
  render(panel(corrected));
  expect(region()).toHaveTextContent("Sun, Dec 27, 2026 · 95 minutes · Week 9 total 170 minutes.");
  expect(region()).toHaveTextContent(/reported safety concern/);
  expect(screen.queryByRole("button", { name: "Review next longer outing" })).toBeNull();
});

it("reopens the dated approval with the next original target flagged for review while recovery is unanswered", async () => {
  const saved = comfortableWeek(comfortableWeek(approvedWeekNine(), 9), 10);
  const saveCheck = vi.fn<ThreeDayCalendarAccount["saveCheck"]>();
  const user = userEvent.setup();
  render(panel(saved, saveCheck, undefined, undefined, date("2027-01-03")));
  const view = within(region());
  expect(view.getByRole("heading", { name: "Saved longer outing" })).toBeVisible();
  expect(region()).toHaveTextContent("Sun, Dec 27, 2026 · 75 minutes · Week 9 total 150 minutes.");
  expect(view.getByRole("heading", { name: "Next target to reassess" })).toBeVisible();
  expect(region()).toHaveTextContent("Week 11 · Sun, Jan 10, 2027 · 155 minutes in the original plan.");
  expect(region()).toHaveTextContent("Taper starts in 50 days (Mon, Feb 22, 2027)");
  expect(region()).toHaveTextContent("Your selected race date is in 70 days (Sun, Mar 14, 2027)");
  expect(view.queryByRole("table")).toBeNull();
  expect(view.queryByRole("button", { name: "Review next longer outing" })).toBeNull();
  await user.click(view.getByText("Hold my familiar week", { exact: true }));
  await user.click(view.getByText("Compare a later race date", { exact: true }));
  expect(view.getByText(/selected race date stays in place/)).toBeVisible();
  expect(saveCheck).not.toHaveBeenCalled();
});

it("closes the build once taper starts, including when a prior decision was missed", () => {
  const saved = approvedWeekNine();
  const view = render(panel(saved, undefined, undefined, undefined, date("2027-02-22")));
  expect(screen.getByRole("heading", { name: "No further build targets to change" })).toBeVisible();
  expect(region()).toHaveTextContent("Taper starts today (Mon, Feb 22, 2027)");
  expect(region()).toHaveTextContent("Do not add missed minutes to taper or race week.");
  expect(within(region()).queryByRole("button")).toBeNull();
  view.rerender(panel(saved, undefined, undefined, undefined, date("2027-03-15")));
  expect(region()).toHaveTextContent("Taper began 21 days ago");
  expect(region()).toHaveTextContent("Your selected race date was 1 day ago");
  expect(within(region()).queryByRole("radio")).toBeNull();
});

it("recalculates the remaining four dates from the actual week 9 pair without saving a projected week", async () => {
  const saved = comfortableWeek(comfortableWeek(approvedWeekNine(), 9), 10, true);
  const saveCheck = vi.fn<ThreeDayCalendarAccount["saveCheck"]>();
  const user = userEvent.setup();
  render(panel(saved, saveCheck, undefined, undefined, date("2027-01-03")));
  const view = within(region());
  expect(region()).toHaveTextContent("You reported 75 minutes comfortably on Sun, Dec 27, 2026.");
  expect(region()).toHaveTextContent("Your original target of 155 minutes is 80 minutes longer than the 75 you completed comfortably.");
  const rows = within(view.getByRole("table", { name: "Longer outings before taper" })).getAllByRole("row");
  expect(rows).toHaveLength(5);
  expect(rows[1]).toHaveTextContent("Sun, Jan 10, 2027");
  expect(rows[1]).toHaveTextContent("95 min175 min that week");
  expect(rows.at(-1)).toHaveTextContent("155 min");
  await user.click(view.getByText("Hold my familiar week"));
  expect(view.getByText("Tuesday 30 min · Thursday 40 min · Sunday 30 min")).toBeVisible();
  await user.click(view.getByText("Compare a later race date"));
  expect(view.getByText("Sun, Apr 25, 2027", { exact: true })).toBeVisible();
  await user.click(view.getByRole("button", { name: "Review next longer outing" }));
  expect(view.getByRole("radio", { name: "Repeat 75 minutes" })).toHaveAccessibleDescription(
    "155 minutes for week 11. Possible peak 135 minutes, 75 minutes below the original peak.");
  expect(view.getByRole("radio", { name: "Try 95 minutes" })).toHaveAccessibleDescription(
    "175 minutes for week 11. Possible peak 155 minutes, 55 minutes below the original peak.");
  expect(saveCheck).not.toHaveBeenCalled();
});

it("credits a difficult longer outing without presenting the next printed duration as an increase", () => {
  const workouts = calendar.weeks[8].workouts;
  const reported = applyThreeDayCalendarCheck(approvedWeekNine(), { kind: "report", report: {
    week: 9, safety: "clear", results: workouts.map(run => ({ date: run.date,
      outcome: run.role === "long" ? "difficult" : "comfortable" })),
  } }, date("2026-12-27"));
  render(panel(reported, undefined, undefined, undefined, date("2026-12-27")));
  expect(region()).toHaveTextContent("It counts toward completion.");
  expect(region()).toHaveTextContent("That target still needs review");
  expect(within(region()).queryByRole("table")).toBeNull();
  expect(within(region()).queryByRole("button", { name: "Review next longer outing" })).toBeNull();
});

it("saves only the final build choice, restores its receipt, and distinguishes the selected target from the reported outcome", async () => {
  let before = approvedWeekNine();
  for (const [week, minutes] of [[9, 95], [11, 115], [13, 135]]) {
    const recovered = comfortableWeek(comfortableWeek(before, week), week + 1, true);
    before = applyThreeDayCalendarCheck(recovered, {
      kind: "remaining", week: week + 1, targetDate: calendar.weeks[week + 1].workouts[2].date, minutes,
    }, calendar.weeks[week].workouts[2].date);
  }
  before = comfortableWeek(comfortableWeek(before, 15), 16, true);
  const today = date("2027-02-14");
  const onSaved = vi.fn<(s: SavedThreeDayCalendar) => void>();
  let saved = before;
  const saveCheck = vi.fn<ThreeDayCalendarAccount["saveCheck"]>(async (_, action) => {
    saved = applyThreeDayCalendarCheck(before, action, today);
    return saved;
  });
  const user = userEvent.setup();
  const mounted = render(panel(before, saveCheck, onSaved, undefined, today));
  await user.click(screen.getByRole("button", { name: "Review next longer outing" }));
  expect(screen.getByRole("radio", { name: "Repeat 135 minutes" })).toHaveAccessibleDescription(
    "220 minutes for week 17. Possible peak 135 minutes, 75 minutes below the original peak.");
  const next = screen.getByRole("radio", { name: "Try 155 minutes" });
  expect(next).toHaveAccessibleDescription("240 minutes for week 17. Possible peak 155 minutes, 55 minutes below the original peak.");
  await user.click(next);
  expect(saveCheck).not.toHaveBeenCalled();
  await user.dblClick(screen.getByRole("button", { name: "Save this outing" }));
  expect(saveCheck).toHaveBeenCalledTimes(1);
  expect(saveCheck).toHaveBeenCalledWith(before.revision, {
    kind: "remaining", week: 16, targetDate: "2027-02-21", minutes: 155,
  }, expect.any(String));
  mounted.rerender(panel(saved, saveCheck, onSaved, undefined, today));
  expect(screen.getByRole("heading", { name: "Saved longer outing" })).toHaveFocus();
  mounted.unmount();
  const reopened = render(panel(saved, saveCheck, onSaved, undefined, today));
  expect(region()).toHaveTextContent("Sun, Feb 21, 2027 · 155 minutes · Week 17 total 240 minutes.");
  expect(region()).toHaveTextContent("You have not reported the outcome of this outing.");
  expect(within(region()).queryByRole("button")).toBeNull();
  const when = date("2027-02-21");
  for (const [outcome, expected] of [
    ["comfortable", "You reported completing all 155 minutes comfortably."],
    ["difficult", "It felt unusually hard and counts as completed."],
    ["partial", "The actual minutes are unknown."],
    ["travel_miss", "You reported missing this outing for travel."],
  ] as const) {
    const reported = applyThreeDayCalendarCheck(saved, { kind: "report", report: {
      week: 17, safety: "clear", results: calendar.weeks[16].workouts.map(run => ({
        date: run.date, outcome: run.role === "long" ? outcome : "comfortable",
      })),
    } }, when);
    reopened.rerender(panel(reported, saveCheck, onSaved, undefined, when));
    expect(region()).toHaveTextContent(expected);
    expect(within(region()).queryByRole("button")).toBeNull();
  }
});
