import { expect, test, type Page } from "@playwright/test";

test.use({ viewport: { width: 390, height: 844 } });
const fixture = "tests/viewport/threeDayTrainingCheck.html";
const check = (page: Page) => page.getByRole("region", { name: "Marathon Training Check" });
const result = (page: Page) => check(page).getByRole("region", { name: "Weekly check result" });
const weekFive = (page: Page) => page.locator("summary").filter({ hasText: /^Week 5 ·/ });

async function fillWeek(page: Page, sunday: "travel_miss" | "difficult" | "comfortable") {
  const outings = check(page).getByRole("combobox", { name: /^Outcome for / });
  await expect(outings).toHaveCount(3);
  await outings.nth(0).selectOption("comfortable");
  await outings.nth(1).selectOption("comfortable");
  await outings.nth(2).selectOption(sunday);
  await check(page).getByLabel("Any pain or unusual symptoms?").selectOption("clear");
}
const preview = (page: Page) => check(page).getByRole("button", { name: "Preview Training Check" }).click();
const save = (page: Page) => check(page).getByRole("button", { name: "Save weekly report" }).click();
const reopen = (page: Page) => page.getByRole("button", { name: "Reopen practice calendar" }).click();

test("a travel report survives reopening without changing a target until the runner applies it", async ({ page }) => {
  await page.goto(fixture);
  await expect(check(page).getByLabel("Training week")).toHaveValue("3");
  await fillWeek(page, "travel_miss");
  await preview(page);
  await expect(result(page)).toContainText("2 of 3");
  await expect(result(page)).toContainText(/Nov 22, 2026 stays at 30/);
  await expect(result(page)).toContainText(/95 min.*60 min/);
  await expect(result(page)).toContainText(/165 to 130/);
  await save(page);
  await reopen(page);
  await expect(check(page).getByLabel(/Outcome for Sun/)).toHaveValue("travel_miss");
  await expect(weekFive(page)).toContainText("165 training min");
  await check(page).getByRole("button", { name: "Keep current schedule" }).click();
  await expect(weekFive(page)).toContainText("165 training min");
  await reopen(page);
  await check(page).getByRole("button", { name: "Apply this change" }).click();
  await reopen(page);
  await expect(weekFive(page)).toContainText("130 training min");
  await weekFive(page).click();
  const rows = page.getByRole("list", { name: "Week 5 outings" }).getByRole("listitem");
  await expect(rows.nth(0)).toContainText(/Tue, Nov 24.*30 min/);
  await expect(rows.nth(1)).toContainText(/Thu, Nov 26.*40 min/);
  await expect(rows.nth(2)).toContainText(/Sun, Nov 29.*60 min.*Run 180 sec \/ walk 60 sec/);
  await expect(page.getByLabel("Week-specific changes")).toContainText(/Week 15.*Week 17/);
  await expect(page.getByText(/Your race is/)).toContainText("Mar 14, 2027");
  await expect(check(page).getByRole("button", { name: "Apply this change" })).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test("a hard completed Sunday earns full credit and waits for the runner's recovery answer after the lighter week", async ({ page }) => {
  await page.goto(fixture);
  await fillWeek(page, "difficult");
  await preview(page);
  await expect(result(page)).toContainText(/3 of 3/);
  await expect(result(page)).toContainText(/recovery/);
  await expect(result(page)).not.toContainText("Suggested repeat");
  await save(page);
  await page.getByRole("button", { name: "Advance one training week" }).click();
  await expect(check(page).getByLabel("Training week")).toHaveValue("4");
  await fillWeek(page, "comfortable");
  await preview(page);
  await expect(result(page)).toContainText(/3 of 3/);
  await expect(result(page)).not.toContainText("Suggested repeat");
  await check(page).getByLabel(/feel back to your usual running/).selectOption("no");
  await preview(page);
  await expect(result(page)).not.toContainText("Suggested repeat");
  await save(page);
  await reopen(page);
  await expect(check(page).getByLabel(/feel back to your usual running/)).toHaveValue("no");
  await check(page).getByLabel(/feel back to your usual running/).selectOption("yes");
  await preview(page);
  await expect(result(page)).toContainText("Suggested repeat 60 min");
  await expect(weekFive(page)).toContainText("165 training min");
});

test("missing and partial reports cannot establish a comfortable longer duration", async ({ page }) => {
  await page.goto(fixture + "?start=opening");
  await preview(page);
  await expect(result(page)).toContainText("3 unreported");
  await fillWeek(page, "travel_miss");
  await preview(page);
  await expect(result(page)).toContainText(/no earlier.*comfortabl/i);
  await expect(result(page)).not.toContainText("Suggested repeat");
  await check(page).getByLabel(/Outcome for Sun/).selectOption("partial");
  await check(page).getByLabel("Any pain or unusual symptoms?").selectOption("concern");
  await preview(page);
  await expect(result(page)).toContainText(/2 of 3/);
  await expect(result(page)).toContainText(/pain|symptom/);
  await expect(result(page)).not.toContainText("Suggested repeat");
});

for (const [minutes, total] of [[60, 135], [75, 150]]) {
  test(`a recovered runner can choose ${minutes} minutes and reopen just that change`, async ({ page }) => {
    await page.goto(fixture + "?start=after-repeat");
    await expect(check(page).getByLabel("Training week")).toHaveValue("6");
    await fillWeek(page, "comfortable");
    const recovery = check(page).getByLabel(/feel back to your usual running/);
    await recovery.selectOption("no");
    await preview(page);
    await expect(result(page)).not.toContainText("115");
    await recovery.selectOption("yes");
    await preview(page);
    await expect(result(page)).toContainText("115");
    for (const expected of ["75", "60", "150", "135"]) await expect(result(page)).toContainText(expected);
    const choose = check(page).getByRole("button", { name: `Use ${minutes} minutes`, exact: true });
    await expect(choose).toHaveCount(0);
    await save(page);
    await reopen(page);
    const weekSeven = page.locator("summary").filter({ hasText: /^Week 7 ·/ });
    await expect(weekSeven).toContainText("190 training min");
    await choose.click();
    await reopen(page);
    await expect(weekSeven).toContainText(`${total} training min`);
    await weekSeven.click();
    const rows = page.getByRole("list", { name: "Week 7 outings" }).getByRole("listitem");
    await expect(rows.nth(0)).toContainText(/Tue, Dec 8.*30 min/);
    await expect(rows.nth(1)).toContainText(/Thu, Dec 10.*45 min/);
    await expect(rows.nth(2)).toContainText(new RegExp(`Sun, Dec 13.*${minutes} min`));
    await expect(weekFive(page)).toContainText("130 training min");
  });
}
