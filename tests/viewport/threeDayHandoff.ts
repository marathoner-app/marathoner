import { expect, type Page } from "@playwright/test";
import { addDays } from "../../src/domain/training/rehearsalWeekCalendar";
import type { PersonalBase } from "../fixtures/personalThreeDayBase";
import { logOutings } from "./establishedWeekHandoff";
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
    // Create the profile before the fictional base block. Saving a default
    // shoe later must not set updatedAt earlier than the profile's createdAt.
    await clock.set("2025-03-05");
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

    const check = page.getByRole("region", { name: "Marathon Training Check" });
    const select = check.getByLabel("Which outing can’t you make?");
    const dialog = page.getByRole("dialog", { name: "Training Check" });
    await clock.set(start);
    await button("Review my week").click();
    await see(check.getByLabel(/Outcome for/)).toHaveCount(0);
    await see(check).toContainText("180 seconds running and 60 seconds walking");
    const thursday = addDays(start, 3);
    const friday = addDays(start, 4);
    await check.getByText("Adjust an upcoming date", { exact: true }).click();
    await select.selectOption(thursday);
    await see(button("Move this outing")).toBeDisabled();
    await button("Back to Home").click();
    await button("Review my week").click();
    await check.getByText("Adjust an upcoming date", { exact: true }).click();
    await see(select).toHaveValue("");
    await select.selectOption(thursday);
    await check.getByLabel(/I have time and feel recovered/).check();
    await button("Move this outing").click();
    await see(dialog).toBeHidden();
    await clock.set(friday);
    await see(home).toHaveAttribute("datetime", friday);
    await button("Plan").click();
    const planOuting = (date: string) => plan.getByRole("button").filter({ has: page.locator('time[datetime="' + date + '"]') });
    await see(planOuting(friday)).toBeVisible();
    await see(planOuting(thursday)).toHaveCount(0);
    await button("Track").click();
    await planned.selectOption({ label: friday + ": Walk/run" });
    await see(planned).toHaveValue("development-three-day-marathon/outing-" + thursday);
    if (source === "trainingFirstBaseWeek") {
      await page.getByRole("link", { name: "Add shoes", exact: true }).click();
      await page.getByLabel("Shoe name", { exact: true }).fill("Everyday shoes");
      await button("Add shoe").click();
      await page.getByRole("link", { name: "Return to logging" }).click();
      await logOutings(page, "development-three-day-marathon", [{ date: friday, originalDate: thursday, miles: 3 }]);
      await clock.set(addDays(start, 6));
      await button("Review my week").click();
      await see(check).toContainText("From Track · 33 min logged");
      const outcomes = check.getByRole("combobox", { name: /^Outcome for/ });
      for (let i = 0; i < 3; i++) await outcomes.nth(i).selectOption(i === 1 ? "changed_rhythm" : "comfortable");
      await check.getByRole("radio", { name: "No concerns" }).check();
      await button("Preview Training Check").click();
      await see(check).toContainText("Reported · 3 of 3 completed · 1 logged in Track");
      await button("Save weekly report").click();
      await see(check).toContainText("Weekly report saved");
      await see(button("Apply this change")).toHaveCount(0);
      await see(check).toContainText("Keep your run/walk intervals");
      await clock.set(addDays(start, 139));
      await button("Review my week").click();
      await see(check.getByRole("combobox", { name: "Training week", exact: true })).toHaveValue("20");
      for (let i = 0; i < 3; i++) await outcomes.nth(i).selectOption(i === 2 ? "finished" : "comfortable");
      await check.getByRole("radio", { name: "No concerns" }).check();
      await button("Preview Training Check").click();
      await see(check).toContainText("Walk breaks count in full");
      await see(check).toContainText("Reported · 3 of 3 completed · 0 logged in Track");
      await button("Save weekly report").click();
      await see(check).toContainText("Training block closed");
      await page.reload();
      await button("Plan").click();
      await see(trainingWeek.locator("option")).toHaveCount(20);
      await see(trainingWeek).toHaveValue("20");
      await see(plan).toContainText("0 of 3 logged in Track");
      await see(plan).toContainText("Reported finish");
      return;
    }
    await clock.set(addDays(start, 5));
    await button("Review my week").click();
    await check.getByText("Adjust an upcoming date", { exact: true }).click();
    await select.selectOption(addDays(start, 15));
    await button("Preview skipping this outing").click();
    await see(check).toContainText("140 to 110 minutes");
    await button("Confirm planned skip").click();
    await see(dialog).toBeHidden();
    await page.reload();
    await button("Plan").click();
    await trainingWeek.selectOption("3");
    await see(planOuting(addDays(start, 15))).toContainText("Planned skip");
    for (let week = 1; week <= 4; week++) {
      await clock.set(addDays(start, week * 7 - 1));
      await button("Review my week").click();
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
      if (week === 3) await see(check).toContainText("Planned skip");
      const count = week === 3 ? 2 : 3;
      await see(ratings).toHaveCount(count);
      for (let index = 0; index < count; index++) {
        await ratings.nth(index).selectOption(week === 3 ? "difficult" : "comfortable");
      }
      await check.getByRole("radio", { name: "No concerns" }).check();
      if (week === 4) await check.getByRole("group", { name: /Do you feel back/ }).getByRole("radio", { name: "Yes", exact: true }).check();
      await button("Preview Training Check").click();
      await button("Save weekly report").click();
      await see(check).toContainText("Weekly report saved");
      if (week === 3) {
        await see(check).toContainText("2 of 2 completed");
        await see(button("Apply this change")).toHaveCount(0);
      }
    }
    await see(page.getByRole("region", { name: "Weekly check result" })).toContainText(/Suggested\s*60 min/);
    await button("Change to 60 min").click();
    await see(page.getByText(/is now 60 min\.$/)).toBeVisible();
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
