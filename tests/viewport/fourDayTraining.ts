import { expect, type Page } from "@playwright/test";
import { createDateOnly } from "../../src/domain/training/dates";
import { addDays } from "../../src/domain/training/rehearsalWeekCalendar";
import { logOutings } from "./establishedWeekHandoff";
import { installTrainingClock } from "./trainingClock";

async function completeFourDaySetup(page: Page, longDay: "saturday" | "sunday", tryFive = false, thirty = tryFive) {
  await page.getByRole("radio", { name: "I run consistently now" }).check();
  await page.getByRole("spinbutton", { name: /consecutive weeks/ }).fill("6");
  await page.getByRole("spinbutton", { name: /current week/ }).fill(thirty ? "30" : "32");
  await page.getByRole("spinbutton", { name: /days per week/ }).fill("4");
  await page.getByRole("spinbutton", { name: /longest recent continuous/ }).fill(thirty ? "12" : "14");
  for (const day of ["Tue", "Thu", "Sat", "Sun"]) {
    await page.getByRole("checkbox", { name: day, exact: true }).check();
  }
  if (tryFive) await page.getByRole("checkbox", { name: "Wed", exact: true }).check();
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
    if (priority === "longRun") {
      await history.nth(1).selectOption("usual");
      await history.nth(2).selectOption("travel");
      await see(review).toContainText("two comfortable usual long runs");
      await see(button("Compare a marathon date")).toHaveCount(0);
      await history.nth(2).selectOption("recovery");
      for (const [i, miles] of [30, 32, 26, 32].entries()) {
        const row = review.locator("details").filter({ hasText: "Weekly total" }).nth(i);
        await row.locator("summary").click();
        await row.getByLabel(/Weekly total/).fill(String(miles));
        await row.getByLabel(/Sunday distance/).fill(i === 2 ? "8" : "14");
      }
    }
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
    await button("Compare marathon plans").click();
    await see(review).toContainText("No compatible four-day opening");
    await see(review).toContainText(date(36));
    await see(button("Accept the 20-week plan")).toHaveCount(0);
    await button("Edit distances and dates").click();
    await button("Remove " + date(36)).click();
    await button("Compare marathon plans").click();
    if (priority === "longRun") {
      const higher = button("Review 35 miles with a 14-mile Sunday · similar shorter runs");
      await see(higher).toHaveCount(0);
      await button("I can repeat 35 miles (7/7/7/14)").click();
      await see(higher).toBeVisible();
    }
    await button("Review 30 miles with a 12-mile Sunday · similar shorter runs").click();
    await see(review.getByRole("table", { name: "Opening and busiest training weeks" })).toContainText("39 mi");
    await see(review).toContainText("longest training run is 20 mi");
    await review.getByLabel(/Priority when a week/).selectOption(priority);
    await button("Accept the 20-week plan").click();
    await see(home).toHaveAttribute("datetime", date(1));
    const preserve = priority === "weeklyMiles";
    const firstRun = preserve ? date(2) : date(3);
    await button("Review my week").click();
    await review.getByLabel("What changed?").selectOption("away");
    const conflict = review.getByLabel("Which run can’t you make?");
    await conflict.selectOption(date(3));
    await see(review).toContainText("Friday, Saturday and Sunday in a row");
    await see(button("Move this run")).toHaveCount(0);
    await conflict.selectOption(date(1));
    await see(button("Move this run")).toBeDisabled();
    await see(review).toContainText("Your week stays at 30 mi");
    await button("Keep my schedule").click();
    await page.reload();
    await see(home).toHaveAttribute("datetime", date(1));
    await button("Review my week").click();
    await review.getByLabel("What changed?").selectOption("away");
    await conflict.selectOption(date(1));
    if (preserve) {
      await review.getByLabel(/I have time/).check();
      await see(review.getByRole("region", { name: "Future plan goal" })).toHaveCount(0);
      expect(await review.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
      await button("Move this run").click();
    } else {
      await button("Preview skipping this run").click();
      await see(review).toContainText("30 → 24 mi");
      await button("Confirm planned skip").click();
    }
    await see(home).toHaveAttribute("datetime", firstRun);
    await page.reload();
    await see(home).toHaveAttribute("datetime", firstRun);
    await clock.set(firstRun);
    await button("Track").click();
    await page.getByRole("link", { name: "Add shoes", exact: true }).click();
    await page.getByLabel("Shoe name", {exact: true}).fill("Everyday shoes");
    await button("Add shoe").click();
    await page.getByRole("link", { name: "Return to logging" }).click();
    const planned = page.getByRole("combobox", { name: "Planned workout", exact: true });
    const tuesday = planned.locator('option[value$="/outing-' + date(1) + '"]');
    if (preserve) await see(tuesday).toContainText(firstRun);
    else await see(tuesday).toHaveCount(0);
    await logOutings(page, "development-four-day-marathon", [{ date: firstRun, originalDate: preserve ? date(1) : firstRun, miles: 6 }]);
    await button("Home").click();
    await button("Review my week").click();
    await see(review).toContainText(preserve ? "Keep weekly mileage" : "Protect Sunday");
    await review.getByLabel("Week to check").selectOption("6");
    await review.locator(".check-day summary").filter({ hasText: /^Thu,/ }).click();
    await review.getByLabel("Thursday time limit (minutes)").fill("60");
    await review.getByLabel(/I feel recovered/).check();
    await button("Preview this week’s change").click();
    const table = page.getByRole("table", { name: "Week 6 changes" });
    await see(table.locator("tfoot td")).toHaveText(["33 mi", "32 mi"]);
    await button("Keep current week").click();
    await review.locator(".check-day summary").filter({ hasText: /^Tue,/ }).click();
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
    await see(home).toHaveAttribute("datetime", preserve ? date(3) : date(5));
    await button("Plan").click();
    const week = page.getByLabel("Training week", { exact: true });
    await see(week.locator("option")).toHaveCount(20);
    await week.selectOption("1");
    const plan = page.locator(".plan-container");
    await see(plan).toContainText(preserve ? "1 of 4 workouts complete" : "1 of 3 workouts complete");
    await see(plan).toContainText(preserve ? "30 mi" : "24 mi");
    if (preserve) await see(plan.locator('time[datetime="' + date(1) + '"]')).toHaveCount(0);
    else await see(plan).toContainText("Planned skip");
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
    await button("Edit run from " + firstRun).click();
    await see(page.getByRole("form", { name: "Edit run from " + firstRun }).getByRole("combobox", { name: "Planned workout" })).toHaveValue("development-four-day-marathon/outing-" + (preserve ? date(1) : firstRun));
  } finally { await clock.close(); }
}

