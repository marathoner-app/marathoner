import { expect, test } from "@playwright/test";

const url = "tests/viewport/fiveDayOpening.html";
test.use({ viewport: { width: 390, height: 844 } });

test("a weekday limit that fits week one lists the later conflicts before choosing", async ({ page }) => {
  await page.goto(url);
  await page.getByRole("button", { name: "Review the 20-week calendar" }).click();
  const calendar = page.getByRole("region", { name: "Five-day marathon calendar rehearsal" });
  await expect(calendar.getByRole("table", { name: "Week 1 required outings" })
    .getByRole("row", { name: /Sun, Jan 10, 2027/ })).toContainText("12 mi");
  const fit = calendar.getByRole("region", { name: "Full calendar fit" });
  const choose = fit.getByRole("button", { name: "Choose this 20-week practice calendar" });
  await expect(choose).toBeEnabled();
  await fit.getByLabel("Use a 60-minute Thursday limit for all 20 weeks").check();
  await expect(choose).toBeDisabled();
  const conflicts = fit.getByRole("listitem");
  await expect(conflicts.first()).toContainText(/Week 7.*2027-02-18.*70 minutes/);
  await expect(conflicts.filter({ hasText: /Week 15.*2027-04-15/ })).toContainText("80 minutes");
  await expect(conflicts.filter({ hasText: /Week 1,/ })).toHaveCount(0);
  await fit.getByLabel(/Recent elapsed pace available/).uncheck();
  await expect(fit.getByRole("listitem")).toContainText([/pace/i]);
  await expect(choose).toBeDisabled();
  await fit.getByLabel(/Recent elapsed pace available/).check();
  await fit.getByLabel("Use a 60-minute Thursday limit for all 20 weeks").uncheck();
  await choose.click();
  await expect(fit.getByRole("status")).toContainText("Calendar chosen");
  await page.reload();
  await expect(page.getByRole("status").filter({ hasText: "Calendar chosen" })).toHaveCount(0);
});

test("the overview and week selector show all 20 weeks and keep the marathon separate", async ({ page }) => {
  await page.goto(url + "?calendar=1");
  const calendar = page.getByRole("region", { name: "Five-day marathon calendar rehearsal" });
  await expect(calendar).toContainText("Unreviewed draft");
  await expect(calendar).toContainText("Week two repeats the opening.");
  await expect(calendar.locator("dl > div").filter({ hasText: "Busiest training week" })).toContainText("42 mi");
  await calendar.getByText("Show all 20 weeks", { exact: true }).click();
  const weeks = calendar.getByRole("list", { name: "Full five-day calendar" }).getByRole("listitem");
  await expect(weeks).toHaveCount(20);
  await expect(weeks.nth(15)).toContainText("Recovery");
  await expect(weeks.nth(17)).toContainText("Taper");
  await expect(weeks.nth(18)).toContainText("Taper");
  await expect(weeks.last()).toContainText("26.2 mi race");
  const selector = calendar.getByLabel("Week to inspect");
  await selector.selectOption("17");
  await expect(calendar.getByRole("table").getByRole("row", { name: /Sun, May 2, 2027/ })).toContainText("20 mi");
  await selector.selectOption("20");
  await expect(calendar.getByRole("table").getByRole("row", { name: /May 23/ })).toContainText("Marathon");
  await expect(calendar).toContainText("Week 20 totals 10 training miles");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("a seven-day runner keeps the chosen 24 miles and actual log while examining the race plan", async ({ page }) => {
  await page.goto(url + "?start=seven");
  await page.getByRole("button", { name: "Choose this opening" }).click();
  const log = page.getByRole("region", { name: "Chosen practice week" });
  await log.getByRole("button", { name: "Log five required runs as planned" }).click();
  await log.getByLabel("Monday optional miles").fill("2");
  await page.getByRole("button", { name: "Review the 20-week calendar" }).click();
  const calendar = page.getByRole("region", { name: "Five-day marathon calendar rehearsal" });
  await expect(calendar).toContainText("Your longer-term goal is 30 miles per week.");
  await expect(calendar).toContainText("Your chosen practice opening stays at 24 miles.");
  await expect(calendar.getByRole("listitem").filter({ hasText: "Sunday long run" })).toContainText(/12.*9/);
  await expect(calendar.getByRole("button", { name: "Choose this 20-week practice calendar" })).toBeDisabled();
  await log.getByLabel("Friday optional miles").fill("2");
  await expect(log).toContainText("5/5");
  await expect(log).toContainText("28 mi");
  await calendar.getByRole("button", { name: "See the familiar 24-mile opening" }).click();
  await expect(page.getByRole("heading", { name: "24 mi on five days" })).toBeVisible();
  await expect(log).toContainText("28 mi");
});

test("the seven-day runner keeps the same pace evidence and limit when returning to a chosen opening", async ({ page }) => {
  await page.goto(url + "?start=seven");
  await page.getByRole("button", { name: "Choose this opening" }).click();
  const log = page.getByRole("region", { name: "Chosen practice week" });
  await log.getByRole("button", { name: "Log five required runs as planned" }).click();
  await page.getByRole("button", { name: "Review the 20-week calendar" }).click();
  const fit = page.getByRole("region", { name: "Full calendar fit" });
  await fit.getByLabel("Use a 45-minute Thursday limit for all 20 weeks").check();
  await fit.getByLabel(/Recent elapsed pace available/).uncheck();
  await fit.getByRole("button", { name: "See the familiar 24-mile opening" }).click();
  const opening = page.getByRole("region", { name: "Opening preview" });
  await expect(opening.getByRole("status")).toContainText(/pace is needed.*45-minute limit/);
  const story = page.getByRole("region", { name: "Seven days down to five" });
  await expect(story.getByLabel("Limit Thursday to 45 minutes")).toBeChecked();
  await expect(story.getByLabel(/Use the example runner’s recent elapsed pace/)).not.toBeChecked();
  await expect(log).toContainText("24 mi");
  await expect(log).toContainText("5/5");
  await story.getByLabel(/Use the example runner’s recent elapsed pace/).check();
  await expect(opening.getByRole("status")).toHaveCount(0);
  await expect(opening.getByRole("button", { name: "Opening chosen" })).toBeVisible();
  await page.getByRole("button", { name: "Review the 20-week calendar" }).click();
  await expect(fit.getByLabel(/Recent elapsed pace available/)).toBeChecked();
});

test("the four-day split opening uses the limits edited in the full calendar", async ({ page }) => {
  await page.goto(url + "?calendar=1");
  const fit = page.getByRole("region", { name: "Full calendar fit" });
  await fit.getByLabel("Use a 60-minute Thursday limit for all 20 weeks").check();
  await page.getByRole("button", { name: "Return to the opening week" }).click();
  const story = page.getByRole("region", { name: "Four days up to five" });
  const opening = page.getByRole("region", { name: "Opening preview" });
  await expect(story.getByLabel("Limit Thursday to 60 minutes")).toBeChecked();
  await expect(opening.getByRole("button", { name: "Choose this opening" })).toBeEnabled();
  await story.getByLabel(/Use the example runner’s recent elapsed pace/).uncheck();
  await expect(opening.getByRole("button", { name: "Choose this opening" })).toBeDisabled();
  await expect(opening.getByRole("status")).toContainText(/pace is needed.*60-minute limit/);
  await story.getByLabel(/Use the example runner’s recent elapsed pace/).check();
  await expect(opening.getByRole("button", { name: "Choose this opening" })).toBeEnabled();
});
