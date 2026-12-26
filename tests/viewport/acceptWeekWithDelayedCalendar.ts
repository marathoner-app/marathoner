import { expect, type Locator, type Page, type Route } from "@playwright/test";

export async function setCalendarDelivery(page: Page, enabled: boolean) {
  await page.evaluate(async (resume) => {
    const fixturePath = "/tests/viewport/trainingFirstFirebaseClient.ts";
    const fixture = await import(fixturePath);
    await fixture.setCalendarDelivery(resume);
  }, enabled);
}

export async function acceptWeekWithDelayedCalendar(page: Page, accept: Locator, endpoint: string, nextDate: string, refresh = false) {
  // Keep the evidence current while the runner is deciding. Delay only the calendar
  // delivery after the callable starts, before its response can reach the app.
  const target = process.env.TRAINING_TEST_BUILD ? "foundingTraining" : endpoint;
  const pattern = "**/" + target;
  function isSave(data: { request?: { action?: string }; action?: string }) {
    return (data.request ?? data).action === "save";
  }
  let saves = 0;
  const delayCalendar = async (route: Route) => {
    if (route.request().method() === "POST" && isSave(route.request().postDataJSON().data)) {
      saves++;
      await setCalendarDelivery(page, false);
    }
    await route.fallback();
  };
  await page.route(pattern, delayCalendar);
  const home = page.locator(".next-workout-summary");
  const updating = home.locator('[role="status"]');
  const observation = await accept.evaluateHandle(button => {
    const emptyHeadings: string[] = [];
    const observer = new MutationObserver(() => {
      const heading = document.querySelector(".next-workout-summary h2")?.textContent;
      if (heading === "No active plan yet" || heading === "No upcoming planned workouts") emptyHeadings.push(heading);
    });
    // Before the click, an empty calendar is legitimate. Observe every DOM commit from acceptance onwards.
    button.addEventListener("click", () => observer.observe(document.body, {
      subtree: true, childList: true, characterData: true,
    }), { capture: true, once: true });
    return { observer, emptyHeadings };
  });
  try {
    const saved = page.waitForResponse(response => response.url().endsWith("/" + target)
      && response.request().method() === "POST" && response.ok() && isSave(response.request().postDataJSON().data), { timeout: 20_000 });
    await accept.click();
    await saved;
    // Wait for the saved decision to render while Firestore is still serving the old calendar.
    await expect(accept).toHaveCount(0);
    await expect(updating).toHaveText("Week saved. Updating your next workout…");
    await expect(page.getByRole("dialog", { name: "Training Check" })).toHaveCount(0);
    const retry = home.getByRole("button", { name: "Refresh calendar" });
    await expect(retry).toHaveCount(0);
    if (refresh) {
      await retry.click({ timeout: 15_000 });
      await expect(retry).toHaveCount(0);
      await expect(updating).toContainText("Week saved");
    }
  } finally {
    await setCalendarDelivery(page, true);
    await page.unroute(pattern, delayCalendar);
  }
  await expect(home.locator("time")).toHaveAttribute("datetime", nextDate);
  expect(saves).toBe(1);
  expect(await observation.evaluate(({ observer, emptyHeadings }) => {
    observer.disconnect();
    return emptyHeadings;
  })).toEqual([]);
  await observation.dispose();
}
