import { expect, type Page } from "@playwright/test";

export async function checkBeginnerJourney(page: Page) {
  const see = expect.configure({ timeout: 20_000 });
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  // Start on the runner's local day so today's planned outing can be logged through Track.
  const schedule = await page.evaluate(() => {
    const date = new Date();
    const formatter = new Intl.DateTimeFormat("en-US", { weekday: "long" });
    return [0, 2, 4].map(offset => {
      const outing = new Date(date);
      outing.setDate(outing.getDate() + offset);
      return {
        day: formatter.format(outing),
        date: [outing.getFullYear(), String(outing.getMonth() + 1).padStart(2, "0"), String(outing.getDate()).padStart(2, "0")].join("-"),
      };
    });
  });
  const [today, next] = schedule;
  await see(button("Race date (optional)")).toHaveAttribute("aria-expanded", "false");
  await page.getByRole("radio", { name: "My running has been inconsistent" }).check();
  await page.getByRole("spinbutton", { name: /current week/ }).fill("3");
  await page.getByRole("spinbutton", { name: /days per week/ }).fill("2");
  await page.getByRole("spinbutton", { name: /longest recent continuous/ }).fill("1");
  for (const {day} of schedule) {
    await page.getByRole("checkbox", { name: day.slice(0, 3), exact: true }).check();
  }
  await page.getByRole("combobox", { name: "Preferred long-run day" }).selectOption(today.day.toLowerCase());
  await button("Complete setup").click();
  await see(page.getByRole("dialog", { name: "Training Check" })).toBeVisible();
  const starter = page.getByRole("region", { name: "Learn to run" });
  await starter.getByText(/Edit starting point/).click();
  await see(starter.getByLabel("Which describes your recent running?")).toHaveValue("occasional_start");
  for (const {day} of schedule) await see(starter.getByRole("checkbox", { name: day, exact: true })).toBeChecked();
  await starter.getByLabel("Starting rhythm").selectOption("custom");
  await starter.getByLabel("Run interval (seconds)").fill("90");
  await starter.getByLabel("Walk interval (seconds)").fill("60");
  await starter.getByLabel(/Can you comfortably walk/).selectOption("yes");
  await starter.getByLabel(/Do you have unusual pain/).selectOption("clear");
  await button("Preview my first week").click();
  await see(starter.getByRole("region", { name: "Run/walk week preview" })).toContainText("15 min per outing");
  await button("Accept this week").click();

  await see(page.getByRole("dialog", {name: "Training Check"})).toHaveCount(0);
  const nextRun = page.getByRole("region", { name: "Walk/run", exact: true });
  await see(nextRun.locator("time")).toHaveAttribute("datetime", today.date);
  await see(nextRun).toContainText("15 min");
  await see(nextRun).toContainText(/90 seconds.*60 seconds/i);
  await button("View workout").click();
  const opened = page.getByRole("dialog", { name: "Walk/run" });
  await see(opened).toContainText(/90 seconds.*60 seconds/i);
  await opened.getByRole("button", { name: "Close" }).click();
  await see(page.locator('.plan-day[aria-current="date"]')).toContainText("Today");
  await see(page.getByRole("navigation", { name: "Training week navigation" })).toHaveCount(0);
  await page.reload();
  await see(nextRun.locator("time")).toHaveAttribute("datetime", today.date);
  await button("Plan").click();
  const scheduled = page.getByRole("list", { name: "Workouts for week 1" });
  await see(scheduled.getByRole("button")).toHaveCount(3);
  const plannedOuting = scheduled.getByRole("button").filter({has: page.locator('time[datetime="' + today.date + '"]')});
  await plannedOuting.click();
  const details = page.getByRole("dialog", {name: "Walk/run"});
  await see(details).toContainText(/90 seconds.*60 seconds/i);
  await see(details).toContainText("15 min");
  await details.getByRole("button", {name: "Close"}).click();

  await button("Track").click();
  await page.getByRole("link", { name: "Add shoes", exact: true }).click();
  await page.getByLabel("Shoe name", {exact: true}).fill("First running shoes");
  await button("Add shoe").click();
  await page.getByRole("link", { name: "Return to logging" }).click();
  const form = page.getByRole("form", {name: "Log a completed run"});
  const shoes = form.getByLabel("Running shoes");
  await see(shoes.getByRole("option", {name: /First running shoes/})).toBeAttached();
  await shoes.selectOption({index: 1});
  const workout = form.getByLabel("Planned workout");
  const label = today.date + ": Walk/run";
  await see(workout.getByRole("option", {name: label, exact: true})).toBeAttached();
  await workout.selectOption({label});
  const association = await workout.inputValue();
  expect(association).not.toBe("");
  await form.getByLabel("Run date").fill(today.date);
  await form.getByLabel("Distance (miles)", {exact: true}).fill("1");
  await form.getByLabel("Elapsed time minutes").fill("15");
  await form.getByLabel("Did pain or unusual symptoms affect this run?").selectOption("no");
  await form.getByRole("button", {name: "Log Run", exact: true}).click();
  await see(button("Edit run from " + today.date)).toBeVisible();

  await button("Home").click();
  await see(nextRun.locator("time")).toHaveAttribute("datetime", next.date);
  await button("Edit runner profile").click();
  await button("Race date (optional)").click();
  await see(page.getByRole("radio", {name: "No race date yet"})).toBeChecked();
  await page.getByRole("radio", {name: "I have a date"}).check();
  const race = String(Number(today.date.slice(0, 4)) + 1) + "-10-10";
  await page.getByLabel("Marathon date").fill(race);
  await button("Save changes").click();
  await see(page.getByRole("dialog")).toHaveCount(0);
  await page.reload();
  await see(nextRun.locator("time")).toHaveAttribute("datetime", next.date);
  await button("Edit runner profile").click();
  await see(page.getByLabel("Marathon date")).toHaveValue(race);
  await button("Close runner setup").click();
  await button("Plan").click();
  await see(scheduled.getByRole("button")).toHaveCount(3);
  await see(plannedOuting).toContainText("Completed");
  await plannedOuting.click();
  await see(details).toContainText(/90 seconds.*60 seconds/i);
  await details.getByRole("button", {name: "Close"}).click();
  await button("Track").click();
  await button("Edit run from " + today.date).click();
  const savedRun = page.getByRole("form", {name: "Edit run from " + today.date});
  await see(savedRun.getByLabel("Planned workout")).toHaveValue(association);
}
