import { expect, type Page } from "@playwright/test";
import { createDateOnly } from "../../src/domain/training/dates";
import { addDays } from "../../src/domain/training/rehearsalWeekCalendar";
import { logOutings } from "./establishedWeekHandoff";
import { installTrainingClock } from "./trainingClock";

export async function checkFiveDayMarathon(page: Page, completeSetup: () => Promise<void>) {
  const see = expect.configure({ timeout: 15_000 });
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  const date = (offset: number) => addDays(createDateOnly("2026-01-05"), offset);
  const outings = (start: number, miles: number[]) =>
    [1, 2, 3, 5, 6].map((offset, i) => ({ date: date(start + offset), miles: miles[i] }));
  const home = page.locator(".next-workout-summary time");
  const clock = await installTrainingClock(page);
  try {
    const schedule = page.getByRole("table", { name: "Your five-day starting schedule" });
    page.setDefaultTimeout(18000);
    await clock.set(date(0));
    await completeSetup();
    await see(schedule).toContainText("24 mi");
    await page.getByLabel(/How much of your weekly mileage/).selectOption("retain");
    await see(schedule).toContainText("30 mi");
    await page.getByLabel(/Usual elapsed minutes/).fill("40");
    await page.getByLabel(/These five days/).check();
    await button("Accept my 30-mile week").click();
    await see(home).toHaveAttribute("datetime", date(1));
    await clock.set(date(6));
    await button("Track").click();
    await page.getByRole("link", { name: "Add shoes", exact: true }).click();
    await page.getByLabel("Shoe name", {exact: true}).fill("Everyday shoes");
    await button("Add shoe").click();
    await page.getByRole("link", { name: "Return to logging" }).click();
    await logOutings(page, "development-five-day", [
      { date: date(0), miles: 2, optional: true }, ...outings(0, [6, 4, 6, 5, 9]),
    ]);
    await button("Home").click();
    await button("Review my week").click();
    const review = page.getByRole("region", {name: "Weekly Training Check"});
    await see(review).toContainText("5/5 prescribed runs completed");
    await see(review).toContainText("32 recorded miles");
    await review.getByRole("group", { name: "How did the week feel?" }).getByRole("radio", { name: "Comfortable" }).check();
    await review.getByRole("group", { name: "Could you repeat these five days?" }).getByRole("radio", { name: "Yes" }).check();
    await review.getByLabel("Which weekday has a time limit next week?").selectOption("thursday");
    await review.getByLabel("Thursday time limit next week").fill("70");
    await button("Preview next week").click();
    await button("Compare a marathon date").click();
    const race = page.getByRole("region", {name: "Five-day marathon review"});
    await race.getByLabel("Marathon date").fill(date(146));
    await see(race).toContainText("42 mi");
    await see(race).toContainText("20 mi · about 200 min");
    await race.getByLabel("Weekly miles").fill("30");
    await race.getByLabel("Easy run miles").fill("6");
    await race.getByLabel("Sunday long run miles").fill("12");
    await race.getByLabel(/I do a long run/).check();
    await race.getByLabel(/Tuesday through Thursday/).check();
    await race.getByLabel(/available on race day/).check();
    await race.getByText("Check time limits and unavailable dates").click();
    const accept = button("Accept the 20-week plan");
    await see(race.getByLabel("Thursday limit in minutes")).toHaveValue("70");
    await see(race.getByLabel("Schedule conflicts")).toContainText("Week 15");
    await see(accept).toHaveCount(0);
    await race.getByLabel("Thursday limit in minutes").clear();
    await race.getByLabel("Unavailable date").fill(date(8));
    await button("Add date").click();
    await see(accept).toHaveCount(0);
    await button("Remove " + date(8)).click();
    await race.getByLabel(/This week felt comfortable/).check();
    await accept.click();
    await see(home).toHaveAttribute("datetime", date(8));
    await page.reload();
    await see(home).toHaveAttribute("datetime", date(8));
    await button("Plan").click();
    await see(page.getByLabel("Training week", { exact: true }).locator("option")).toHaveCount(20);

    await clock.set(date(7));
    await button("Review my week").click();
    const select = race.getByLabel("Which run can’t you make?");
    await select.selectOption(date(10));
    await see(button("Move this run")).toBeDisabled();
    await button("Back to Home").click();
    await button("Review my week").click();
    await see(select).toHaveValue("");
    await select.selectOption(date(10));
    await race.getByLabel(/I have time on Friday/).check();
    await button("Move this run").click();
    await see(page.getByRole("dialog", { name: "Training Check" })).toHaveCount(0);
    await clock.set(date(13));
    await button("Track").click();
    await logOutings(page, "development-five-day-marathon", outings(7, [4, 2, 6, 6, 12]).map(day =>
      day.date === date(10) ? { ...day, originalDate: day.date, date: date(11) } : day));
    await button("Home").click();
    await button("Review my week").click();
    await see(race).toContainText("5/5 prescribed runs · 30 recorded miles · 0 optional miles");
    await race.getByRole("group", { name: "How did these five days feel?" }).getByRole("radio", { name: "Comfortable", exact: true }).check();
    await race.getByRole("group", { name: "Could you repeat this week?" }).getByRole("radio", { name: "Yes", exact: true }).check();
    await button("Save weekly report").click();
    await see(race).toContainText("Keep Tuesday easy or try short pickups?");
    await page.reload();
    await button("Review my week").click();
    await button("Add pickups to Tuesday").click();
    await see(page.getByRole("dialog", {name:"Training Check"})).toHaveCount(0);
    await page.reload();
    await button("Plan").click();
    await page.getByLabel("Training week", { exact: true }).selectOption("2");
    const tuesday = page.locator(".plan-container").getByRole("button").filter({has: page.locator('time[datetime="' + date(15) + '"]')});
    await see(tuesday).toContainText("4 mi");
    await see(tuesday).toContainText(/interval/i);

    await clock.set(date(14));
    await button("Review my week").click();
    await see(select.locator('option[value="' + date(15) + '"]')).toHaveCount(0);
    await select.selectOption(date(19));
    await button("Preview skipping this run").click();
    await see(race).toContainText("30 → 24 mi");
    await button("Confirm planned skip").click();
    await see(page.getByRole("dialog", { name: "Training Check" })).toHaveCount(0);
    await clock.set(date(20));
    await button("Track").click();
    await logOutings(page, "development-five-day-marathon", outings(14, [4, 2, 6, 6, 12])
      .filter(day => day.date !== date(19)).map(day => ({
        ...day, perceivedEffort: [date(17), date(20)].includes(day.date) ? "harder_than_expected" : "about_right",
      })));
    await button("Home").click();
    await button("Review my week").click();
    await see(race).toContainText("4/4 prescribed runs · 24 recorded miles");
    await see(race).toContainText("1 planned skip");
    await race.getByRole("group", { name: "How did this week feel?" }).getByRole("radio", { name: "Comfortable", exact: true }).check();
    await race.getByRole("group", { name: "Could you repeat this week?" }).getByRole("radio", { name: "Yes", exact: true }).check();
    await race.getByLabel("How did Tuesday’s four pickups feel?").selectOption("controlled");
    await race.getByRole("group", { name: "Could you comfortably repeat the pickups?" }).getByRole("radio", { name: "Yes", exact: true }).check();
    await see(race.getByRole("article", { name: "Pickup preview" })).toHaveCount(0);
    await see(race.getByLabel("Easier week preview")).toHaveCount(0);
    await race.getByRole("group", { name: "How did this week feel?" }).getByRole("radio", { name: "Unusually hard", exact: true }).check();
    await race.getByRole("group", { name: "Could you repeat this week?" }).getByRole("radio", { name: "No", exact: true }).check();
    await see(race.getByLabel("Easier week preview")).toContainText("32 to 30 mi");
    await button("Save report and ease next week").click();
    await see(page.getByRole("dialog", { name: "Training Check" })).toHaveCount(0);
    await page.reload();
    await button("Plan").click();
    const weeks = page.getByLabel("Training week", { exact: true });
    await weeks.selectOption("3");
    const plan = page.locator(".plan-container");
    const run = (n: number) => plan.getByRole("button").filter({has: page.locator('time[datetime="' + date(n) + '"]')});
    await see(run(23)).toContainText("2 mi");
    await see(run(27)).toContainText("12 mi");
    await weeks.selectOption("4");
    await see(run(34)).toContainText("10 mi");
  } finally {
    await clock.close();
  }
}
