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

test("each later save changes just one long run, requires a new report, and stops at the final build date", async ({page}) => {
  await page.goto(url + "&week9=repeat");
  const view = comparison(page);
  const check = page.getByRole("region", { name: "Marathon Training Check" });
  const summaries = schedule(page).locator("summary");
  const initial = await summaries.allTextContents();
  expect(initial).toHaveLength(20);
  const expected = [...initial];
  const advance = page.getByRole("button", {name: "Advance one training week"});
  const open = view.getByRole("button", {name: "Review next longer outing"});
  for (const [week, choice, total] of [[11, 95, 175], [13, 95, 175], [15, 115, 200], [17, 135, 220]]) {
    await open.click();
    await view.getByRole("radio", {name: `${week === 13 ? "Repeat" : "Try"} ${choice} minutes`, exact:true}).check();
    await expect(summaries).toHaveText(expected);
    await view.getByRole("button", {name: "Save this outing"}).click();
    expected[week - 1] = initial[week - 1].replace(/\d+ training min$/, total + " training min");
    await expect(summaries).toHaveText(expected);
    await page.getByRole("button", {name:"Reopen practice calendar"}).click();
    await expect(view.getByRole("heading", {name: "Saved longer outing"})).toBeVisible();
    await expect(summaries).toHaveText(expected);
    await expect(open).toHaveCount(0);
    for (const n of [week, week + 1]) {
      await advance.click();
      await expect(check.getByLabel("Training week")).toHaveValue(String(n));
      const outcomes = check.getByRole("combobox", {name:/^Outcome for /});
      await expect(outcomes).toHaveCount(3);
      for (const outing of await outcomes.all()) await outing.selectOption("comfortable");
      await check.getByLabel("Any pain or unusual symptoms?").selectOption("clear");
      if (n !== week && week < 17) await check.getByLabel(/feel back to your usual running/).selectOption("yes");
      await check.getByRole("button", {name:"Preview Training Check"}).click();
      await expect(open).toHaveCount(0);
      await check.getByRole("button", {name:"Save weekly report"}).click();
      await expect(check.getByRole("heading", {name:"Saved weekly report"})).toBeVisible();
      await expect(summaries).toHaveText(expected);
    }
  }
  await expect(view.getByRole("heading", {name:"No further build targets to change"})).toBeVisible();
  await expect(open).toHaveCount(0);
  await expect(page.getByText(/^Your race is/)).toContainText("Mar 14, 2027");
});
