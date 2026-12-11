import { acceptWeekWithDelayedCalendar } from "./acceptWeekWithDelayedCalendar";
import { expect, type Page } from "@playwright/test";
import { installTrainingClock } from "./trainingClock";

export async function checkTwoDayTravelWeek(page: Page) {
  const see = expect.configure({ timeout: 15_000 });
  const clock = await installTrainingClock(page);
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  const homeDate = page.locator(".next-workout-summary time");
  try {
    await clock.set("2026-11-03");
    await page.getByRole("radio", { name: "My running has been inconsistent" }).check();
    await page.getByRole("spinbutton", { name: /current week/ }).fill("4");
    await page.getByRole("spinbutton", { name: /days per week/ }).fill("2");
    await page.getByRole("spinbutton", { name: /longest recent continuous/ }).fill("1");
    for (const day of ["Tue", "Fri"]) await page.getByRole("checkbox", { name: day, exact: true }).check();
    await page.getByLabel("Preferred long-run day").selectOption("friday");
    await button("Complete setup").click();
    await see(page.getByRole("dialog")).toHaveCount(0);
    await button("Keep my two usual runs").click();
    const routine = page.getByRole("region", { name: "Two-day running routine" });
    await routine.getByLabel("First outing day").selectOption("tuesday");
    await routine.getByLabel("First outing minutes").fill("25");
    await routine.getByLabel("Second outing day").selectOption("friday");
    await routine.getByLabel("Second outing minutes").fill("25");
    await routine.getByLabel("When did these outings feel comfortable?").selectOption("current");
    await routine.getByLabel("How do you usually run?").selectOption("intervals");
    await routine.getByLabel("Run interval (seconds)").fill("180");
    await routine.getByLabel("Walk interval (seconds)").fill("60");
    await routine.getByLabel(/Could you comfortably repeat/).selectOption("yes");
    await routine.getByLabel(/Any unusual pain/).selectOption("clear");
    await button("Preview my week").click();
    const accept = button("Accept this week");
    await acceptWeekWithDelayedCalendar(page, accept, "internalTwoDayFoundation", "2026-11-03");
    await see(routine.getByRole("heading", { name: "Your saved two-run week" })).toBeVisible();
    await button("Track").click();
    await page.getByLabel("Shoe name", { exact: true }).fill("Everyday shoes");
    await button("Add shoe").click();
    const log = page.getByRole("form", { name: "Log a completed run" });
    await log.getByLabel("Run date").fill("2026-11-03");
    const scheduled = log.getByLabel("Planned workout");
    await scheduled.selectOption({ label: "2026-11-03: Walk/run" });
    const originalWorkout = await scheduled.inputValue();
    await log.getByLabel("Distance (miles)", { exact: true }).fill("2");
    await log.getByLabel("Elapsed time minutes").fill("25");
    await see(log.getByLabel("Running shoes").getByRole("option", { name: /Everyday shoes/ })).toBeAttached();
    await log.getByLabel("Running shoes").selectOption({ index: 1 });
    await log.getByLabel("Did pain or unusual symptoms affect this run?").selectOption("no");
    await log.getByRole("button", { name: "Log Run", exact: true }).click();
    await see(button("Edit run from 2026-11-03")).toBeVisible();

    await clock.set("2026-11-06");
    await see(homeDate).toHaveAttribute("datetime", "2026-11-06");
    await button("Training Check for my two-day week").click();
    await button("Check in on this week").click();
    await routine.getByLabel(/Tuesday, Nov 3/).selectOption("completed");
    // Friday was missed for travel. Report it here without creating a run in Track.
    await routine.getByLabel(/Friday, Nov 6/).selectOption({ label: "Missed this outing" });
    await routine.getByLabel(/Could you comfortably repeat/).selectOption("yes");
    await routine.getByLabel(/Any unusual pain/).selectOption("clear");
    await button("Preview next week").click();
    const preview = routine.getByRole("region", { name: "Two-run week preview" });
    await see(preview).toContainText("1 of 2 outings completed as planned");
    await see(preview).toContainText(/180 seconds running and 60 seconds walking/);
    await see(homeDate).toHaveAttribute("datetime", "2026-11-06");
    await acceptWeekWithDelayedCalendar(page, accept, "internalTwoDayFoundation", "2026-11-10");
    await page.reload();
    await see(homeDate).toHaveAttribute("datetime", "2026-11-10");
    await button("Training Check for my two-day week").click();
    await see(routine).toContainText("Last check-in · 1 of 2 outings completed as planned");
    await button("Plan").click();
    const plan = page.locator(".plan-container");
    const outing = (date: string) => plan.getByRole("button").filter({ has: page.locator('time[datetime="' + date + '"]') });
    await plan.getByLabel("Training week", { exact: true }).selectOption("1");
    await see(outing("2026-11-03")).toContainText("Completed");
    await see(outing("2026-11-06")).toContainText("Skipped");
    await plan.getByLabel("Training week", { exact: true }).selectOption("2");
    const nextWeek = plan.getByRole("list", { name: "Workouts for week 2" });
    await see(nextWeek.getByRole("button")).toHaveCount(2);
    for (const date of ["2026-11-10", "2026-11-13"]) await see(outing(date)).toContainText("25 min");
    await outing("2026-11-13").click();
    const details = page.getByRole("dialog", { name: "Walk/run" });
    await see(details).toContainText(/180 seconds running and 60 seconds walking/);
    await details.getByRole("button", { name: "Close" }).click();
    await button("Track").click();
    for (const date of ["2026-11-10", "2026-11-13"]) {
      await see(scheduled.getByRole("option", { name: date + ": Walk/run", exact: true })).toBeAttached();
    }
    await page.getByLabel("Find by date").fill("2026-11-06");
    await see(page.getByText("No runs logged on 2026-11-06.", { exact: true })).toBeVisible();
    await page.getByLabel("Find by date").fill("2026-11-03");
    await button("Edit run from 2026-11-03").click();
    await see(page.getByRole("form", { name: "Edit run from 2026-11-03" }).getByLabel("Planned workout")).toHaveValue(originalWorkout);
  } finally { await clock.close(); }
}
