import { installTrainingClock } from "./trainingClock";
import { installFoundingTraining, testingBeta } from "./foundingTraining";
import { checkOptionalFiveDayWeek } from "./optionalFiveDayWeek";
import { checkUsualRoutine } from "./usualRoutine";
import { checkSevenDayWeek } from "./sevenDayWeek";
import { checkFourDayRecovery, checkMarathonChoice, checkFourDayBase, checkFourDayTraining, checkFifthDay, checkSplitCallable } from "./fourDayTraining";
import { checkFiveDayMarathon } from "./fiveDayMarathon";
import { checkMarathonHandoff } from "./threeDayHandoff";
import { checkReturnCalendar } from "./returnCalendar";
import { checkTwoDayTravelWeek } from "./twoDayTravelWeek";
import { acceptWeekWithDelayedCalendar, setCalendarDelivery } from "./acceptWeekWithDelayedCalendar";
import { checkRunWalkBaseHandoff } from "./runWalkBaseHandoff";
import { checkEstablishedWeekHandoff, checkShortenedRun } from "./establishedWeekHandoff";
import { expect, test, type Page, type Request } from "@playwright/test";
import { prepareFiveDayEmulatorRunner } from "../../scripts/prepare-five-day-emulator-runner.mjs";
import { checkBeginnerJourney } from "./undatedRunnerJourneys";

test.skip(!process.env.FIRESTORE_EMULATOR_HOST, "Runs with the local Firebase emulators.");
test.setTimeout(90_000);

let email: string;
let beta: Awaited<ReturnType<typeof installFoundingTraining>> | undefined;
test.afterEach(async ({ page }) => {
  // Finish intercepted reads from the final reload before disposing the test identity.
  if (!page.isClosed()) {
    await page.unrouteAll({ behavior: "wait" });
  }
  await beta?.close();
  beta = undefined;
});

test.beforeEach(async ({ page }) => {
  const path = await prepareFiveDayEmulatorRunner(testingBeta);
  const runner = new URL(path, "http://localhost").searchParams.get("runner");
  await page.route("**/*", route => {
    const host = new URL(route.request().url()).hostname;
    return ["127.0.0.1", "localhost", ""].includes(host) ? route.continue() : route.abort();
  });
  if (testingBeta) beta = await installFoundingTraining(page);
  await page.goto("http://127.0.0.1:4228/");
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  email = `five-day-${runner}@example.test`;
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill("local-five-day-practice");
  await page.getByLabel("Password", { exact: true }).press("Enter");
  if (testingBeta) {
    await page.getByRole("checkbox", { name: /I understand this beta/ }).check({ timeout: 30_000 });
    await page.getByRole("button", { name: "Accept and continue" }).click();
  }
  // The first local sign-in can also start the Functions emulator.
  await expect(page.getByRole("heading", { name: "Tell us where you are starting" })).toBeVisible({ timeout: 30_000 });
});

test("a new runner can accept an undated run/walk week and log its workout", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await checkBeginnerJourney(page);
});

