import { expect, type Page } from "@playwright/test";
import { logOutings } from "./establishedWeekHandoff";
import { installTrainingClock } from "./trainingClock";

export async function checkOptionalFiveDayWeek(page: Page, setup: () => Promise<void>) {
  const see = expect.configure({ timeout: 15_000 });
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  const home = page.locator(".next-workout-summary");
  const options = page.getByText("Optional easy runs", { exact: true });
  const monday = page.getByLabel(/Monday, Jan 5/);
  const friday = page.getByLabel(/Friday, Jan 9/);
  const clock = await installTrainingClock(page);
  try {
    page.setDefaultTimeout(18000);
    await clock.set("2026-01-05");
    await setup();
    await options.click();
    await monday.check();
    await see(page.getByText("24 mi required · 26 mi with extras")).toBeVisible();
    await button("Back to Home").click();
    await page.reload();
    await button("Review my starting week").click();
    await button("Compare five days").click();
    await options.click();
    await see(monday).not.toBeChecked();
    await page.getByLabel(/How much of your weekly mileage/).selectOption("retain");
    await monday.check();
    await friday.check();
    await page.getByLabel(/Usual elapsed minutes/).fill("44");
    await page.getByLabel(/Monday limit in minutes/).fill("20");
    await see(page.getByText(/Monday needs about 22 minutes/)).toBeVisible();
    await page.getByLabel(/These five days/).check();
    await see(button("Accept my 30-mile week")).toBeDisabled();
    await page.getByLabel(/Monday limit in minutes/).fill("22");
    await page.getByLabel(/These five days/).check();
    await see(page.getByText("30 mi required · 34 mi with extras")).toBeVisible();
    await button("Accept my 30-mile week").click();
    await see(home.locator("time")).toHaveAttribute("datetime", "2026-01-06");
    await page.reload();
    await see(home).toContainText("Optional · Monday, January 5");
    await see(home).toContainText("Optional · Friday, January 9");
    await button("Plan").click();
    const plan = page.locator(".plan-container");
    await see(plan).toContainText("0 of 5 workouts complete");
    await see(plan.getByText("Optional easy run", { exact: true })).toHaveCount(2);
    await clock.set("2026-01-11");
    await button("Track").click();
    await page.getByRole("link", { name: "Add shoes", exact: true }).click();
    await page.getByLabel("Shoe name", {exact: true}).fill("Everyday shoes");
    await button("Add shoe").click();
    await page.getByRole("link", { name: "Return to logging" }).click();
    const form = page.getByRole("form", { name: "Log a completed run" });
    await see(form.getByLabel("Planned workout").locator("option").filter({ hasText: "Optional easy run" })).toHaveCount(2);
    await logOutings(page, "development-five-day", [2, 6, 4, 6, 2, 5, 9].map((miles, i) => ({
      date: "2026-01-" + String(5 + i).padStart(2, "0"), miles,
    })));
    await button("Plan").click();
    await see(plan).toContainText("5 of 5 workouts complete");
    await button("Home").click();
    await button("Review my week").click();
    const review = page.getByRole("region", { name: "Weekly Training Check" });
    await see(review).toContainText("5/5 prescribed runs completed");
    await see(review).toContainText("34 recorded miles");
    await see(review).toContainText("4 optional miles");
    await review.getByRole("group", { name: "How did the week feel?" }).getByRole("radio", { name: "Comfortable" }).check();
    await review.getByRole("group", { name: "Could you repeat these five days?" }).getByRole("radio", { name: "Yes" }).check();
    await options.click();
    await see(page.getByLabel(/Monday, Jan 12/)).not.toBeChecked();
    await page.getByLabel(/Friday, Jan 16/).check();
    await button("Preview next week").click();
    await see(review).toContainText("30 mi required · 32 mi with extras");
    await button("Repeat the 30-mile week").click();
    await see(home.locator("time")).toHaveAttribute("datetime", "2026-01-13");
    await page.reload();
    await see(home).toContainText("Optional · Friday, January 16");
    await see(home).not.toContainText("Optional · Monday");
    await button("Track").click();
    await button("Edit run from 2026-01-11").click();
    const edit = page.getByRole("form", { name: "Edit run from 2026-01-11" });
    await see(edit.getByLabel("Planned workout")).toHaveValue("development-five-day/outing-2026-01-11");
    if (process.env.TRAINING_TEST_BUILD) {
      // A runner may stay in base building. The second review must not reuse the opening activity.
      await clock.set("2026-01-18");
      await button("Track").click();
      await logOutings(page, "development-five-day", [13, 14, 15, 17, 18].map((day, i) => ({
        date: "2026-01-" + day, miles: [6, 4, 6, 5, 9][i],
      })));
      await button("Home").click();
      await button("Review my week").click();
      await see(review).toContainText("5/5 prescribed runs completed");
      await see(review).toContainText("30 recorded miles");
      await review.getByRole("group", { name: "How did the week feel?" }).getByRole("radio", { name: "Comfortable" }).check();
      await review.getByRole("group", { name: "Could you repeat these five days?" }).getByRole("radio", { name: "Yes" }).check();
      await button("Preview next week").click();
      await button("Repeat the 30-mile week").click();
      await see(home.locator("time")).toHaveAttribute("datetime", "2026-01-20");
      await page.reload();
      // A cached workout can render behind the startup screen before the live reads settle.
      await see(home).toBeVisible();
      await see(home.locator("time")).toHaveAttribute("datetime", "2026-01-20");
      await see(button("Track")).toBeVisible();
    }
  } finally {
    await clock.close();
  }
}
