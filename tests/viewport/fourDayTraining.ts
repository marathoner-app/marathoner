import { expect, type Page } from "@playwright/test";
import { createDateOnly } from "../../src/domain/training/dates";
import { addDays } from "../../src/domain/training/rehearsalWeekCalendar";
import { logOutings } from "./establishedWeekHandoff";
import { installTrainingClock } from "./trainingClock";

async function completeFourDaySetup(page: Page, longDay: "saturday" | "sunday") {
  await page.getByRole("radio", { name: "I run consistently now" }).check();
  await page.getByRole("spinbutton", { name: /consecutive weeks/ }).fill("6");
  await page.getByRole("spinbutton", { name: /current week/ }).fill("32");
  await page.getByRole("spinbutton", { name: /days per week/ }).fill("4");
  await page.getByRole("spinbutton", { name: /longest recent continuous/ }).fill("14");
  for (const day of ["Tue", "Thu", "Sat", "Sun"]) {
    await page.getByRole("checkbox", { name: day, exact: true }).check();
  }
  await page.getByRole("combobox", { name: "Preferred long-run day" }).selectOption(longDay);
  await page.getByRole("button", { name: "Complete setup", exact: true }).click();
  return page.getByRole("region", { name: "Four-day training" });
}

export async function checkFourDayBase(page: Page) {
  const review = await completeFourDaySetup(page, "saturday");
  const see = expect.configure({ timeout: 15_000 });
  await see(review).toContainText("Your days need another pattern");
  await review.getByRole("button", { name: "Preview a base week" }).click();
  for (const [day, miles] of Object.entries({ Tuesday: 7, Thursday: 6, Saturday: 11, Sunday: 6 })) {
    await review.getByLabel(day + " miles").fill(String(miles));
  }
  await review.getByLabel("Move a mile to Saturday").selectOption("tuesday");
  await see(review).toContainText("30 miles before and after");
  await see(review.getByRole("listitem").filter({ hasText: "Saturday" })).toContainText("11 → 12 mi");
  await see(review.getByRole("listitem").filter({ hasText: "Tuesday" })).toContainText("7 → 6 mi");
  await review.getByRole("button", { name: "Accept this base week" }).click();
  await see(page.locator(".next-workout-summary")).toContainText("6 mi");
  await page.reload();
  await page.getByRole("button", { name: "Plan", exact: true }).click();
  await see(page.locator(".plan-container")).toContainText("Four-day base");
  await see(page.locator(".plan-container")).toContainText("12 mi");
}

export async function checkFourDayTraining(page: Page, priority: "longRun" | "weeklyMiles") {
  const see = expect.configure({ timeout: 15_000 });
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  const date = (offset: number) => addDays(createDateOnly("2026-01-05"), offset);
  const home = page.locator(".next-workout-summary time");
  const clock = await installTrainingClock(page);
  try {
    page.setDefaultTimeout(18000);
    await clock.set(date(0));
    const review = await completeFourDaySetup(page, "sunday");
    const history = review.getByRole("combobox", { name: /Sunday 20/ });
    await see(history).toHaveCount(4);
    for (const [i, result] of ["usual", "recovery", "usual", "building"].entries()) {
      await history.nth(i).selectOption(result);
    }
    await see(review).toContainText("Build a comfortable weekly long run first");
    await history.last().selectOption("usual");
    await button("Compare a marathon date").click();
    for (const day of ["Tuesday", "Thursday", "Saturday", "Sunday"]) {
      await review.getByLabel(day + " miles").fill(day === "Sunday" ? "14" : "6");
    }
    await review.getByLabel("Repeatable weekly miles").fill("35");
    await review.getByLabel(/Repeatable Sunday/).fill("14");
    await review.getByLabel(/Repeatable easy/).fill("7");
    await review.getByLabel(/These four days/).check();
    await review.getByLabel("Sunday race date").fill(date(139));
    await review.getByLabel(/Recent elapsed pace/).fill("10:00");
    await review.getByText(/Mark dates unavailable/).click();
    await review.getByLabel("Unavailable date").fill(date(36));
    await button("Add date").click();
    await button("Compare four-day plans").click();
    await see(review).toContainText("No compatible four-day opening");
    await see(review).toContainText(date(36));
    await see(button("Accept the 20-week plan")).toHaveCount(0);
    await button("Edit distances and dates").click();
    await button("Remove " + date(36)).click();
    await button("Compare four-day plans").click();
    await button("Review 30 miles with a 12-mile Sunday · similar shorter runs").click();
    await see(review.getByRole("table", { name: "Opening and busiest training weeks" })).toContainText("39 mi");
    await see(review).toContainText("longest training run is 20 mi");
    await review.getByLabel(/Priority when a week/).selectOption(priority);
    await button("Accept the 20-week plan").click();
    await see(home).toHaveAttribute("datetime", date(1));
    await clock.set(date(1));
    await button("Track").click();
    await page.getByRole("link", { name: "Add shoes", exact: true }).click();
    await page.getByLabel("Shoe name", {exact: true}).fill("Everyday shoes");
    await button("Add shoe").click();
    await page.getByRole("link", { name: "Return to logging" }).click();
    await logOutings(page, "development-four-day-marathon", [{ date: date(1), miles: 6 }]);
    await button("Home").click();
    await button("Review a schedule conflict").click();
    const preserve = priority === "weeklyMiles";
    await see(review).toContainText(preserve ? "Keep weekly mileage" : "Protect Sunday");
    await review.getByLabel("Week to check").selectOption("6");
    await review.getByLabel("Thursday time limit (minutes)").fill("60");
    await review.getByLabel(/I feel recovered/).check();
    await button("Preview this week’s change").click();
    const table = page.getByRole("table", { name: "Week 6 changes" });
    await see(table.locator("tfoot td")).toHaveText(["33 mi", "32 mi"]);
    await button("Keep current week").click();
    await review.getByLabel("Tuesday comfortable easy distance (miles)").fill("7");
    await review.getByLabel("Tuesday time limit (minutes)").fill("70");
    // With only 50 minutes on Thursday, the 6-mile Tuesday no longer fits a straight swap.
    if (!preserve) await review.getByLabel("Thursday time limit (minutes)").fill("50");
    await button("Preview this week’s change").click();
    const total = preserve ? "33 mi" : "31 mi";
    await see(table.locator("tfoot td")).toHaveText(["33 mi", total]);
    await button("Save this week’s change").click();
    await see(page.getByRole("dialog", {name: "Training Check"})).toHaveCount(0);
    await page.reload();
    await see(home).toHaveAttribute("datetime", date(3));
    await button("Plan").click();
    const week = page.getByLabel("Training week", { exact: true });
    await see(week.locator("option")).toHaveCount(20);
    await week.selectOption("6");
    await see(page.locator(".plan-container")).toContainText(total);
    const outing = (offset: number) => page.locator(".plan-container").getByRole("button")
      .filter({ has: page.locator('time[datetime="' + date(offset) + '"]') });
    await see(outing(36)).toContainText(preserve ? "7 mi" : "6 mi");
    await see(outing(38)).toContainText(preserve ? "6 mi" : "5 mi");
    await week.selectOption("7");
    await see(outing(43)).toContainText("6 mi");
    await see(outing(45)).toContainText("7 mi");
    await see(page.locator(".plan-container")).toContainText("34 mi");
    await button("Track").click();
    await button("Edit run from " + date(1)).click();
    await see(page.getByRole("form", { name: "Edit run from " + date(1) }).getByRole("combobox", { name: "Planned workout" })).toHaveValue("development-four-day-marathon/outing-" + date(1));
  } finally { await clock.close(); }
}
