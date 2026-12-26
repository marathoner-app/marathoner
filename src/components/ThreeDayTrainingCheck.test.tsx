import { TrainingCheckContext } from "./trainingCheckContext";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { createDateOnly } from "../domain/training/dates";
import { evaluateThreeDayCalendar, THREE_DAY_CALENDAR_VERSION } from "../domain/training/threeDayCalendar";
import { applyThreeDayCalendarCheck, type SavedThreeDayCalendar } from "../domain/training/threeDayCalendarAccount";
import type { ThreeDayTrainingAction, ThreeDayTrainingOutcome } from "../domain/training/threeDayTrainingCheck";
import type { ThreeDayCalendarAccount } from "../services/threeDayCalendarClient";
import ThreeDayCalendarTrainingEntry from "./ThreeDayCalendarTrainingEntry";

const date = createDateOnly;
const initial: SavedThreeDayCalendar = {
  revision: 1, version: THREE_DAY_CALENDAR_VERSION, acceptedOn: date("2026-12-20"),
  source: "firstBaseWeek", sourceRevision: 53, longerDate: date("2026-12-06"), lighterDate: date("2026-12-13"),
  mode: { kind: "run_walk", runSeconds: 180, walkSeconds: 60 }, input: {
    earliestStartDate: "2026-12-28", raceDate: "2027-05-16", fixedDay: "tuesday", growingDay: "thursday",
    longDay: "sunday", familiarLongMinutes: 30, ordinarySwapWeeks: [3, 5], dayLimitsMinutes: {}, cutoffMinutes: 360,
  },
};
const weeks = evaluateThreeDayCalendar(initial.input).weeks;
type SeedWeek = ThreeDayTrainingOutcome | {
  longOutcome: ThreeDayTrainingOutcome;
  recovered?: boolean;
  approved: Exclude<ThreeDayTrainingAction, { kind: "report" }>;
};
function practice(today: string, seed: readonly SeedWeek[] = []) {
  let current = initial;
  // The seed specifies the longer day's outcome. The two other outings were comfortable.
  for (const [i, entry] of seed.entries()) {
    const outcome = typeof entry === "string" ? entry : entry.longOutcome;
    const week = weeks[i];
    current = applyThreeDayCalendarCheck(current, { kind: "report", report: {
      week: week.week, safety: "clear", ...(typeof entry !== "string" && entry.recovered !== undefined && { recovered: entry.recovered }),
      results: week.workouts.map(run => ({
        date: run.date, outcome: run.role === "long" ? outcome : "comfortable",
      })),
    } }, week.workouts[2].date);
    if (typeof entry !== "string") current = applyThreeDayCalendarCheck(current, entry.approved, week.workouts[2].date);
  }
  const account = {
    loadCalendar: vi.fn<ThreeDayCalendarAccount["loadCalendar"]>(async () => current),
    saveCheck: vi.fn<ThreeDayCalendarAccount["saveCheck"]>(async (revision, action) => {
      if (revision !== current.revision) throw new Error("Stale revision");
      current = applyThreeDayCalendarCheck(current, action, date(today));
      return current;
    }),
    accept: vi.fn<ThreeDayCalendarAccount["accept"]>(), load: vi.fn<ThreeDayCalendarAccount["load"]>(),
  };
  return { view: <ThreeDayCalendarTrainingEntry today={date(today)} client={account} />, account };
}

const byButton = (name: string) => screen.getByRole("button", { name });
const applyButton = () => screen.queryByRole("button", { name: "Apply this change" });
const result = () => screen.getByRole("region", { name: "Weekly check result" });
async function report(user: ReturnType<typeof userEvent.setup>, longOutcome: ThreeDayTrainingOutcome) {
  const outings = await screen.findAllByRole("combobox", { name: /^Outcome for / });
  for (const [index, select] of outings.entries()) {
    await user.selectOptions(select, index === 2 ? longOutcome : "comfortable");
  }
  const quick = screen.queryByRole("radio", { name: "No concerns" });
  if (quick) await user.click(quick);
  else await user.selectOptions(screen.getByLabelText(/Any pain or unusual symptoms/), "clear");
  await user.click(byButton("Preview Training Check"));
}

