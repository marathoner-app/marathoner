import { expect, type Page } from "@playwright/test";
import { addDays } from "../../src/domain/training/rehearsalWeekCalendar";
import type { PersonalBase } from "../fixtures/personalThreeDayBase";
import { installTrainingClock } from "./trainingClock";

export async function checkMarathonHandoff(page: Page, email: string, source: PersonalBase) {
  page.setDefaultTimeout(25000);
  const clock = await installTrainingClock(page);
  const see = expect.configure({ timeout: 15_000 });
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  const home = page.locator(".next-workout-summary time");
  const plan = page.locator(".plan-container");
  const trainingWeek = plan.getByLabel("Training week", { exact: true });
  try {
    await page.getByRole("radio", { name: source === "trainingReturnWeek" ?
      "I am returning after time away" : "My running has been inconsistent" }).check();
    await page.getByRole("spinbutton", { name: /current week/ }).fill("6");
    await page.getByRole("spinbutton", { name: /days per week/ }).fill("3");
    await page.getByRole("spinbutton", { name: /longest recent continuous/ }).fill("3");
    for (const day of ["Tue", "Thu", "Sun"]) await page.getByRole("checkbox", { name: day, exact: true }).check();
    await page.getByLabel("Preferred long-run day").selectOption("sunday");
    await button("Complete setup").click();
    await button("Back to Home").click();
    const { today, start, race } = await clock.prepareBase(email, source);
    await clock.set(today);
    await button("Review my week").click();
    const goal = page.getByRole("region", { name: "Future plan goal" });
    await button("Set a future marathon goal").click();
    await button("Save future goal").click();
    await see(goal).toContainText("Goal saved");
    await see(goal).toContainText("Saturday isn’t available");
    expect(await goal.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    await button("Compare a marathon date").click();
    const accept = button("Accept this full schedule");
    await page.getByLabel("Compare a race date", { exact: false }).fill(race);
    await page.getByLabel(/Sunday training limit/).fill("180");
    await see(page.getByRole("list", { name: "Calendar conflicts" })).toContainText("210");
    await see(accept).toHaveCount(0);
    await button("Back to Home").click();
    await button("Plan").click();
    await see(plan).toContainText("Base building");
    await page.reload();
    await button("Review my week").click();
    await see(goal).toContainText("Four days a week");
    await see(page.getByLabel("Three-day opening")).toContainText("Sunday 60 min");
    await button("Edit future goal").click();
    await goal.getByRole("combobox").selectOption("five");
    await button("Save future goal").click();
    await see(goal).toContainText("Five days a week");
    await button("Compare a marathon date").click();
    await page.getByLabel(/Compare a race date/).fill(race);
    await page.getByLabel(/Course cutoff/).fill("360");
    await accept.click();
    const first = addDays(start, 1);
    await see(home).toHaveAttribute("datetime", first);
    await page.reload();
    await see(home).toHaveAttribute("datetime", first);
    await button("Plan").click();
    await see(plan).toContainText("Three-day marathon");
    await see(trainingWeek.locator("option")).toHaveCount(20);
    await trainingWeek.selectOption("20");
    await see(plan.getByRole("button", { name: /Race run/ }).locator('time[datetime="' + race + '"]')).toBeVisible();
    await button("Track").click();
    const planned = page.getByRole("combobox", { name: "Planned workout", exact: true });
    await planned.selectOption({ label: first + ": Walk/run" });
    await see(planned).toHaveValue("development-three-day-marathon/outing-" + first);

    if (source !== "trainingReturnWeek") return;
    for (let week = 1; week <= 4; week++) {
      await clock.set(addDays(start, week * 7 - 1));
      await button("Review my week").click();
      const check = page.getByRole("region", { name: "Marathon Training Check" });
      await see(check.getByRole("combobox", { name: "Training week", exact: true })).toHaveValue(String(week));
      if (week === 1) {
        await see(home).toHaveAttribute("datetime", addDays(start, 6));
        await see(goal).toContainText("Five days a week");
        await button("Edit future goal").click();
        await button("Clear future goal").click();
        await see(goal).toContainText("Goal cleared");
        await page.reload();
        await see(home).toHaveAttribute("datetime", addDays(start, 6));
        await button("Review my week").click();
        await see(button("Set a future marathon goal")).toBeVisible();
      }
      const ratings = check.getByRole("combobox", { name: /^Outcome for/ });
      for (let index = 0; index < 3; index++) {
        await ratings.nth(index).selectOption(week === 3 && index === 2 ? "difficult" : "comfortable");
      }
      await check.getByLabel(/Any pain/).selectOption("clear");
      if (week === 4) await check.getByLabel(/Do you feel back/).selectOption("yes");
      await button("Preview Training Check").click();
      await button("Save weekly report").click();
      await see(check).toContainText("Weekly report saved");
      if (week === 3) await see(button("Apply this change")).toHaveCount(0);
    }
    await see(page.getByRole("region", { name: "Weekly check result" })).toContainText("Suggested repeat 60 min");
    await button("Apply this change").click();
    await see(page.getByRole("dialog", { name: "Training Check" })).toBeHidden();
    await see(home).toHaveAttribute("datetime", addDays(start, 27));
    await page.reload();
    await button("Plan").click();
    await trainingWeek.selectOption("5");
    const sunday = plan.getByRole("button").filter({ has: page.locator('time[datetime="' + addDays(start, 34) + '"]') });
    await see(sunday).toHaveAccessibleName(/1 hr|60 min/);
  } finally {
    await clock.close();
  }
}