if (testingBeta) test("a new runner can use Start over and keep completed history across overlapping dates", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await checkBeginnerJourney(page);
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  const see = expect.configure({ timeout: 15_000 });
  const prior = await page.getByRole("form", { name: /Edit run from/ }).getByLabel("Planned workout").inputValue();
  await page.reload();
  await button("Plan").click();
  await button("Start over").click();
  await page.getByLabel("I am not currently running").check();
  const days = await page.evaluate(() => [0, 2, 4].map(n => {
    const date = new Date();
    date.setDate(date.getDate() + n);
    return date.toLocaleDateString("en-US", { weekday: "long" });
  }));
  for (const day of days) await page.getByRole("checkbox", { name: day.slice(0, 3), exact: true }).check();
  await page.getByLabel("Preferred long-run day").selectOption(days[2].toLowerCase());
  await button("Continue to Training Check").click();
  await page.getByLabel(/Can you comfortably walk/).selectOption("yes");
  await page.getByLabel(/Do you have unusual pain/).selectOption("clear");
  await button("Preview my first week").click();
  await button("Accept this week").click();
  // Independent auth and listeners, the same fictional runner.
  const other = await page.context().browser()!.newPage();
  const otherBeta = await installFoundingTraining(other);
  try {
    await other.route("**/*", route => {
      const host = new URL(route.request().url()).hostname;
      return ["127.0.0.1", "localhost", ""].includes(host) ? route.fallback() : route.abort();
    });
    await other.goto("http://127.0.0.1:4228/");
    await other.getByRole("button", { name: "Log in", exact: true }).click();
    await other.getByLabel("Email", { exact: true }).fill(email);
    await other.getByLabel("Password", { exact: true }).fill("local-five-day-practice");
    await other.getByLabel("Password", { exact: true }).press("Enter");
    const summary = other.getByRole("region", { name: "Walk/run", exact: true });
    await see(summary).toContainText(/90 seconds.*60 seconds/i);
    await other.evaluate(() => {
      const observer = new MutationObserver(() => {
        if (/No active plan yet|No upcoming planned workouts/.test(document.body.innerText)) {
          document.body.dataset.sawEmptyCalendar = "yes";
        }
      });
      observer.observe(document.body, { subtree: true, childList: true, characterData: true });
    });
    await button("Replace plan and save setup").click();
    await see(page.getByText("Your new week is ready")).toBeVisible();
    await see(summary).toContainText(/60 seconds.*120 seconds/i);
    expect(await other.locator("body").getAttribute("data-saw-empty-calendar")).toBeNull();
  } finally {
    await other.unrouteAll({ behavior: "wait" });
    await other.close();
    await otherBeta.close();
  }
  await button("Back to Plan").click();
  await see(page.getByRole("list", { name: "Workouts for week 1" })).not.toContainText("Completed");
  await button("Home").click();
  const home = page.getByRole("region", { name: "Walk/run", exact: true });
  await see(home).toContainText(/60 seconds.*120 seconds/i);
  await page.reload();
  await see(home).toContainText(/60 seconds.*120 seconds/i);
  await button("Track").click();
  await page.getByRole("button", { name: /Edit run from/ }).click();
  const association = page.getByRole("form", { name: /Edit run from/ }).getByLabel("Planned workout");
  await see(association.locator("option:checked")).toContainText("Previous plan");
  const updated = await association.inputValue();
  expect(updated).not.toBe(prior);
  expect(updated.split("/")[1]).toBe(prior.split("/")[1]);

  const clock = await installTrainingClock(page);
  try {
    const start = prior.split("/outing-")[1];
    const later = new Date(start);
    later.setUTCDate(later.getUTCDate() + 5);
    await clock.set(later.toISOString().slice(0, 10));
    await button("Review my week").click();
    const starter = page.getByRole("region", { name: "Learn to run" });
    await see(starter.getByLabel("Which outings did you complete?")).toHaveValue("");
    await starter.getByLabel("Which outings did you complete?").selectOption("all");
    await starter.getByRole("radio", { name: "Comfortable", exact: true }).check();
    await starter.getByRole("group", { name: /Could you comfortably repeat/ }).getByRole("radio", { name: "Yes" }).check();
    await starter.getByRole("group", { name: /Any unusual pain/ }).getByRole("radio", { name: "No" }).check();
    await button("Review next week").click();
    await button("Accept this week").click();
    await see(page.getByRole("dialog", { name: "Training Check" })).toHaveCount(0);
    await see(home).toContainText(/60 seconds.*120 seconds/i);
  } finally {
    await clock.close();
  }
});

async function completeEstablishedProfile(page: Page, longest = "9", compareFive = true) {
  await page.getByRole("radio", { name: "I run consistently now" }).check();
  await page.getByRole("spinbutton", { name: /consecutive weeks/ }).fill("6");
  await page.getByRole("spinbutton", { name: /current week/ }).fill("30");
  await page.getByRole("spinbutton", { name: /days per week/ }).fill("7");
  await page.getByRole("spinbutton", { name: /longest recent continuous/ }).fill(longest);
  for (const day of ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]) {
    await page.getByRole("checkbox", { name: day, exact: true }).check();
  }
  await page.getByRole("combobox", { name: "Preferred long-run day" }).selectOption("sunday");
  await page.getByRole("button", { name: "Complete setup", exact: true }).click();
  if (compareFive) await page.getByRole("button", { name: "Compare five days" }).click();
}