describe("Training Check on the runner’s saved calendar", () => {
  it("keeps edited answers when revisiting a week and removes the old confirmation", async () => {
    const { view, account } = practice("2027-01-17", ["comfortable", "comfortable"]);
    Object.assign(account, { personal: true });
    render(<TrainingCheckContext.Provider value={{ days: [], linkedMinutes: new Map() }}>{view}</TrainingCheckContext.Provider>);
    const user = userEvent.setup();
    await report(user, "travel_miss");
    await user.click(byButton("Save weekly report"));
    await screen.findByText("Weekly report saved. Your schedule is unchanged.");
    await user.click(byButton("Edit answers"));
    const entries = () => screen.getAllByRole("combobox", { name: /^Outcome/ });
    expect(entries()[0]).toHaveFocus();
    await user.selectOptions(entries()[2], "comfortable");
    const week = screen.getByRole("combobox", { name: "Training week" });
    await user.selectOptions(week, "2");
    await user.selectOptions(week, "3");
    expect(entries()[2]).toHaveValue("comfortable");
    await user.click(byButton("Preview Training Check"));
    expect(screen.queryByText(/Weekly report saved/)).toBeNull();
    expect(byButton("Save weekly report")).toBeEnabled();
    expect(account.saveCheck).toHaveBeenCalledTimes(1);
  });

  it("lets the runner edit a compact preview and confirms the saved target without a conflicting recommendation", async () => {
    const { view, account } = practice("2027-01-17", ["comfortable", "comfortable"]);
    Object.assign(account, { personal: true });
    render(<TrainingCheckContext.Provider value={{ days: [], linkedMinutes: new Map() }}>{view}</TrainingCheckContext.Provider>);
    const user = userEvent.setup();
    await report(user, "travel_miss");
    expect(screen.queryByText(/Internal rehearsal/)).toBeNull();
    expect(screen.queryByRole("combobox", { name: /^Outcome/ })).toBeNull();
    await user.click(byButton("Edit answers"));
    expect(screen.getAllByRole("combobox", { name: /^Outcome/ })[2]).toHaveValue("travel_miss");
    await user.click(byButton("Preview Training Check"));
    await user.click(byButton("Save weekly report"));
    expect(account.saveCheck).toHaveBeenCalledTimes(1);
    await user.click(await screen.findByRole("button", { name: "Change to 60 min" }));
    expect(await screen.findByText(/Sun, Jan 31, 2027 is now 60 min/)).toBeVisible();
    expect(screen.queryByText(/No change is needed/)).toBeNull();
  });

  it("shows full credit for both opening weeks including the lighter Sunday and never counts an unknown outing as missed", async () => {
    const { view, account } = practice("2027-01-17", ["comfortable", "comfortable"]);
    render(view);
    const user = userEvent.setup();
    const selector = await screen.findByLabelText("Training week");
    for (const n of [1, 2]) {
      await user.selectOptions(selector, String(n));
      expect(result()).toHaveTextContent("3 of 3 required outings completed as planned. 0 unreported.");
      expect(applyButton()).toBeNull();
    }
    expect(screen.getByRole("combobox", { name: "Outcome for Sun, Jan 10, 2027" })).toHaveAccessibleDescription("30 min Familiar outing on your longer day");
    await user.selectOptions(selector, "3");
    expect(screen.getByRole("combobox", { name: "Outcome for Tue, Jan 12, 2027" })).toHaveAccessibleDescription("35 min Easy outing");
    await report(user, "unknown");
    expect(result()).toHaveTextContent("2 of 3 required outings completed as planned. 1 unreported.");
    expect(result()).toHaveTextContent(/fill them in later/);
    expect(applyButton()).toBeNull();
    expect(account.saveCheck).not.toHaveBeenCalled();
    expect(account.load).not.toHaveBeenCalled();
  });

  it("compares one future Sunday, saves reports separately, and reopens both the unchanged and the amended calendar", async () => {
    const { view, account } = practice("2027-01-17", ["comfortable", "comfortable"]);
    let mounted = render(view);
    const user = userEvent.setup();
    await report(user, "travel_miss");
    expect(result()).toHaveTextContent("2 of 3 required outings completed as planned. 0 unreported.");
    expect(result()).toHaveTextContent("Sun, Jan 24, 2027 stays at 30 minutes");
    expect(result()).toHaveTextContent("Week 5 · Sun, Jan 31, 2027");
    expect(result()).toHaveTextContent("Current target 95 min · Suggested repeat 60 min");
    expect(result()).toHaveTextContent("165 to 130 training minutes");
    expect(applyButton()).toBeNull();
    expect(account.saveCheck).not.toHaveBeenCalled();
    await user.dblClick(byButton("Save weekly report"));
    expect(await screen.findByText("Weekly report saved. Your schedule is unchanged.")).toBeVisible();
    expect(account.saveCheck).toHaveBeenCalledTimes(1);
    expect(account.saveCheck.mock.calls[0][1]).toMatchObject({ kind: "report", report: { week: 3 } });
    await user.click(byButton("Keep current schedule"));
    expect(applyButton()).toBeNull();
    expect(screen.getByText(/^Week 5 · Build ·/)).toHaveTextContent("165 training min");
    mounted.unmount();
    mounted = render(view);
    expect(await screen.findByRole("heading", { name: "Saved weekly report" })).toBeVisible();
    expect(screen.getByLabelText("Outcome for Sun, Jan 17, 2027")).toHaveValue("travel_miss");
    await user.click(byButton("Apply this change"));
    expect(await screen.findByText(/Change saved. Your calendar now shows/)).toBeVisible();
    expect(account.saveCheck.mock.calls[1][1]).toEqual({ kind: "repeat", week: 3, targetDate: "2027-01-31", minutes: 60 });
    mounted.unmount();
    render(view);
    expect(await screen.findByRole("list", { name: "Saved calendar changes" })).toHaveTextContent("Sun, Jan 31, 2027 · 60 min");
    const week5 = screen.getByText(/^Week 5 · Build ·/);
    expect(week5).toHaveTextContent("130 training min");
    await user.click(week5);
    const list = screen.getByRole("list", { name: "Week 5 outings" });
    expect(within(list).getAllByRole("listitem")[2]).toHaveTextContent(/Sun, Jan 31, 2027.*60 min/);
    expect(list).toHaveTextContent("Run 180 sec / walk 60 sec");
    expect(screen.getByText(/Your race is Sun, May 16, 2027/)).toBeVisible();
    expect(applyButton()).toBeNull();
    expect(account.accept).not.toHaveBeenCalled();
  });

  it("counts a completed hard outing and waits for comfortable recovery before offering the next longer-day repeat", async () => {
    const { view, account } = practice("2027-01-24", ["comfortable", "comfortable", "difficult"]);
    render(view);
    const user = userEvent.setup();
    const selector = await screen.findByLabelText("Training week");
    await user.selectOptions(selector, "3");
    expect(result()).toHaveTextContent("3 of 3 required outings completed as planned.");
    expect(result()).toHaveTextContent("Sun, Jan 24, 2027 stays at 30 minutes");
    expect(applyButton()).toBeNull();
    await user.selectOptions(selector, "4");
    expect(screen.getByLabelText(/Do you feel back to your usual running/)).toHaveValue("");
    await report(user, "comfortable");
    expect(result()).toHaveTextContent("3 of 3 required outings completed as planned.");
    expect(result()).not.toHaveTextContent("Suggested repeat");
    await user.selectOptions(screen.getByLabelText(/Do you feel back to your usual running/), "no");
    await user.click(byButton("Preview Training Check"));
    expect(result()).not.toHaveTextContent("Suggested repeat");
    await user.selectOptions(screen.getByLabelText(/Do you feel back to your usual running/), "yes");
    await user.click(byButton("Preview Training Check"));
    expect(result()).toHaveTextContent("Sun, Jan 17, 2027");
    expect(result()).toHaveTextContent("Current target 95 min · Suggested repeat 60 min");
    expect(applyButton()).toBeNull();
    expect(account.saveCheck).not.toHaveBeenCalled();
  });

  it.each([[60, 135], [75, 150]])("can replace 115 with an explicit %i-minute choice after the comfortable repeat and familiar week", async (minutes, total) => {
    const { view, account } = practice("2027-02-07", [
      "comfortable", "comfortable", { longOutcome: "travel_miss", approved: { kind: "repeat", week: 3, targetDate: date("2027-01-31"), minutes: 60 } },
      "comfortable", "comfortable",
    ]);
    let mounted = render(view);
    const user = userEvent.setup();
    await report(user, "comfortable");
    expect(screen.queryByRole("list", { name: "Compare longer outing options" })).toBeNull();
    await user.selectOptions(screen.getByLabelText(/Do you feel back to your usual running/), "yes");
    await user.click(byButton("Preview Training Check"));
    const comparison = screen.getByRole("list", { name: "Compare longer outing options" });
    expect(comparison).toHaveTextContent("Stay at 60 minutes · 135 training minutes");
    expect(comparison).toHaveTextContent("Try 75 minutes · 150 training minutes");
    expect(comparison).toHaveTextContent(/completed 60 minutes comfortably on Sun, Jan 31, 2027/);
    expect(comparison).toHaveTextContent(/target on Sun, Jan 17, 2027/);
    expect(result()).toHaveTextContent("The current target is 115 minutes.");
    expect(screen.queryByRole("button", { name: "Use 75 minutes" })).toBeNull();
    await user.click(byButton("Save weekly report"));
    await user.click(byButton("Keep current schedule"));
    expect(screen.getByText(/^Week 7 · Build ·/)).toHaveTextContent("190 training min");
    expect(account.saveCheck).toHaveBeenCalledTimes(1);
    mounted.unmount();
    mounted = render(view);
    await user.click(await screen.findByRole("button", { name: `Use ${minutes} minutes` }));
    expect(await screen.findByText(/Change saved. Your calendar now shows/)).toBeVisible();
    expect(account.saveCheck.mock.calls[1][1]).toEqual({ kind: "resume", week: 6, targetDate: "2027-02-14", minutes });
    mounted.unmount();
    render(view);
    const history = await screen.findByRole("list", { name: "Saved calendar changes" });
    expect(history).toHaveTextContent("Sun, Jan 31, 2027 · 60 min");
    expect(history).toHaveTextContent(`Sun, Feb 14, 2027 · ${minutes} min`);
    expect(screen.getByText(/^Week 7 · Build ·/)).toHaveTextContent(`${total} training min`);
    expect(screen.queryByRole("button", { name: "Use 75 minutes" })).toBeNull();
  });

  it("asks about recovery after the resumed longer week and reopens the runner's answer without changing week nine", async () => {
    const { view, account } = practice("2027-02-21", [
      "comfortable", "comfortable", { longOutcome: "travel_miss", approved: { kind: "repeat", week: 3, targetDate: date("2027-01-31"), minutes: 60 } },
      "comfortable", "comfortable", { longOutcome: "comfortable", recovered: true, approved: { kind: "resume", week: 6, targetDate: date("2027-02-14"), minutes: 75 } },
      "comfortable",
    ]);
    const mounted = render(view);
    const user = userEvent.setup();
    await report(user, "comfortable");
    const recovery = screen.getByLabelText(/Do you feel back to your usual running/);
    expect(recovery).toHaveValue("");
    await user.selectOptions(recovery, "no");
    await user.click(byButton("Preview Training Check"));
    expect(result()).toHaveTextContent("3 of 3 required outings completed");
    await user.click(byButton("Save weekly report"));
    expect(await screen.findByText("Weekly report saved. Your schedule is unchanged.")).toBeVisible();
    expect(account.saveCheck).toHaveBeenCalledTimes(1);
    mounted.unmount();
    render(view);
    expect(await screen.findByLabelText(/Do you feel back to your usual running/)).toHaveValue("no");
    expect(screen.getByText(/^Week 9 · Build ·/)).toHaveTextContent("210 training min");
  });

  it("accepts a safety concern early, leaves future outings unknown, and supports reloading after a failed save", async () => {
    const { view, account } = practice("2027-01-19", ["comfortable", "comfortable", "travel_miss"]);
    account.saveCheck.mockRejectedValueOnce(new Error("offline"));
    render(view);
    const user = userEvent.setup();
    const concern = await screen.findByLabelText(/Any pain or unusual symptoms/);
    expect(screen.getByLabelText("Outcome for Sun, Jan 24, 2027")).toBeDisabled();
    await user.selectOptions(concern, "concern");
    await user.click(byButton("Preview Training Check"));
    expect(result()).toHaveTextContent("0 of 3 required outings completed as planned. 3 unreported.");
    expect(result()).toHaveTextContent(/Pause running/);
    await user.click(byButton("Save weekly report"));
    expect(await screen.findByRole("alert")).toHaveTextContent(/could not be confirmed/);
    await user.click(byButton("Reload saved calendar"));
    expect(await screen.findByLabelText(/Any pain or unusual symptoms/)).toHaveValue("unknown");
    expect(screen.queryByRole("alert")).toBeNull();
    expect(applyButton()).toBeNull();
  });

  it("drops a stale suggestion after a newer safety report arrives on another device", async () => {
    const day = date("2027-01-26");
    const { view, account } = practice(day, ["comfortable", "comfortable", "travel_miss", "comfortable"]);
    const user = userEvent.setup();
    render(view);
    await user.selectOptions(await screen.findByLabelText("Training week"), "3");
    expect(applyButton()).toBeVisible();
    const snapshot = (await account.loadCalendar())!;
    const updated = applyThreeDayCalendarCheck(snapshot, { kind: "report", report: {
      week: 5, safety: "concern", results: weeks[4].workouts.map(({ date }) => ({ date, outcome: "unknown" })),
    } }, day);
    account.saveCheck.mockRejectedValueOnce(new Error("Stale revision"));
    account.loadCalendar.mockResolvedValueOnce(updated);
    await user.click(byButton("Apply this change"));
    expect(await screen.findByRole("alert")).toHaveTextContent(/could not be confirmed/);
    await user.click(byButton("Reload saved calendar"));
    await user.selectOptions(await screen.findByLabelText("Training week"), "3");
    expect(result()).toHaveTextContent(/safety concern in week 5/);
    expect(applyButton()).toBeNull();
    expect(screen.getByText(/^Week 5 · Build ·/)).toHaveTextContent("165 training min");
  });

  it("shows the saved plan before week one and gives a clear answer when no plan exists", async () => {
    const { view, account } = practice("2026-12-27");
    const { unmount } = render(view);
    expect(await screen.findByText(/first check-in opens in week 1/)).toHaveTextContent("Mon, Dec 28, 2026");
    expect(screen.queryByLabelText("Training week")).toBeNull();
    unmount();
    account.loadCalendar.mockResolvedValueOnce(null);
    render(view);
    expect(await screen.findByText(/once you accept a three-day marathon calendar/)).toBeVisible();
  });
});

