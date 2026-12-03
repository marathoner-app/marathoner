import { expect, test, type Page } from "@playwright/test";

test.use({ viewport: { width: 390, height: 844 } });
const url = "tests/viewport/threeDayTrainingCheck.html?start=later&choice=75";
const comparison = (page: Page) => page.getByRole("region", { name: "What fits before race day?" });
const schedule = (page: Page) => page.getByRole("region", { name: "Three-day calendar schedule" });

test("a runner who reopens during taper cannot use an old report to add a longer run", async ({page}) => {
  await page.goto(url + "&week9=repeat&view=taper");
  const view = comparison(page);
  await expect(view.getByRole("heading", {name: "No further build targets to change"})).toBeVisible();
  await expect(view.getByRole("button", {name: "Review next longer outing"})).toHaveCount(0);
  await expect(view.getByRole("table")).toHaveCount(0);
  await expect(schedule(page).locator("summary").nth(17)).toContainText("95 training min");
  await expect(page.getByText(/^Your race is/)).toContainText("Mar 14, 2027");
});

for (const example of [
  { choice: "repeat", next: 95, peak: 155, later: "Apr 25" },
  { choice: "step", next: 115, peak: 175, later: "Apr 11" },
]) {
  test(`compares the four remaining longer dates from the actual week 9 ${example.choice}`, async ({page}) => {
    await page.goto(url + "&week9=" + example.choice);
    const view = comparison(page);
    const rows = view.getByRole("table", {name: "Longer outings before taper"}).getByRole("row");
    await expect(rows).toHaveCount(5);
    await expect(rows.nth(1)).toContainText("Jan 10, 2027");
    await expect(rows.nth(1).getByRole("cell").last()).toContainText(`${example.next} min`);
    await expect(rows.nth(4).getByRole("cell").last()).toContainText(`${example.peak} min`);
    await expect(view).toContainText("50 days to taper");
    await view.getByText("Compare a later race date", { exact: true }).click();
    await expect(view.getByText(new RegExp(example.later)).first()).toBeVisible();
    await expect(page.getByText(/^Your race is/)).toContainText("Mar 14, 2027");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  });
}

for (const evidence of ["selected", "unknown"]) {
  test(`reopening a later check-in with ${evidence} evidence keeps the printed targets and offers no increase`, async ({page}) => {
    await page.goto(url + "&week9=repeat&evidence=" + evidence);
    await expect(comparison(page)).toBeVisible();
    const summaries = schedule(page).locator("summary");
    const original = await summaries.allTextContents();
    expect(original).toHaveLength(20);
    await expect(summaries.nth(8)).toContainText("150 training min");
    await expect(summaries.nth(10)).toContainText("235 training min");
    await expect(comparison(page).getByRole("button", {name: "Review next longer outing"})).toHaveCount(0);
    await page.getByRole("button", {name: "Reopen practice calendar"}).click();
    await expect(summaries).toHaveText(original);
    await expect(comparison(page).getByRole("button", {name: "Review next longer outing"})).toHaveCount(0);
    await expect(page.getByText(/^Your race is/)).toContainText("Mar 14, 2027");
  });
}