for (const count of [1, 5] as const) {
  test("an established runner keeps their actual " + count + "-day routine without new mileage", async ({ page }) => {
    test.skip(!testingBeta, "Founding beta routine");
    await checkUsualRoutine(page, count);
  });
}

test("Saturday preference gets a comparison without changing the saved day or requiring a race", async ({ page }) => {
  test.skip(!testingBeta, "Founding beta personal plan entry");
  await page.setViewportSize({ width: 390, height: 844 });
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  await page.getByRole("radio", {name: "I run consistently now"}).check();
  await page.getByRole("spinbutton", {name: /consecutive weeks/}).fill("15");
  await page.getByRole("spinbutton", {name: /current week/}).fill("35");
  await page.getByRole("spinbutton", {name: /days per week/}).fill("5");
  await page.getByRole("spinbutton", {name: /longest recent continuous/}).fill("10");
  for (const day of ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]) {
    await page.getByRole("checkbox", {name: day, exact: true}).check();
  }
  const preference = page.getByLabel("Preferred long-run day");
  await preference.selectOption("saturday");
  await expect(button("Choose Sunday instead")).toBeVisible();
  await button("Complete setup").click();
  await button("Compare schedule").click();
  await expect(page.getByLabel("Starting schedule")).toContainText("You chose Saturday");
  await expect(button("Finish runner setup")).toHaveCount(0);
  await button("Keep my usual days and distances").click();
  await expect(page.getByRole("spinbutton", { name: "Saturday distance" })).toBeVisible();
  await button("Back to comparison").click();
  await button("Review my preferences").click();
  await expect(preference).toHaveValue("saturday");
  await preference.selectOption("sunday");
  await button("Save changes").click();
  await button("Plan").click();
  await button("Review my starting week").click();
  await expect(page.getByRole("table", { name: "Your five-day starting schedule" })).toBeVisible();
});

test("optional outings preserve five required runs through the next approval", async ({ page }) => {
  test.setTimeout(testingBeta ? 210_000 : 150_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await checkOptionalFiveDayWeek(page, () => completeEstablishedProfile(page));
});

for (const days of [3, 4] as const) {
  test("marathon choice from the same six-week routine selects " + days + " days", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await checkMarathonChoice(page, days);
  });
}

for (const realClock of [true, false]) {
  test("seven-day maintenance " + (realClock ? "saves through the callable" : "repeats after a full week in Track"), async ({ page }) => {
    test.setTimeout(150_000);
    await page.setViewportSize({ width: 390, height: 844 });
    await checkSevenDayWeek(page, () => completeEstablishedProfile(page, "16", false), realClock);
  });
}

test("an established runner chooses a dated five-day week from ordinary setup and sees the same workouts after reload", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await completeEstablishedProfile(page);
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  await expect(page.getByRole("dialog", { name: "Training Check" })).toBeVisible();
  const schedule = page.getByRole("table", { name: "Your five-day starting schedule" });
  await expect(schedule).toContainText("24 mi");
  await page.getByLabel("Wednesday distance").selectOption("25");
  await expect(schedule.getByRole("row", { name: /Wednesday/ })).toContainText("4 mi");
  await expect(schedule.getByRole("row", { name: /Weekly total/ })).toContainText("25 mi");
  const dates = await schedule.locator("tbody time").evaluateAll(times => times.map(time => time.getAttribute("datetime")!));
  const minutes = page.getByLabel(/Usual elapsed minutes for four easy miles/);
  await minutes.fill("44");
  expect(await minutes.evaluate(input => parseFloat(getComputedStyle(input).fontSize))).toBeGreaterThanOrEqual(16);
  await page.getByLabel(/These five days/).check();
  await acceptWeekWithDelayedCalendar(page, button("Accept my 25-mile week"), "internalFiveDayAccountWeek", dates[0]);
  const home = page.locator(".next-workout-summary");
  await expect(home.locator("time")).toHaveAttribute("datetime", dates[0]);
  await expect(home).toContainText("4 mi");
  await expect(page.getByRole("dialog", {name: "Training Check"})).toHaveCount(0);
  await button("Plan").click();
  await expect(page.locator(".plan-container").getByText("Five-day training", { exact: true })).toBeVisible();
  await expect(page.getByText("No training plan yet.", { exact: false })).toHaveCount(0);
  await page.reload();
  await button("Track").click();
  const options = page.getByRole("combobox", { name: "Planned workout", exact: true }).getByRole("option");
  await expect(options).toHaveCount(6);
  const ids = await options.evaluateAll(items => items.map(item => (item as HTMLOptionElement).value).filter(Boolean));
  expect(ids.sort()).toEqual(dates.map(date => `development-five-day/outing-${date}`));
});

