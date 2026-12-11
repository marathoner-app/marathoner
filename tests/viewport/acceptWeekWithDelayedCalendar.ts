import { expect, type Locator, type Page } from "@playwright/test";

async function setCalendarDelivery(page: Page, enabled: boolean) {
  await page.evaluate(async (resume) => {
    const fixturePath = "/tests/viewport/trainingFirstFirebaseClient.ts";
    const fixture = await import(fixturePath);
    await fixture.setCalendarDelivery(resume);
  }, enabled);
}

export async function acceptWeekWithDelayedCalendar(page: Page, accept: Locator, endpoint: string, nextDate: string) {
  await setCalendarDelivery(page, false);
  const home = page.locator(".next-workout-summary");
  const updating = home.getByRole("status");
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
    const saved = page.waitForResponse(response => response.url().endsWith("/" + endpoint)
      && response.request().method() === "POST" && response.ok());
    await accept.click();
    await expect(updating).toHaveText("Updating your next workout…");
    await saved;
    // Wait for the saved decision to render while Firestore is still serving the old calendar.
    await expect(accept).toHaveCount(0);
    await expect(updating).toHaveText("Updating your next workout…");
  } finally {
    await setCalendarDelivery(page, true);
  }
  await expect(home.locator("time")).toHaveAttribute("datetime", nextDate);
  expect(await observation.evaluate(({ observer, emptyHeadings }) => {
    observer.disconnect();
    return emptyHeadings;
  })).toEqual([]);
  await observation.dispose();
}