async function prepareSplit(page: Page, raceDate: string, tryFive = true) {
  const entry = await completeFourDaySetup(page, "sunday", tryFive, true);
  const history = entry.getByRole("combobox", { name: /Sunday 20/ });
  for (const [i, answer] of ["usual", "recovery", "usual", "usual"].entries()) {
    await history.nth(i).selectOption(answer);
  }
  await entry.getByRole("button", { name: "Compare a marathon date" }).click();
  for (const day of ["Tuesday", "Thursday", "Saturday", "Sunday"]) {
    await entry.getByLabel(day + " miles").fill(day === "Sunday" ? "12" : "6");
  }
  await entry.getByLabel(/Repeatable Sunday/).fill("12");
  await entry.getByLabel(/Repeatable easy/).fill("6");
  await entry.getByLabel(/These four days/).check();
  await entry.getByLabel("Sunday race date").fill(raceDate);
  await entry.getByLabel(/Recent elapsed pace/).fill("10:00");
  return entry;
}

// Exercise the actual callable as well as the controlled-clock walkthrough below.
export async function checkSplitCallable(page: Page) {
  const now = new Date();
  const firstMonday = addDays(createDateOnly(now.toISOString().slice(0, 10)), 8 - now.getUTCDay());
  const entry = await prepareSplit(page, addDays(firstMonday, 139));
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  await button("Compare marathon plans").click();
  await button("Review five days").click();
  await entry.getByLabel(/Running Tuesday through/).check();
  await entry.getByLabel(/available on race day/).check();
  await button("Accept the five-day plan").click();
  const home = page.locator(".next-workout-summary time");
  await expect(home).toHaveAttribute("datetime", addDays(firstMonday, 1), { timeout: 30_000 });
  await page.reload();
  await expect(home).toHaveAttribute("datetime", addDays(firstMonday, 1), { timeout: 15_000 });
}