test("a fifth day is saved by the signed-in callable without a controlled clock", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await checkSplitCallable(page);
});

test("a four-day runner tries a fifth day and reviews recovery before choosing pickups", async ({ page }) => {
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await checkFifthDay(page);
});

for (const miles of [30, 32] as const) {
  test("a fifth-day split keeps week three easy at " + miles + " miles", async ({ page }) => {
    test.setTimeout(180_000);
    await page.setViewportSize({ width: 390, height: 844 });
    await checkFifthDay(page, true, miles);
  });
}

test("a runner tries a fifth day, opts in later and keeps recovery easy", async ({ page }) => {
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await checkFifthDay(page, true);
});

test("four-day base keeps a Saturday long day through the signed-in callable", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await checkFourDayBase(page);
});

for (const effort of ["comfortable", "hard"] as const) {
  test("four-day travel with " + effort + " efforts", async ({ page }) => {
    test.setTimeout(180_000);
    await page.setViewportSize({ width: 390, height: 844 });
    await checkFourDayRecovery(page, effort);
  });
}

for (const priority of ["longRun", "weeklyMiles"] as const) {
  test("four-day marathon from a fresh profile through a one-week change for " + priority, async ({ page }) => {
    test.setTimeout(210_000);
    await page.setViewportSize({ width: 390, height: 844 });
    await checkFourDayTraining(page, priority);
  });
}

test("five-day marathon from personal setup through the first Training Check", async ({ page }) => {
  test.setTimeout(210_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await checkFiveDayMarathon(page, () => completeEstablishedProfile(page, "12"));
});

test("a shortened match survives reload and correction without logging twice", async ({page}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await completeEstablishedProfile(page);
  await checkShortenedRun(page);
});

test("an established runner logs a full elapsed week and approves the next week in the everyday app", async ({page}) => {
  await completeEstablishedProfile(page);
  await checkEstablishedWeekHandoff(page);
});

test("a beginner logs three weeks from first setup through the first base-week check-in", async ({page}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  test.setTimeout(180_000);
  await checkRunWalkBaseHandoff(page);
});

test("a shortened timed run can be corrected while the unlogged outing stays unanswered", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await checkTwoDayTravelWeek(page, true);
});

test("a two-day runner logs one outing, misses one for travel and keeps their usual week", async ({page}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await checkTwoDayTravelWeek(page);
});

const approvalEndpoint = testingBeta ? "**/foundingTraining" : "**/internalFiveDayAccountWeek";
function isApproval(request: Request) {
  if (request.method() !== "POST") return false;
  const { data } = request.postDataJSON();
  return (testingBeta ? data.request : data)?.action === "save";
}

test("a failed approval stays unconfirmed until the runner can reload their week", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await completeEstablishedProfile(page);
  const dialog = page.getByRole("dialog", { name: "Training Check" });
  const confirm = dialog.getByLabel(/These five days/);
  await confirm.check();
  let attempts = 0;
  await page.route(approvalEndpoint, async route => {
    const request = route.request();
    if (isApproval(request)) {
      attempts++;
      await route.abort("internetdisconnected");
      return;
    }
    await route.fallback();
  });
  await dialog.getByRole("button", { name: "Accept my 24-mile week" }).click();
  await expect(dialog.getByRole("alert")).toContainText("could not be confirmed");
  await expect(page.locator(".next-workout-summary")).not.toContainText("Week saved");
  await dialog.getByRole("button", { name: "Reload saved week" }).click();
  await expect(confirm).toBeVisible();
  await expect(confirm).not.toBeChecked();
  expect(attempts).toBe(1);
});

