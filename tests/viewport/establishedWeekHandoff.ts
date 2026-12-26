import { acceptWeekWithDelayedCalendar } from "./acceptWeekWithDelayedCalendar";
import { expect, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { deleteApp, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
import { executeFiveDayAccountWeek } from "../../functions/src/fiveDayAccountWeek";
import { dateOnlyInTimeZone, createIanaTimeZone } from "../../src/domain/training/dates";
import { restoreFiveDayAccountWeek } from "../../src/domain/training/fiveDayAccountWeek";
import type { PerceivedEffort } from "../../src/domain/training/types";
import { addDays } from "../../src/domain/training/rehearsalWeekCalendar";

// Advance only the opening approval's clock so a signed-in runner can log a full elapsed
// week today. All planned workout records are created by the real approval transaction.
async function approveLastWeek(email: string) {
  if (process.env.FIREBASE_AUTH_EMULATOR_HOST !== "127.0.0.1:9099" ||
      !/^127\.0\.0\.1:\d+$/.test(process.env.FIRESTORE_EMULATOR_HOST ?? "") ||
      !/^five-day-[a-f0-9-]+@example\.test$/.test(email)) throw new Error("Expected a local fictional runner.");
  const app = initializeApp({ projectId: "demo-marathoner" }, "test-handoff-" + randomUUID());
  try {
    const { uid } = await getAuth(app).getUserByEmail(email);
    const database = getFirestore(app);
    const profile = await database.doc("users/" + uid).get();
    const zone = createIanaTimeZone(profile.get("timeZone"));
    const today = dateOnlyInTimeZone(new Date(), zone);
    const day = new Date(today + "T12:00:00Z").getUTCDay();
    const monday = addDays(today, -7 - (day + 6) % 7);
    const approval = await executeFiveDayAccountWeek({ database, ownerId: uid, appVerified: true, enabled: true,
      now: () => new Date(monday + "T12:00:00Z"),
      data: { trainingWeek: true, action: "save", expectedOwnerId: uid, expectedRevision: 0, requestId: randomUUID(),
        mutation: { kind: "startTraining", reviewedWeekStart: monday, weeklyMiles: 25, elapsedMinutesPerMile: 11 } },
    });
    if (!approval.plan) throw new Error("Expected the runner's five-day opening.");
    return { week: restoreFiveDayAccountWeek(approval.plan), today };
  } finally { await deleteApp(app); }
}

async function prepareElapsedWeek(page: Page) {
  const see = expect.configure({ timeout: 15_000 });
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  await see(page.getByRole("table", { name: "Your five-day starting schedule" })).toBeVisible();
  await button("Back to Home").click();
  await page.reload();
  await see(button("Review my starting week")).toBeVisible();
  await see(page.getByRole("dialog")).toHaveCount(0);
  const signedIn = await page.getByText(/^Signed in as five-day-.*@example\.test$/i).textContent();
  const email = signedIn?.match(/five-day-[a-f0-9-]+@example\.test/i)?.[0];
  if (!email) throw new Error("Expected the enrolled runner.");
  const { week, today } = await approveLastWeek(email);
  const required = week.days.filter(day => day.miles > 0);
  await page.reload();
  await button("Track").click();
  await page.getByRole("link", { name: "Add shoes", exact: true }).click();
  await page.getByLabel("Shoe name", {exact: true}).fill("Everyday shoes");
  await button("Add shoe").click();
  await page.getByRole("link", { name: "Return to logging" }).click();
  return { week, today, required };
}

export async function checkShortenedRun(page: Page) {
  const see = expect.configure({ timeout: 15_000 });
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  const { required } = await prepareElapsedWeek(page);
  await logOutings(page, "development-five-day", required.map((day, i) => i === 4 ? { ...day, miles: 6 } : day));
  await see(page.locator(".workout-review summary")).toContainText("6 of 9 mi · Matched");
  await button("Home").click();
  await button("Review my week").click();
  const summary = page.getByRole("region", { name: "Matched workouts" });
  await see(summary).toContainText("4 as planned, 1 matched");
  await button("Shortened").click();
  await see(summary).toContainText("4 as planned, 1 shortened");
  const review = page.getByRole("region", { name: "Weekly Training Check" });
  await see(review).toContainText("4/5 prescribed runs completed");
  await see(review).toContainText("22 recorded miles");
  await page.reload();
  await button("Plan").click();
  const plan = page.locator(".plan-container");
  await see(plan).toContainText("4 as planned, 1 shortened");
  await see(plan.getByRole("button", { name: /6 of 9 mi.*Shortened/ })).toBeVisible();
  await button("Track").click();
  const match = page.locator(".workout-review summary").filter({ hasText: "6 of 9 mi" });
  await see(match).toContainText("Shortened");
  await match.click();
  await button("As planned").click();
  await see(match).toContainText("As planned");
  await page.reload();
  await button("Home").click();
  await button("Review my week").click();
  await see(review).toContainText("5/5 prescribed runs completed");
  await see(review).toContainText("22 recorded miles");
  await see(summary).toContainText("5 as planned");
}

export async function checkEstablishedWeekHandoff(page: Page) {
  const see = expect.configure({ timeout: 15_000 });
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  const { week, today, required } = await prepareElapsedWeek(page);
  const form = page.getByRole("form", {name: "Log a completed run"});
  await logOutings(page, "development-five-day", [{ date: week.startDate, miles: 2, optional: true }, ...required]);
  await button("Home").click();
  await button("Review my week").click();
  const review = page.getByRole("region", {name: "Weekly Training Check"});
  await see(review).toContainText("5/5 prescribed runs completed");
  await see(review).toContainText("27 recorded miles");
  await see(review).toContainText("2 optional miles");
  await review.getByRole("group", { name: "How did the week feel?" }).getByRole("radio", { name: "Comfortable" }).check();
  await review.getByRole("group", { name: "Could you repeat these five days?" }).getByRole("radio", { name: "Yes" }).check();
  await review.getByLabel("Which weekday has room for another easy mile?").selectOption("tuesday");
  await review.getByLabel(/enough recovery time/).check();
  await button("Preview next week").click();
  const comparison = page.getByRole("region", {name:"Next week preview"});
  await comparison.getByText("Compare the full week").click();
  await see(comparison.getByRole("row", {name:/Tuesday/})).toContainText("5 mi");
  const nextDates = required.map(outing => addDays(outing.date, 7));
  const next = nextDates.find(date => date >= today)!;
  await acceptWeekWithDelayedCalendar(page, comparison.getByRole("button", {name:"Accept the 26-mile week"}), "internalFiveDayNextWeek", next);
  const home = page.locator(".next-workout-summary");
  await see(home.locator("time")).toHaveAttribute("datetime", next);
  await page.reload();
  await see(home.locator("time")).toHaveAttribute("datetime", next);
  await button("Plan").click();
  const displayedWeek = page.getByRole("list", {name:"Workouts for week 2"});
  await see(displayedWeek.getByRole("button")).toHaveCount(5);
  await see(displayedWeek.getByRole("button").filter({has: page.locator('time[datetime="' + nextDates[0] + '"]')})).toContainText("5 mi");
  await button("Track").click();
  const planned = form.getByLabel("Planned workout");
  for (const date of nextDates) {
    await see(planned.locator('option[value="development-five-day/outing-' + date + '"]')).toBeAttached();
  }
  await button("Edit run from " + required[4].date).click();
  const edited = page.getByRole("form", {name:"Edit run from " + required[4].date});
  await see(edited.getByLabel("Planned workout")).toHaveValue("development-five-day/outing-" + required[4].date);
}

export async function logOutings(page: Page, planId: string, days: { date: string; miles: number; optional?: boolean; originalDate?: string; perceivedEffort?: PerceivedEffort }[]) {
  const see = expect.configure({ timeout: 15_000 });
  const form = page.getByRole("form", {name: "Log a completed run"});
  const shoes = form.getByLabel("Running shoes");
  await see(shoes.getByRole("option", {name: /Everyday shoes/})).toBeAttached();
  for (const day of days) {
    await form.getByLabel("Run date").fill(day.date);
    if (!day.optional) {
      await form.getByLabel("Planned workout").selectOption(planId + "/outing-" + (day.originalDate ?? day.date));
    }
    await form.getByLabel("Distance (miles)", {exact: true}).fill(String(day.miles));
    const minutes = day.miles * 11;
    await form.getByLabel("Elapsed time hours").fill(String(Math.floor(minutes / 60)));
    await form.getByLabel("Elapsed time minutes").fill(String(minutes % 60));
    if (day.perceivedEffort) await form.getByLabel("Perceived effort (optional)").selectOption(day.perceivedEffort);
    await form.getByLabel("Did pain or unusual symptoms affect this run?").selectOption("no");
    await shoes.selectOption({index: 1});
    await form.getByRole("button", {name: "Log Run", exact: true}).click();
    await see(page.getByText("Run logged for " + day.date + ".", {exact:true}).first()).toBeVisible();
  }
}
