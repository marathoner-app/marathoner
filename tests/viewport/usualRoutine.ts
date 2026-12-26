import { expect, type Page } from "@playwright/test";
import { installTrainingClock } from "./trainingClock";

export async function checkUsualRoutine(page: Page, count: 1 | 5) {
  const clock = await installTrainingClock(page);
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  const check = page.getByRole("dialog", { name: "Training Check" });
  const see = expect.configure({ timeout: 20_000 });
  const home = page.locator(".next-workout-summary time");
  const runs = count === 1 ? { Sunday: 3 } : { Tuesday: 2, Wednesday: 2, Thursday: 3, Saturday: 3, Sunday: 5 };
  try {
    await clock.set("2026-01-05");
    await page.getByRole("radio", { name: "I run consistently now" }).check();
    await page.getByRole("spinbutton", { name: /consecutive weeks/ }).fill("12");
    await page.getByRole("spinbutton", { name: /current week/ }).fill(count === 1 ? "3" : "15");
    await page.getByRole("spinbutton", { name: /days per week/ }).fill(String(count));
    await page.getByRole("spinbutton", { name: /longest recent continuous/ }).fill(String(runs.Sunday));
    for (const day of ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]) {
      await page.getByRole("checkbox", { name: day, exact: true }).check();
    }
    await page.getByLabel("Preferred long-run day").selectOption("sunday");
    await button("Complete setup").click();
    for (const [day, distance] of Object.entries(runs)) {
      await check.getByRole("spinbutton", { name: day + " distance" }).fill(String(distance));
    }
    const confirm = check.getByRole("checkbox", { name: /These are my usual runs/ });
    await see(button("Accept my usual week")).toBeDisabled();
    await confirm.check();
    await button("Accept my usual week").click();
    await see(home).toHaveAttribute("datetime", count === 1 ? "2026-01-11" : "2026-01-06");
    await clock.set("2026-01-11");
    await see(home).toHaveAttribute("datetime", "2026-01-11");
    await button("Review my week").click();
    await check.getByRole("radio", { name: "Unusually hard", exact: true }).check();
    await see(button("Repeat my week")).toHaveCount(0);
    await check.getByRole("radio", { name: "Comfortable", exact: true }).check();
    await confirm.check();
    await button("Repeat my week").click();
    const next = count === 1 ? "2026-01-18" : "2026-01-13";
    await see(home).toHaveAttribute("datetime", next);
    await page.reload();
    await see(home).toHaveAttribute("datetime", next);
    await page.clock.setFixedTime(new Date("2026-01-19T18:00:00Z"));
    await page.evaluate(() => window.dispatchEvent(new Event("focus")));
    await see(home).toHaveCount(0);
  } finally {
    await clock.close();
  }
}