test("losing a successful approval reply recovers the saved calendar without a second approval", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await completeEstablishedProfile(page);
  const dialog = page.getByRole("dialog", { name: "Training Check" });
  await dialog.getByLabel(/These five days/).check();
  const firstDate = await dialog.locator("tbody time").first().getAttribute("datetime");
  let attempts = 0;
  await page.route(approvalEndpoint, async route => {
    const request = route.request();
    if (!isApproval(request)) {
      await route.fallback();
      return;
    }
    attempts++;
    // Hold the calendar so the runner sees the uncertain outcome before the saved dates arrive.
    await setCalendarDelivery(page, false);
    await expect(dialog.getByRole("status").filter({ hasText: /Saving/ })).toHaveCount(1);
    if (beta) {
      beta.dropNextSaveReply();
      return route.fallback();
    }
    const reply = await route.fetch();
    expect(reply.ok()).toBe(true);
    await route.abort("connectionreset");
  });
  const home = page.locator(".next-workout-summary");
  try {
    await dialog.getByRole("button", { name: "Accept my 24-mile week" }).click();
    await expect(dialog.getByRole("alert")).toContainText("could not be confirmed", { timeout: 15_000 });
    await expect(home).not.toContainText("Week saved");
  } finally {
    await setCalendarDelivery(page, true);
  }
  await page.reload();
  await expect(home.locator("time")).toHaveAttribute("datetime", firstDate!, { timeout: 15_000 });
  await expect(dialog).toHaveCount(0);
  // Home can show the date before the full five-day calendar has reloaded.
  await page.getByRole("button", { name: "Plan", exact: true }).click();
  await expect(page.locator(".plan-container").getByText("Five-day training", { exact: true })).toBeVisible();
  expect(attempts).toBe(1);
});

test("a returning runner builds from one Track run through the first base check-in", async ({ page }) => {
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await checkReturnCalendar(page);
});

for (const source of ["trainingFirstBaseWeek", "trainingReturnWeek"] as const) {
  test("three-day marathon from " + source + " restores the accepted schedule", async ({ page }) => {
    test.setTimeout(180_000);
    await page.setViewportSize({ width: 390, height: 844 });
    await checkMarathonHandoff(page, email, source);
  });
}

async function acceptReportedBase(page: Page, hour: boolean) {
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  const see = expect.configure({ timeout: 30_000 });
  await page.getByRole("radio", { name: "I run consistently now" }).check();
  await page.getByRole("spinbutton", { name: /consecutive weeks/ }).fill("6");
  await page.getByRole("spinbutton", { name: /current week/ }).fill(hour ? "12" : "6");
  await page.getByRole("spinbutton", { name: /days per week/ }).fill("3");
  await page.getByRole("spinbutton", { name: /longest recent continuous/ }).fill(hour ? "6" : "2");
  for (const day of ["Tue", "Thu", "Sun"]) await page.getByRole("checkbox", { name: day, exact: true }).check();
  await page.getByRole("combobox", { name: "Preferred long-run day" }).selectOption("sunday");
  await button("Complete setup").click();
  await button("Back to Home").click();
  await button("Plan").click();
  await see(button("Create plan proposal")).toHaveCount(0);
  await button("Review my starting week").click();
  const dialog = page.getByRole("dialog", { name: "Training Check" });
  for (const day of ["Tuesday", "Thursday", "Sunday"]) {
    await dialog.getByLabel(day + " minutes").fill(!hour ? "20" : day === "Sunday" ? "60" : "30");
  }
  await see(dialog.getByLabel("Longer outing day")).toHaveValue("sunday");
  await dialog.getByLabel("How do you usually run?").selectOption("continuous");
  const history = dialog.getByRole("group", { name: "Your last three completed weeks" }).getByRole("combobox");
  for (const [i, outcome] of ["comfortable_full", "travel_miss", "comfortable_full"].entries()) {
    await history.nth(i).selectOption(outcome);
  }
  await dialog.getByLabel("Could you comfortably repeat your usual week?").selectOption("true");
  await dialog.getByLabel("Do you feel ready to build?").selectOption("true");
  await dialog.getByLabel(/Any unusual pain/).selectOption("clear");
  await button("Review first base week").click();
  await see(dialog).toContainText(hour ? "122 min" : "62 min");
  await button("Accept this week").click();
  await see(dialog).toHaveCount(0);
  await see(page.locator(".next-workout-summary")).toContainText(hour ? "30 min" : "20 min");
  return { button, see, dialog };
}

