import { expect, test } from "@playwright/test";

for (const entry of ["setup", "training-check"]) {
  test(`offers J’s same dated base week through ${entry} at phone width`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`tests/viewport/firstBaseWeek.html?entry=${entry}`);
    await page.getByRole("button", { name: "Review first base week" }).click();
    const preview = page.getByRole("region", { name: "First base week preview" });
    await expect(preview).toContainText("2 of your recent weeks");
    await expect(preview).toContainText("62 minutes");
    await expect(preview.getByRole("listitem").filter({ hasText: "Wednesday" })).toContainText("22 min");
    for (const day of ["Monday", "Saturday"]) {
      await expect(preview.getByRole("listitem").filter({ hasText: day })).toContainText("20 min");
    }
    const schedule = await preview.getByRole("listitem").filter({ hasText: "Wednesday" }).innerText();
    await expect(preview).toContainText("Dec 9");
    await preview.getByRole("button", { name: "Accept this week" }).click();
    const accepted = page.getByRole("region", { name: "Accepted first base week" });
    await expect(accepted.getByRole("listitem").filter({ hasText: "Wednesday" })).toHaveText(schedule.replace(/\s+/gu, " "), { useInnerText: true });
    await expect(accepted).toContainText("Accepted for this preview session.");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  });
}
