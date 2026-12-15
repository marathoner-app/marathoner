import { expect, type Page } from "@playwright/test";
import { addDays } from "../../src/domain/training/rehearsalWeekCalendar";
import { createDateOnly } from "../../src/domain/training/dates";
import { installTrainingClock } from "./trainingClock";
import { logOutings } from "./establishedWeekHandoff";

export async function checkSevenDayWeek(page: Page, setup: () => Promise<void>, realClock: boolean) {
  const see = expect.configure({ timeout: 15_000 });
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  const clock = realClock ? null : await installTrainingClock(page);
  const home = page.locator(".next-workout-summary");
  const schedule = page.getByRole("table", { name: "Seven-day schedule" });
  try {
    await clock?.set("2026-01-05");
    await setup();
    await see(schedule).toBeVisible();
    await see(page.getByText(/longest recent run was 16 miles/)).toBeVisible();
    await see(schedule.locator("tbody tr td:last-child")).toHaveText(["3", "4", "3", "4", "3", "4", "9"]);
    await see(schedule).toContainText("30 mi");
    expect(await schedule.evaluate(t => t.getBoundingClientRect().right <= innerWidth)).toBe(true);
    const monday = createDateOnly((await schedule.locator("time").first().getAttribute("datetime"))!);
    if (clock) {
      await page.getByLabel(/How do you feel running/).selectOption("comfortable");
      await button("Compare five days").click();
      await see(page.locator('table[aria-label="Seven-day schedule"]')).toHaveCount(0);
      await see(page.getByRole("table", { name: "Your five-day starting schedule" })).toContainText("24 mi");
      await button("Back to seven days").click();
      await see(page.getByLabel(/How do you feel running/)).toHaveValue("comfortable");
      await button("Back to Home").click();
      await page.reload();
      await button("Review my starting week").click();
      await page.getByText("Check time limits", { exact: true }).click();
      await page.getByLabel(/Elapsed pace in minutes per mile/).fill("11");
      await page.getByLabel("Monday limit (min)").fill("30");
      await see(page.getByText(/Monday needs about 33 minutes/)).toBeVisible();
      await see(button("Accept my seven-day week")).toHaveCount(0);
      await page.getByLabel("Monday limit (min)").fill("35");
    }
    await page.getByLabel(/How do you feel running/).selectOption("comfortable");
    await page.getByLabel(/I’ve run 30 miles/).check();
    await button("Accept my seven-day week").click();
    await see(home.locator("time")).toHaveAttribute("datetime", monday);
    await page.reload();
    await see(home.locator("time")).toHaveAttribute("datetime", monday);
    await see(home).toContainText("3 mi");
    await button("Plan").click();
    await see(page.locator(".plan-container")).toContainText("Seven-day maintenance");
    if (!clock) return;
    await clock.set(addDays(monday, 6));
    await button("Track").click();
    await page.getByRole("link", { name: "Add shoes", exact: true }).click();
    await page.getByLabel("Shoe name", { exact: true }).fill("Everyday shoes");
    await button("Add shoe").click();
    await page.getByRole("link", { name: "Return to logging" }).click();
    await logOutings(page, "development-seven-day", [3, 4, 3, 4, 3, 4, 9].map((miles, i) => ({ date: addDays(monday, i), miles })));
    await button("Home").click();
    await button("Review my week").click();
    await see(page.getByText("7/7 runs completed · 30 mi recorded")).toBeVisible();
    await page.getByLabel(/How did you recover/).selectOption("hard");
    await see(button("Accept another seven days")).toHaveCount(0);
    await page.getByLabel(/How did you recover/).selectOption("comfortable");
    await page.getByLabel(/These dates and distances/).check();
    await button("Accept another seven days").click();
    await see(home.locator("time")).toHaveAttribute("datetime", addDays(monday, 7));
    await page.reload();
    await see(home.locator("time")).toHaveAttribute("datetime", addDays(monday, 7));
  } finally {
    await clock?.close();
  }
}
