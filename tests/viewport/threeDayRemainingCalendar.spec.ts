import { expect, test } from "@playwright/test";

const fixture = "tests/viewport/threeDayTrainingCheck.html?start=remaining";
test.use({ viewport: { width: 390, height: 844 } });

for (const { choice, next, last, race } of [
  { choice: 60, next: 75, last: 155, race: "Apr 25, 2027" },
  { choice: 75, next: 95, last: 175, race: "Apr 11, 2027" },
]) {
  test(`compares the remaining five longer Sundays from a confirmed ${choice} minutes without changing the saved race or week 9`, async ({ page }) => {
    await page.goto(`${fixture}&choice=${choice}`);
    const comparison = page.getByRole("region", { name: "What fits before race day?" });
    await expect(comparison).toContainText("Dec 27, 2026");
    await expect(comparison).toContainText("84 days");
    const table = comparison.getByRole("table", { name: "Longer outings before taper" });
    const rows = table.getByRole("row");
    await expect(rows).toHaveCount(6);
    await expect(rows.nth(1).getByRole("cell").last()).toContainText(`${next} min`);
    await expect(rows.nth(5).getByRole("cell").last()).toContainText(`${last} min`);
    await expect(table.getByText("Measured outing", { exact: true })).toHaveCount(3);
    await comparison.getByText("Compare a later race date", { exact: true }).click();
    await expect(comparison.getByText(race, { exact: false }).first()).toBeVisible();
    await comparison.getByText("Hold my familiar week", { exact: true }).click();
    await expect(comparison).toContainText(/95 (training )?min/);
    await page.getByRole("button", { name: "Reopen practice calendar" }).click();
    await expect(comparison).toBeVisible();
    await expect(page.getByText(/^Your race is/)).toContainText("Mar 14, 2027");
    await expect(page.locator("summary").filter({hasText: /^Week 9 ·/})).toContainText("210 training min");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  });
}

for (const stage of ["selected", "unknown"]) {
  test(`withholds further increases when the evidence is ${stage}`, async ({ page }) => {
    await page.goto(`${fixture}&choice=75&evidence=${stage}`);
    const comparison = page.getByRole("region", { name: "What fits before race day?" });
    await expect(comparison).toContainText("75 minutes");
    await expect(comparison.getByRole("table")).toHaveCount(0);
    await expect(comparison.getByText("Compare a later race date", { exact: true })).toHaveCount(0);
    await expect(page.getByText(/^Your race is/)).toContainText("Mar 14, 2027");
  });
}