test("an established three-day runner can return from Plan and use pre-install training", async ({ page }) => {
  test.skip(!testingBeta, "The personal Plan entry replaces the legacy builder in beta.");
  const { button, see } = await acceptReportedBase(page, false);
  await page.reload();
  await button("Plan").click();
  await see(page.locator(".plan-container")).toContainText("22 min");
});

for (const scenario of ["delayed check-in", "comfortable hour"] as const) {
  test("an established three-day runner continues after a " + scenario, async ({ page }) => {
    test.skip(!testingBeta, "The personal calendar requires the beta app.");
    test.setTimeout(180_000);
    await page.setViewportSize({ width: 390, height: 844 });
    const clock = await installTrainingClock(page);
    try {
      await clock.set("2026-11-09");
      const { button, see, dialog } = await acceptReportedBase(page, scenario === "comfortable hour");
      const check = dialog.getByRole("region", { name: /^(First base|Base) week check-in$/ });
      async function review(date: string, choice: string, preview: string, next: string) {
        await clock.set(date);
        await button("Review my week").click();
        for (const day of ["Tuesday", "Thursday", "Sunday"]) {
          await check.getByRole("combobox", { name: new RegExp("^" + day + ",") }).selectOption("comfortable");
        }
        await check.getByLabel(/Any unusual pain/).selectOption("clear");
        if (choice === "resume") {
          await see(check.getByRole("list", { name: "Resume on these dates" })).toContainText(/Nov 24.*Nov 26.*Nov 29/);
          await check.getByLabel(/Have you kept running/).selectOption("yes");
        } else {
          if (choice === "start_bridge_familiar") await check.getByLabel(/Usual shorter Sunday/).fill("35");
          await check.getByLabel(/Schedule for next week|Longer outing next week/).selectOption(choice);
          await check.getByLabel(/Could you comfortably repeat/).selectOption("yes");
        }
        await button("Preview next week").click();
        await see(dialog).toContainText(preview);
        await button("Accept this week").click();
        await see(dialog).toBeHidden();
        await page.reload();
        await see(page.locator(".next-workout-summary time")).toHaveAttribute("datetime", next);
      }

      if (scenario === "delayed check-in") {
        await clock.set("2026-11-18");
        await button("Edit runner profile").click();
        await page.getByRole("spinbutton", { name: /current week/ }).fill("7");
        await button("Save changes").click();
        await see(page.getByRole("dialog")).toHaveCount(0);
        await review("2026-11-18", "resume", "Nov 29", "2026-11-24");
        await review("2026-11-30", "build", "24 min", "2026-12-01");
        await button("Track").click();
        const planned = page.getByRole("combobox", { name: "Planned workout", exact: true });
        for (const date of ["2026-11-15", "2026-11-29", "2026-12-06"]) {
          await see(planned.locator('option[value="development-learn-to-run/outing-' + date + '"]')).toBeAttached();
        }
        await see(planned.locator('option[value="development-learn-to-run/outing-2026-11-22"]')).toHaveCount(0);
        return;
      }

      await review("2026-11-16", "ease", "60 min", "2026-11-17");
      await review("2026-11-23", "start_bridge_familiar", "35 min", "2026-11-24");
      await review("2026-11-30", "repeat_bridge_long", "60 min", "2026-12-01");
      await clock.set("2026-12-06");
      await button("Review my week").click();
      await button("Compare a marathon date").click();
      await page.getByLabel(/Compare a race date/).fill("2027-04-25");
      await page.getByLabel(/Course cutoff/).fill("360");
      await button("Accept this full schedule").click();
      await see(dialog).toBeHidden();
      await page.reload();
      await button("Plan").click();
      const plan = page.locator(".plan-container");
      await see(plan).toContainText("Three-day marathon");
      const weeks = plan.getByLabel("Training week", { exact: true });
      await see(weeks.locator("option")).toHaveCount(20);
      await weeks.selectOption("20");
      await see(plan.getByRole("button", { name: /Race run/ }).locator('time[datetime="2027-04-25"]')).toBeVisible();
    } finally {
      await clock.close();
    }
  });
}