it("credits changed walk breaks without treating them as following the prescription", async () => {
  const { view } = practice("2027-01-03");
  render(view);
  await report(userEvent.setup(), "changed_rhythm");
  expect(result()).toHaveTextContent("3 of 3 required outings completed.");
  expect(result()).toHaveTextContent("Keep your run/walk intervals");
  expect(applyButton()).toBeNull();
});

it.each(["finished", "partial", "missed"] as const)("closes the calendar after a %s race result and restores it", async outcome => {
  const { view, account } = practice("2027-05-16");
  const screenView = render(view);
  const user = userEvent.setup();
  await report(user, outcome);
  expect(result()).toHaveTextContent(outcome === "finished" ? "3 of 3" : "2 of 3");
  expect(result()).toHaveTextContent("No new plan starts.");
  await user.click(byButton("Save weekly report"));
  expect(await screen.findByText("Training block closed")).toBeVisible();
  screenView.unmount();
  render(view);
  expect(await screen.findByText("Training block closed")).toBeVisible();
  const raceAnswer = screen.getAllByRole("combobox", { name: /^Outcome for / })[2];
  expect(raceAnswer).toHaveValue(outcome);
  expect(raceAnswer).toBeDisabled();
  expect(screen.queryByRole("button", { name: "Save weekly report" })).toBeNull();
  expect(account.saveCheck).toHaveBeenCalledTimes(1);
});
