import { randomUUID } from "node:crypto";
import { expect, type Page, type Route } from "@playwright/test";
import { deleteApp, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
import { executeLearnToRun } from "../../functions/src/learnToRun";
import { executeFirstBaseWeek } from "../../functions/src/firstBaseWeek";

// Only these two local saves need a historical clock. Reads and the ordinary app use the
// Firebase emulators. Saves invoke the same transaction handlers with the signed-in user.
async function installTrainingClock(page: Page) {
  if (process.env.FIREBASE_AUTH_EMULATOR_HOST !== "127.0.0.1:9099" ||
      !/^127\.0\.0\.1:\d+$/.test(process.env.FIRESTORE_EMULATOR_HOST ?? "")) {
    throw new Error("This walkthrough requires the local Firebase emulators.");
  }
  const app = initializeApp({ projectId: "demo-marathoner" }, "base-handoff-" + randomUUID());
  const endpoints = /^http:\/\/127\.0\.0\.1:5001\/demo-marathoner\/us-central1\/internal(LearnToRun|FirstBaseWeek)$/;
  let now = new Date();
  async function save(route: Route) {
    const request = route.request();
    if (request.method() !== "POST") return route.continue();
    const { data } = request.postDataJSON();
    if (data.action !== "save") return route.continue();
    const token = (await request.headerValue("authorization"))?.replace(/^Bearer /, "");
    if (!token) throw new Error("Expected the signed-in emulator runner.");
    const { uid } = await getAuth(app).verifyIdToken(token);
    const handler = request.url().endsWith("/internalLearnToRun") ? executeLearnToRun : executeFirstBaseWeek;
    const result = await handler({ database: getFirestore(app), ownerId: uid, enabled: true, appVerified: true, now: () => now, data });
    await route.fulfill({ json: { result } });
  }
  await page.route(endpoints, save);
  return {
    async set(date: string) {
      now = new Date(`${date}T18:00:00Z`);
      await page.clock.setFixedTime(now);
      await page.reload();
    },
    async close() {
      await deleteApp(app);
    },
  };
}

export async function checkRunWalkBaseHandoff(page: Page) {
  const clock = await installTrainingClock(page);
  const see = expect.configure({ timeout: 15_000 });
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  const starter = page.getByRole("region", { name: "Learn to run" });
  const preview = starter.getByRole("region", { name: "Run/walk week preview" });
  const days = ["Friday", "Sunday", "Tuesday"];
  async function checkWeek(date: string) {
    await clock.set(date);
    await button("Training Check for first runs").click();
    await button("Check in on this week").click();
    await starter.getByLabel("Which outings did you complete?").selectOption("all");
    await starter.getByLabel("How did the outings feel overall?").selectOption("comfortable");
    await starter.getByLabel("Could you comfortably repeat that week?").selectOption("yes");
    await starter.getByLabel(/Any unusual pain/).selectOption("clear");
    await button("Review next week").click();
    await see(preview).toBeVisible();
  }
  try {
    await clock.set("2026-11-27");
    await page.getByRole("radio", { name: "My running has been inconsistent" }).check();
    await page.getByRole("spinbutton", { name: /current week/ }).fill("3");
    await page.getByRole("spinbutton", { name: /days per week/ }).fill("2");
    await page.getByRole("spinbutton", { name: /longest recent continuous/ }).fill("1");
    for (const day of days) await page.getByRole("checkbox", { name: day.slice(0, 3), exact: true }).check();
    await page.getByRole("combobox", { name: "Preferred long-run day" }).selectOption("sunday");
    await button("Complete setup").click();
    await see(page.getByRole("dialog")).toHaveCount(0);
    await button("Start with run/walk").click();
    for (const day of days) await starter.getByRole("checkbox", { name: day, exact: true }).check();
    await starter.getByLabel(/Can you comfortably walk/).selectOption("yes");
    await starter.getByLabel(/Do you have unusual pain/).selectOption("clear");
    await button("Preview my first week").click();
    await preview.getByRole("button", { name: "Accept this week" }).click();
    await see(starter.getByRole("heading", { name: "Your saved run/walk week" })).toBeVisible();

    await checkWeek("2026-12-04");
    await see(preview.getByRole("button", { name: "Explore a first base week" })).toHaveCount(0);
    await preview.getByRole("button", { name: "Accept this week" }).click();
    await see(starter.getByRole("heading", { name: "Your saved run/walk week" })).toBeVisible();

    await checkWeek("2026-12-11");
    await preview.getByRole("button", { name: "Explore a first base week" }).click();
    const history = page.getByRole("group", { name: "Your run/walk check-ins" });
    for (const date of ["Nov 27", "Dec 3", "Dec 4", "Dec 10"]) await see(history).toContainText(date);
    for (const day of days) await see(page.getByLabel(`${day} minutes`, { exact: true })).toHaveValue("12");
    await see(page.getByLabel("Run interval (seconds)", { exact: true })).toHaveValue("60");
    await see(page.getByLabel("Walk interval (seconds)", { exact: true })).toHaveValue("120");
    await page.getByLabel("Longer outing day").selectOption("sunday");
    await page.getByLabel("Could you comfortably repeat your usual week?").selectOption("true");
    await page.getByLabel("Do you feel ready to build?").selectOption("true");
    await page.getByLabel(/Any unusual pain or concerning symptoms affecting running/).selectOption("clear");
    await button("Review first base week").click();
    const base = page.getByRole("region", { name: "First base week preview" });
    await see(base).toContainText("2 of your recent weeks count");
    const sunday = base.getByRole("listitem").filter({ hasText: "Sunday" }).first();
    await see(sunday).toContainText("14 min");
    await see(sunday).toContainText("24 min total outing");
    await see(base.getByText("22 min total outing", { exact: true })).toHaveCount(2);
    await base.getByRole("button", { name: "Accept this week" }).click();
    await see(page.getByRole("heading", { name: "Accepted first base week" })).toBeVisible();
    await page.reload();
    await button("Training Check for base building").click();
    await see(page.getByRole("heading", { name: "Accepted first base week" })).toBeVisible();
    await button("Plan").click();
    await see(page.locator(".plan-container")).toContainText("Base building");
    await button("Track").click();
    const options = page.getByRole("combobox", { name: "Planned workout", exact: true });
    await see(options.locator('option[value="development-learn-to-run/outing-2026-12-20"]')).toBeAttached();
  } finally { await clock.close(); }
}
