import { expect, test, type Locator } from "@playwright/test";

const url = "tests/viewport/fiveDayOpening.html";
const stat = (week: Locator, name: string) =>
  week.locator("dl > div").filter({ has: week.page().getByText(name, { exact: true }) }).locator("dd");

test.use({ viewport: { width: 390, height: 844 } });

test("the new fifth day comes from a split, and only actual optional miles count", async ({ page }) => {
  await page.goto(url);
  const table = page.getByRole("table", { name: "Opening week comparison" });
  const cells = (day: RegExp) => table.getByRole("row", { name: day }).getByRole("cell");
  await expect(cells(/Tuesday/)).toHaveText(["6 mi", "4 mi", "−2 mi"]);
  await expect(cells(/Wednesday/)).toHaveText(["0 mi", "2 mi", "+2 mi"]);
  await expect(cells(/Sunday/)).toHaveText(["12 mi", "12 mi", "0 mi"]);
  await expect(cells(/Weekly total/)).toHaveText(["30 mi", "30 mi", "0 mi"]);
  const chosen = page.getByRole("region", { name: "Chosen practice week" });
  await expect(chosen).toHaveCount(0);
  await page.getByRole("button", { name: "Choose this opening" }).click();
  await expect(stat(chosen, "Required runs completed")).toHaveText("0/5");
  await chosen.getByRole("button", { name: "Log five required runs as planned" }).click();
  await expect(stat(chosen, "Required runs completed")).toHaveText("5/5");
  await expect(stat(chosen, "Actual mileage")).toHaveText("30 mi");
  await chosen.getByLabel("Add Monday as an optional run").check();
  await expect(stat(chosen, "Optional mileage")).toHaveText("0 mi");
  await chosen.getByLabel("Monday optional miles").fill("2");
  await chosen.getByLabel("Friday optional miles").fill("2");
  await expect(stat(chosen, "Actual mileage")).toHaveText("34 mi");
  await expect(stat(chosen, "Required runs completed")).toHaveText("5/5");
  await chosen.getByLabel("Completed Tuesday as planned").uncheck();
  await expect(stat(chosen, "Actual mileage")).toHaveText("30 mi");
  await expect(stat(chosen, "Required runs completed")).toHaveText("4/5");
  const noOverflow = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
  expect(noOverflow).toBe(true);
});

test("the 24-mile choice and its log survive comparing a week that no longer fits", async ({ page }) => {
  await page.goto(url + "?start=seven");
  const table = page.getByRole("table", { name: "Opening week comparison" });
  const cells = (day: RegExp) => table.getByRole("row", { name: day }).getByRole("cell");
  await expect(cells(/Weekly total/)).toHaveText(["30 mi", "24 mi", "−6 mi"]);
  await page.getByRole("button", { name: "Choose this opening" }).click();
  const chosen = page.getByRole("region", { name: "Chosen practice week" });
  await chosen.getByRole("button", { name: "Log five required runs as planned" }).click();
  await page.getByRole("button", { name: "Compare 30 miles" }).click();
  for (const [day, expected] of [
    [/Tuesday/, ["4 mi", "6 mi", "+2 mi"]],
    [/Wednesday/, ["3 mi", "4 mi", "+1 mi"]],
    [/Thursday/, ["4 mi", "6 mi", "+2 mi"]],
    [/Saturday/, ["4 mi", "5 mi", "+1 mi"]],
    [/Sunday/, ["9 mi", "9 mi", "0 mi"]],
  ] as const) await expect(cells(day)).toHaveText([...expected]);
  await page.getByLabel("Limit Thursday to 45 minutes").check();
  await expect(page.getByRole("status").filter({ hasText: /Thursday/ })).toContainText(/60 minutes.*45 minutes/);
  await expect(page.getByRole("button", { name: "Choose this opening" })).toBeDisabled();
  await expect(stat(chosen, "Actual mileage")).toHaveText("24 mi");
  await expect(stat(chosen, "Required runs completed")).toHaveText("5/5");
  await page.getByRole("button", { name: "Keep five familiar distances" }).click();
  await expect(page.getByRole("button", { name: "Opening chosen" })).toBeVisible();
  await expect(cells(/Sunday/)).toHaveText(["9 mi", "9 mi", "0 mi"]);
  await page.reload();
  await expect(chosen).toHaveCount(0);
  await expect(cells(/Weekly total/)).toHaveText(["30 mi", "24 mi", "−6 mi"]);
});

test("a seven-day runner can choose the 30-mile alternative only after inspecting it", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(url);
  await page.getByRole("button", { name: "Seven-day runner" }).click();
  await page.getByRole("button", { name: "Compare 30 miles" }).click();
  const chosen = page.getByRole("region", { name: "Chosen practice week" });
  await expect(chosen).toHaveCount(0);
  await page.getByRole("button", { name: "Choose this opening" }).click();
  await expect(chosen.getByRole("heading")).toContainText("30 mi");
  await chosen.getByLabel("Monday optional miles").fill("2.1");
  await chosen.getByLabel("Friday optional miles").fill("2.2");
  await expect(stat(chosen, "Actual mileage")).toHaveText("4.3 mi");
  await expect(stat(chosen, "Required runs completed")).toHaveText("0/5");
});
