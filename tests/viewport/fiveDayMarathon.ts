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
    await review.getByLabel("How did the week feel?").selectOption("comfortable");
    await review.getByLabel("Could you repeat these five days?").selectOption("true");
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

    await clock.set(date(13));
    await button("Track").click();
    await logOutings(page, "development-five-day-marathon", outings(7, [4, 2, 6, 6, 12]));
    await button("Home").click();
    await button("Review my week").click();
    await see(race).toContainText("5/5 prescribed runs · 30 recorded miles · 0 optional miles");
    await race.getByLabel("How did these five days feel?").selectOption("comfortable");
    await race.getByLabel("Could you repeat this week?").selectOption("yes");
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
  } finally {
    await clock.close();
  }
}