export async function checkFifthDay(page: Page, late = false, easy?: 30 | 32) {
  const see = expect.configure({ timeout: 15_000 });
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  const date = (n: number) => addDays(createDateOnly("2026-01-05"), n);
  const home = page.locator(".next-workout-summary time");
  const clock = await installTrainingClock(page);
  try {
    page.setDefaultTimeout(18000);
    await clock.set(date(0));
    const entry = await prepareSplit(page, date(139));
    await entry.getByLabel(/Wednesday limit/).fill("30");
    await button("Compare marathon plans").click();
    await entry.getByText("Why five days don’t fit").click();
    await see(entry).toContainText("Week 10 calls for 4 miles on Wednesday");
    await see(button("Review five days")).toHaveCount(0);
    await see(button("Review 30 miles with a 12-mile Sunday · similar shorter runs")).toBeVisible();
    await button("Edit distances and dates").click();
    await entry.getByLabel(/Wednesday limit/).fill("40");
    await button("Compare marathon plans").click();
    await button("Review five days").click();
    const preview = page.getByRole("region", { name: "Five-day option" });
    const table = preview.getByRole("table", { name: "Opening week comparison" });
    await see(table.locator("tbody td")).toHaveText(["6 mi", "4 mi", "0 mi", "2 mi", "6 mi", "6 mi", "6 mi", "6 mi", "12 mi", "12 mi"]);
    await see(table.locator("tfoot td")).toHaveText(["30 mi", "30 mi"]);
    await see(preview).toContainText("8 mi · about 80 min");
    await button("Keep comparing four days").click();
    await see(button("Review 30 miles with a 12-mile Sunday · similar shorter runs")).toBeVisible();
    await button("Review five days").click();
    const accept = button("Accept the five-day plan");
    await see(accept).toBeDisabled();
    await preview.getByLabel(/Running Tuesday through/).check();
    await preview.getByLabel(/available on race day/).check();
    await accept.click();
    await see(home).toHaveAttribute("datetime", date(1));
    await page.reload();
    await see(home).toHaveAttribute("datetime", date(1));
    await button("Plan").click();
    const week = page.getByLabel("Training week", { exact: true });
    await see(week.locator("option")).toHaveCount(20);
    await clock.set(date(6));
    await button("Track").click();
    await page.getByRole("link", { name: "Add shoes", exact: true }).click();
    await page.getByLabel("Shoe name", { exact: true }).fill("Everyday shoes");
    await button("Add shoe").click();
    await page.getByRole("link", { name: "Return to logging" }).click();
    await logOutings(page, "development-five-day-marathon", [1, 2, 3, 5, 6].map((n, i) =>
      ({ date: date(n), miles: [4, 2, 6, 6, 12][i] })));
    await button("Home").click();
    await button("Review my week").click();
    const check = page.getByRole("region", { name: "Five-day marathon review" });
    await see(check).toContainText("Wednesday was your new day");
    await see(check).toContainText("5/5 prescribed runs · 30 recorded miles");
    await see(button("Add pickups to Tuesday")).toHaveCount(0);
    await check.getByRole("group", { name: "How did these five days feel?" }).getByRole("radio", { name: "Comfortable", exact: true }).check();
    await check.getByRole("group", { name: "Could you repeat this week?" }).getByRole("radio", { name: "Yes", exact: true }).check();
    const references = check.getByText("Goal and pace references (optional)", { exact: true });
    if (late) {
      await references.click();
      await check.getByLabel(/Marathon goal/).fill("4:00");
      for (const [title, offset, pace] of [["First pickup", -12, "8:05"], ["Second pickup", -4, "7:50"],
        ["Representative race", -21, "9:12"]] as const) {
        const group = check.getByRole("group", { name: new RegExp(title) });
        await group.getByLabel("Date").fill(date(offset));
        await group.getByLabel("Pace per mile").fill(pace);
      }
      await check.getByLabel(/Both sessions felt controlled/).check();
      await see(check).toContainText("9:12/mi");
      await references.click();
    }
    await button("Save weekly report").click();
    await see(button("Keep every run easy")).toBeVisible();
    await page.reload();
    await button("Review my week").click();
    await button(late ? "Keep every run easy" : "Add pickups to Tuesday").click();
    if (late) await see(check).toContainText("All five runs stay easy.");
    else await see(page.getByRole("dialog", { name: "Training Check" })).toHaveCount(0);
    await page.reload();
    await button("Plan").click();
    await week.selectOption("2");
    const plan = page.locator(".plan-container");
    const outing = (day: number) => plan.getByRole("button").filter({ has: page.locator('time[datetime="' + date(day) + '"]') });
    await see(outing(8)).toContainText("4 mi");
    await see(outing(8)).toContainText(late ? /easy/i : /interval/i);
    await see(outing(9)).toContainText("2 mi");
    await see(outing(9)).toContainText(/easy/i);
    await see(plan).toContainText("30 mi");
    await clock.set(date(13));
    await button("Track").click();
    await logOutings(page, "development-five-day-marathon", [8, 9, 10, 12, 13].map((n, i) =>
      ({ date: date(n), miles: [4, 2, 6, 6, 12][i] })));
    await button("Home").click();
    await button("Review my week").click();
    await check.getByRole("group", { name: "How did these five days feel?" }).getByRole("radio", { name: "Comfortable", exact: true }).check();
    await check.getByRole("group", { name: "Could you repeat this week?" }).getByRole("radio", { name: "Yes", exact: true }).check();
    const pickups = check.getByLabel("How did Tuesday’s four pickups feel?");
    const repeat = check.getByRole("group", { name: "Could you comfortably repeat the pickups?" });
    const offer = check.getByRole("article", { name: "Pickup preview" });
    if (easy) {
      const comparison = check.getByRole("article", { name: "Compare easy weeks" });
      await see(comparison).toContainText("3 mi scheduled or 2 mi to repeat");
      await see(comparison).toContainText("13 mi scheduled or 12 mi to repeat");
      await button(easy === 30 ? "Save and repeat 30 easy miles" : "Save and keep 32 miles easy").click();
      if (easy === 32) {
        await see(check).toContainText("Report saved. Your schedule is unchanged.");
        await button("Back to Home").click();
      }
      await see(page.getByRole("dialog", { name: "Training Check" })).toHaveCount(0);
      await page.reload();
      await button("Plan").click();
      await week.selectOption("3");
      await see(plan).toContainText(easy + " mi");
      await see(outing(16)).toContainText(easy === 30 ? "2 mi" : "3 mi");
      await see(outing(20)).toContainText(easy === 30 ? "12 mi" : "13 mi");
      await week.selectOption("4");
      await see(plan).toContainText("26 mi");
      return;
    }
    if (late) {
      await see(pickups).toHaveCount(0);
      await references.click();
      await see(check.getByLabel(/Marathon goal/)).toHaveValue("4:00");
      await references.click();
      const open = check.getByText("Try faster running", { exact: true });
      await see(offer).toBeHidden();
      await open.click();
      await see(offer).toContainText("4 × 20 seconds");
      await see(offer).toContainText("30 miles instead of 32");
      await see(offer).toContainText("7:50–8:05/mi");
      await see(offer).not.toContainText("9:12");
      expect(await offer.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
      await open.click();
      await see(offer).toBeHidden();
      await open.click();
      await button("Save and try 4 pickups at 30 miles").click();
    } else {
      await see(offer).toHaveCount(0);
      await pickups.selectOption("hard");
      await repeat.getByRole("radio", { name: "No", exact: true }).check();
      await see(offer).toContainText("2 × 20 seconds");
      await pickups.selectOption("controlled");
      await see(offer).toHaveCount(0);
      await repeat.getByRole("radio", { name: "Yes", exact: true }).check();
      await see(offer).toContainText("5 × 20 seconds");
      await see(offer).toContainText("90 seconds");
      await see(button("Save and keep 32 miles easy")).toBeVisible();
      expect(await offer.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
      await button("Save and try 5 pickups at 30 miles").click();
    }
    await see(page.getByRole("dialog", { name: "Training Check" })).toHaveCount(0);
    await page.reload();
    await button("Plan").click();
    await week.selectOption("3");
    await see(plan).toContainText("30 mi");
    await see(outing(16)).toContainText("2 mi");
    await see(outing(20)).toContainText("12 mi");
    await outing(15).click();
    await see(page.locator(".plan-workout-notes")).toContainText(late ? "4 × 20 seconds" : "5 × 20 seconds");
    if (late) {
      await see(page.locator(".plan-workout-notes")).toContainText("7:50–8:05/mi");
      await clock.set(date(20));
      await page.reload();
      await button("Track").click();
      await logOutings(page, "development-five-day-marathon", [15, 16, 17, 19, 20].map((n, i) =>
        ({ date: date(n), miles: [4, 2, 6, 6, 12][i] })));
      await button("Home").click();
      await button("Review my week").click();
      await check.getByRole("group", { name: "How did these five days feel?" }).getByRole("radio", { name: "Comfortable", exact: true }).check();
      await check.getByRole("group", { name: "Could you repeat this week?" }).getByRole("radio", { name: "Yes", exact: true }).check();
      await pickups.selectOption("controlled");
      await repeat.getByRole("radio", { name: "Yes", exact: true }).check();
      await see(offer).toHaveCount(0);
      await button("Save weekly report").click();
      await see(check).toContainText("Your schedule is unchanged.");
    }
  } finally { await clock.close(); }
}

export async function checkMarathonChoice(page: Page, days: 3 | 4) {
  const see = expect.configure({ timeout: 15_000 });
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  const date = (offset: number) => addDays(createDateOnly("2026-01-05"), offset);
  const clock = await installTrainingClock(page);
  try {
    page.setDefaultTimeout(16000);
    await clock.set(date(0));
    const entry = await prepareSplit(page, date(132), false);
    await button("Compare marathon plans").click();
    await see(entry).toContainText("No compatible four-day opening");
    await see(entry).toContainText("Week 1 needs");
    await see(button("Review three days")).toHaveCount(0);
    await button("Edit distances and dates").click();
    await entry.getByLabel("Sunday race date").fill(date(139));
    await entry.getByLabel(/Thursday limit/).fill("60");
    await button("Compare marathon plans").click();
    await see(entry).toContainText("No compatible four-day opening");
    await see(button("Review three days")).toBeVisible();
    await see(entry).toContainText("70 min needed, 60 min available");
    const goal = entry.getByRole("region", { name: "Future plan goal" });
    await button("Set a future marathon goal").click();
    await button("Save future goal").click();
    await see(goal).toContainText("Goal saved");
    await page.reload();
    await button("Review my starting week").click();
    await see(goal).toContainText("70 min needed, 60 min available");
    await see(goal).toContainText("Three-day opening");
    await see(goal).toContainText("Four days a week");
    expect(await goal.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    await button("Review saved comparison").click();
    await see(button("Review three days")).toBeVisible();
    await button("Edit distances and dates").click();
    await see(entry.getByLabel(/Thursday limit/)).toHaveValue("60");
    await entry.getByLabel(/Thursday limit/).fill("");
    await button("Compare marathon plans").click();
    const four = button("Review 30 miles with a 12-mile Sunday · similar shorter runs");
    await see(four).toBeVisible();
    await see(entry).toContainText("Peak weekday 7 mi");
    await see(entry).toContainText("Long Sunday 210 min");
    await see(goal).toContainText("fits all 20 weeks");
    await button("Edit future goal").click();
    await button("Save future goal").click();
    await see(goal).toContainText("Goal saved");
    expect(await entry.locator(".marathon-openings").evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    await button("Review three days").click();
    await entry.getByLabel(/Longer Sunday followed/).selectOption(date(-22));
    await entry.getByLabel(/Minutes on the lighter/).fill("45");
    await entry.getByLabel(/How you ran/).selectOption("walk");
    await entry.getByLabel("Run seconds").fill("90");
    await entry.getByLabel("Walk seconds").fill("60");
    await see(entry).toContainText("210 min");
    await see(button("Accept the three-day plan")).toBeDisabled();
    await button("Back to openings").click();
    await four.click();
    await see(entry).toContainText("longest training run is 20 mi");
    if (days === 4) {
      await entry.getByLabel(/Priority when a week/).selectOption("weeklyMiles");
      await button("Accept the 20-week plan").click();
    } else {
      await button("Back to openings").click();
      await button("Review three days").click();
      await see(entry.getByLabel(/Minutes on the lighter/)).toHaveValue("45");
      await entry.getByLabel(/I comfortably ran/).check();
      await button("Accept the three-day plan").click();
    }
    const home = page.locator(".next-workout-summary");
    await see(home.locator("time")).toHaveAttribute("datetime", date(1));
    await page.reload();
    await see(home.locator("time")).toHaveAttribute("datetime", date(1));
    await button("Plan").click();
    const plan = page.locator(".plan-container");
    await see(plan).toContainText(days === 3 ? "Three-day marathon" : "Four-day marathon");
    await see(plan).toContainText(days === 3 ? "0 of 3 logged in Track" : "0 of 4 workouts complete");
    await button("Track").click();
    const planned = page.getByRole("combobox", { name: "Planned workout", exact: true });
    await see(planned.locator("option[value*='marathon/outing-']")).toHaveCount(days * 20);
    await planned.selectOption("development-" + (days === 3 ? "three" : "four") + "-day-marathon/outing-" + date(1));
    await clock.set(date(6));
    if (days === 4) {
      await button("Review my week").click();
      await see(entry).toContainText("Keep weekly mileage");
      await see(goal).toContainText("already following");
      await button("Edit future goal").click();
      await button("Clear future goal").click();
      await see(goal).toContainText("Goal cleared");
      await page.reload();
      await button("Review my week").click();
      await see(button("Set a future marathon goal")).toBeVisible();
      await see(entry).toContainText("Keep weekly mileage");
    } else {
      await button("Review my week").click();
      await see(page.getByRole("region", { name: "Marathon Training Check" })).toBeVisible();
      await page.getByText("See your full marathon schedule").click();
      await see(page.getByRole("region", { name: "Three-day calendar schedule" })).toContainText("run 90 sec / walk 60 sec");
    }
  } finally {
    await clock.close();
  }
}

export async function checkFourDayRecovery(page: Page, effort: "comfortable" | "hard") {
  const see = expect.configure({ timeout: 15_000 });
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  const date = (offset: number) => addDays(createDateOnly("2026-01-05"), offset);
  const home = page.locator(".next-workout-summary time");
  const clock = await installTrainingClock(page);
  try {
    await clock.set(date(0));
    const review = await prepareSplit(page, date(139), false);
    await button("Compare marathon plans").click();
    await button("Review 30 miles with a 12-mile Sunday · similar shorter runs").click();
    await review.getByLabel(/Priority when a week/).selectOption("weeklyMiles");
    await button("Accept the 20-week plan").click();
    await see(home).toHaveAttribute("datetime", date(1));
    await button("Review my week").click();
    await review.getByLabel("What changed?").selectOption("away");
    await review.getByLabel("Which run can’t you make?").selectOption(date(1));
    await review.getByLabel(/I have time/).check();
    await button("Move this run").click();
    await see(home).toHaveAttribute("datetime", date(2));
    await clock.set(date(6));
    await button("Track").click();
    await page.getByRole("link", { name: "Add shoes", exact: true }).click();
    await page.getByLabel("Shoe name", { exact: true }).fill("Everyday shoes");
    await button("Add shoe").click();
    await page.getByRole("link", { name: "Return to logging" }).click();
    await logOutings(page, "development-four-day-marathon", [2, 3, 5, 6].map(day => ({
      date: date(day), originalDate: date(day === 2 ? 1 : day), miles: day === 6 ? 12 : 6,
      perceivedEffort: effort === "hard" && day < 4 ? "harder_than_expected" : "about_right",
    })));
    await button("Home").click();
    await see(home).toHaveAttribute("datetime", date(8));
    await button("Review my week").click();
    const week = page.getByLabel("Training week", { exact: true });
    const sunday = page.locator(".plan-container").getByRole("button")
      .filter({ has: page.locator('time[datetime="' + date(13) + '"]') });
    if (effort === "comfortable") {
      await see(review).toContainText("Your schedule stays the same");
      await see(button("Use the lighter week")).toHaveCount(0);
    } else {
      await see(review).toContainText("Wed, Jan 7, Thu, Jan 8");
      await see(review).toContainText("31 → 30 mi");
      await see(review).toContainText("13 → 12 mi");
      expect(await review.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
      await button("Keep my 31-mile week").click();
      await see(review).toContainText("Week 2 stays at 31 mi");
      await button("Back to Home").click();
      await button("Review my week").click();
      await see(button("Use the lighter week")).toBeVisible();
    }
    await page.reload();
    await button("Plan").click();
    await week.selectOption("2");
    await see(sunday).toContainText("13 mi");
    if (effort === "comfortable") return;
    await button("Home").click();
    await button("Review my week").click();
    await see(button("Use the lighter week")).toBeVisible();
    // Hold the save request so even a fast emulator exposes the pending state.
    let resume!: () => void;
    const paused = new Promise<void>(resolve => { resume = resolve; });
    await page.route("**/internalFourDayTraining", async route => {
      if (route.request().method() === "POST") await paused;
      await route.fallback();
    });
    const dialog = page.getByRole("dialog", { name: "Training Check" });
    try {
      await button("Use the lighter week").click();
      await see(dialog.getByRole("status")).toHaveText(["Updating your calendar…"]);
    } finally { resume(); }
    await see(dialog).toHaveCount(0);
    await page.reload();
    await see(home).toHaveAttribute("datetime", date(8));
    await button("Plan").click();
    await week.selectOption("2");
    await see(sunday).toContainText("12 mi");
    await week.selectOption("3");
    await see(page.locator(".plan-container")).toContainText("32 mi");
    await button("Track").click();
    const planned = page.getByRole("combobox", { name: "Planned workout", exact: true });
    await see(planned.locator('option[value$="/outing-' + date(13) + '"]')).toContainText(date(13));
  } finally { await clock.close(); }
}
