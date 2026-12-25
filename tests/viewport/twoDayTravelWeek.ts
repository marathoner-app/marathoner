import { acceptWeekWithDelayedCalendar } from "./acceptWeekWithDelayedCalendar";
import { expect, type Page } from "@playwright/test";
import { installTrainingClock } from "./trainingClock";

export async function checkTwoDayTravelWeek(page: Page, shortened = false) {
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
    for (const day of ["Fri", "Sat"]) await page.getByRole("checkbox", { name: day, exact: true }).check();
    await page.getByLabel("Preferred long-run day").selectOption("friday");
    await button("Complete setup").click();
    await see(page.getByRole("dialog", { name: "Training Check" })).toBeVisible();
    const routine = page.getByRole("region", { name: "Two-day running routine" });
    await see(routine.getByLabel("First outing day")).toHaveValue("friday");
    await see(routine.getByLabel("Second outing day")).toHaveValue("saturday");
    await routine.getByLabel("First outing day").selectOption("tuesday");
    await routine.getByLabel("First outing minutes").fill("25");
    await routine.getByLabel("Second outing day").selectOption("friday");
    await routine.getByLabel("Second outing minutes").fill("25");
    await routine.getByLabel("When did these outings feel comfortable?").selectOption("current");
    await routine.getByLabel("How do you usually run?").selectOption("intervals");
    await routine.getByLabel("Run interval (seconds)").fill("180");
    await routine.getByLabel("Walk interval (seconds)").fill("60");
    await routine.getByRole("group", { name: /Could you comfortably repeat/ }).getByRole("radio", { name: "Yes" }).check();
    await routine.getByRole("group", { name: /Any unusual pain/ }).getByRole("radio", { name: "No", exact: true }).check();
    await button("Preview my week").click();
    const preview = routine.getByRole("region", { name: "Two-run week preview" });
    await see(preview).toContainText("50 minutes this week");
    await button("Back to Home").click();
    await see(homeDate).toHaveCount(0);
    await button("Review my starting week").click();
    await see(preview).toContainText("50 minutes this week");
    const accept = button("Accept this week");
    await acceptWeekWithDelayedCalendar(page, accept, "internalTwoDayFoundation", "2026-11-03", true);
    await see(page.getByRole("dialog", {name: "Training Check"})).toHaveCount(0);
    await button("Track").click();
    await page.getByRole("link", { name: "Add shoes", exact: true }).click();
    await page.getByLabel("Shoe name", { exact: true }).fill("Everyday shoes");
    await button("Add shoe").click();
    await page.getByRole("link", { name: "Return to logging" }).click();
    const log = page.getByRole("form", { name: "Log a completed run" });
    await log.getByLabel("Run date").fill("2026-11-03");
    const scheduled = log.getByLabel("Planned workout");
    await scheduled.selectOption({ label: "2026-11-03: Walk/run" });
    const originalWorkout = await scheduled.inputValue();
    await log.getByLabel("Distance (miles)", { exact: true }).fill("2");
    await log.getByLabel("Elapsed time minutes").fill(shortened ? "18" : "25");
    await see(log.getByLabel("Running shoes").getByRole("option", { name: /Everyday shoes/ })).toBeAttached();
    await log.getByLabel("Running shoes").selectOption({ index: 1 });
    await log.getByLabel("Did pain or unusual symptoms affect this run?").selectOption("no");
    await log.getByRole("button", { name: "Log Run", exact: true }).click();
    await see(button("Edit run from 2026-11-03")).toBeVisible();

    if (shortened) {
      const match = page.locator(".workout-review summary");
      await see(match).toContainText("18 of 25 min · Matched");
      await button("Shortened").click();
      await see(match).toContainText("18 of 25 min · Shortened");
    }
    await clock.set("2026-11-06");
    await see(homeDate).toHaveAttribute("datetime", "2026-11-06");
    await button("Review my week").click();
    if (shortened) {
      const summary = page.getByRole("region", { name: "Matched workouts" });
      await see(summary).toContainText("1 shortened, 1 no report");
      await see(routine).toContainText("Tuesday, Nov 3 · Shortened");
      await see(routine.getByLabel(/Tuesday, Nov 3/)).toHaveCount(0);
      await see(routine.getByLabel(/Friday, Nov 6/)).toHaveValue("");
      await summary.locator("summary").click();
      await button("As planned").click();
      const corrected = routine.getByRole("combobox", { name: /Tuesday, Nov 3/ });
      await see(corrected).toHaveValue("completed");
      await see(corrected.locator("option:checked")).toHaveText("Completed as planned");
      await see(routine.getByLabel(/Friday, Nov 6/)).toHaveValue("");
      await page.reload();
      await button("Plan").click();
      await see(page.locator(".plan-container")).toContainText("18 of 25 min");
      await see(page.locator(".plan-container")).toContainText("As planned");
      return;
    }
    await see(routine.getByText(/Tuesday, Nov 3 · 25 min logged/)).toBeVisible();
    await see(routine.getByLabel(/Tuesday, Nov 3/)).toHaveValue("completed");
    await see(routine.getByLabel(/Friday, Nov 6/)).toHaveValue("");
    // Friday was missed for travel. Report it here without creating a run in Track.
    await routine.getByLabel(/Friday, Nov 6/).selectOption({ label: "Missed this outing" });
    await routine.getByRole("group", { name: /Could you comfortably repeat/ }).getByRole("radio", { name: "Yes" }).check();
    await routine.getByRole("group", { name: /Any unusual pain/ }).getByRole("radio", { name: "No", exact: true }).check();
    await page.setViewportSize({width: 320, height: 700});
    const largeText = await page.addStyleTag({content: "html { font-size: 200% !important }"});
    const dialog = page.getByRole("dialog", {name: "Training Check"});
    await see(dialog).toBeVisible();
    expect(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    await largeText.evaluate(el => el.remove());
    await page.keyboard.press("Escape");
    await see(button("Review my week")).toBeFocused();
    await button("Review my week").click();
    await see(routine.getByLabel(/Friday, Nov 6/)).toHaveValue("skipped");
    await button("Preview next week").click();
    await see(preview.getByText("Same days and minutes next week.")).toBeVisible();
    await preview.getByText("See next week’s schedule").click();
    await see(preview).toContainText("1 of 2 outings completed.");
    await see(preview).toContainText(/180 seconds running and 60 seconds walking/);
    await see(homeDate).toHaveAttribute("datetime", "2026-11-06");
    await acceptWeekWithDelayedCalendar(page, button("Accept next week"), "internalTwoDayFoundation", "2026-11-10");
    await page.reload();
    await see(homeDate).toHaveAttribute("datetime", "2026-11-10");
    await see(button("Review my week")).toHaveCount(0);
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
