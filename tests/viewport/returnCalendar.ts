import { expect, type Page } from "@playwright/test";
import { acceptWeekWithDelayedCalendar } from "./acceptWeekWithDelayedCalendar";
import { installTrainingClock } from "./trainingClock";

export async function checkReturnCalendar(page: Page) {
  const clock = await installTrainingClock(page);
  const see = expect.configure({ timeout: 15_000 });
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  const homeDate = page.locator(".next-workout-summary time");
  const form = page.getByRole("form", { name: "Log a completed run" });
  const routine = page.getByRole("region", { name: "Return to running" });
  const preview = routine.getByRole("region", { name: "Return week preview" });
  async function log(date: string, minutes: number) {
    await form.getByLabel("Run date").fill(date);
    if (minutes === 18) await form.getByLabel("Planned workout").selectOption({ label: date + ": Walk/run" });
    await form.getByLabel("Distance (miles)", { exact: true }).fill("2");
    await form.getByLabel("Elapsed time minutes").fill(String(minutes));
    await form.getByLabel("Running shoes").selectOption({ index: 1 });
    if (minutes === 20) await form.getByLabel(/Perceived effort/).selectOption("harder_than_expected");
    await form.getByLabel("Did pain or unusual symptoms affect this run?").selectOption("no");
    await form.getByRole("button", { name: "Log Run" }).click();
    await see(button("Edit run from " + date)).toBeVisible();
  }
  try {
    await clock.set("2026-12-07");
    await page.getByRole("radio", { name: "I am returning after time away" }).check();
    await page.getByRole("spinbutton", { name: /current week/ }).fill("2");
    await page.getByRole("spinbutton", { name: /days per week/ }).fill("1");
    await page.getByRole("spinbutton", { name: /longest recent continuous/ }).fill("2");
    for (const day of ["Mon", "Wed", "Fri"]) await page.getByRole("checkbox", { name: day, exact: true }).check();
    await page.getByLabel("Preferred long-run day").selectOption("friday");
    await button("Complete setup").click();
    await see(routine).toContainText("log it in Track");
    await see(button("Accept this week")).toHaveCount(0);
    await button("Back to Home").click();
    await button("Track").click();
    await page.getByRole("link", { name: "Add shoes", exact: true }).click();
    await page.getByLabel("Shoe name", { exact: true }).fill("Everyday shoes");
    await button("Add shoe").click();
    await page.getByRole("link", { name: "Return to logging" }).click();
    await log("2026-12-07", 20);
    await button("Home").click();
    await button("Review my starting week").click();
    await routine.getByLabel("This matches my return to running").check();
    await see(routine.getByLabel(/First 20-minute run/).locator("option:checked")).toContainText("Monday, Dec 7");
    await see(routine.getByRole("checkbox", { checked: true })).toHaveCount(4);
    await routine.getByLabel("Shorter outing minutes").fill("18");
    await routine.getByLabel("How do you usually run?").selectOption("run_walk");
    await routine.getByLabel("Run interval (seconds)").fill("90");
    await routine.getByLabel("Walk interval (seconds)").fill("60");
    await routine.getByLabel(/Could you comfortably repeat/).selectOption("yes");
    await routine.getByLabel(/Any unusual pain/).selectOption("clear");
    await button("Preview my return week").click();
    await see(preview).toContainText("56 minutes this week");
    await button("Back to Home").click();
    await see(homeDate).toHaveCount(0);
    await button("Review my starting week").click();
    await see(preview).toContainText("Already completed");
    await acceptWeekWithDelayedCalendar(page, button("Accept this week"), "internalReturnWeek", "2026-12-09");
    await page.reload();
    await see(homeDate).toHaveAttribute("datetime", "2026-12-09");
    await button("Plan").click();
    const plan = page.locator(".plan-container");
    const outing = (date: string) => plan.getByRole("button").filter({ has: page.locator('time[datetime="' + date + '"]') });
    await see(outing("2026-12-07")).toContainText("Completed");
    await see(outing("2026-12-09")).toContainText("18 min");
    await button("Track").click();
    await button("Edit run from 2026-12-07").click();
    await see(page.getByRole("form", { name: "Edit run from 2026-12-07" }).getByLabel("Planned workout").locator("option:checked")).toContainText("2026-12-07");
    for (const date of ["2026-12-09", "2026-12-11"]) {
      await clock.set(date);
      await button("Track").click();
      await log(date, 18);
    }
    await button("Home").click();
    await button("Review my week").click();
    await see(routine.getByText("From Track · 18 min logged")).toHaveCount(2);
    for (const day of ["Wednesday", "Friday"]) await see(routine.getByLabel(new RegExp(day))).toHaveValue("completed");
    await routine.getByLabel(/How did the remaining/).selectOption("comfortable");
    await routine.getByLabel(/Any unusual pain/).selectOption("clear");
    await routine.getByLabel(/What would you like/).selectOption("build");
    await routine.getByLabel(/Could you comfortably repeat/).selectOption("yes");
    await button("Preview next week").click();
    await preview.getByText("See next week’s schedule").click();
    await see(preview).toContainText("60 minutes this week");
    await see(preview).toContainText("90 seconds running and 60 seconds walking");
    await button("Accept this week").click();
    await see(homeDate).toHaveAttribute("datetime", "2026-12-14");
    await page.reload();
    await see(homeDate).toHaveAttribute("datetime", "2026-12-14");
    await button("Plan").click();
    await plan.getByLabel("Training week", { exact: true }).selectOption("1");
    for (const day of ["07", "09", "11"]) await see(outing("2026-12-" + day)).toContainText("Completed");
  } finally {
    await clock.close();
  }
}
