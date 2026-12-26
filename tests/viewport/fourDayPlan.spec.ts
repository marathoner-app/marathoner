import { expect, test } from "@playwright/test";

test("reviews both compatible priorities and applies a change to just the selected week", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("tests/viewport/fourDayPlan.html");
  await page.getByRole("button", { name: "Load the 32-mile example" }).click();
  await page.getByRole("button", { name: "Compare four-day plans" }).click();

  const comparison = page.getByRole("region", { name: "Four-day plan comparison" });
  await expect(comparison).toContainText("32 miles in your usual week · about 320 min");
  await expect(comparison.getByRole("heading", { name: "Closer to your weekly miles" })).toBeVisible();
  await expect(comparison.getByRole("heading", { name: "Keeps your usual Sunday long run" })).toBeVisible();
  await comparison.getByRole("button", { name: /Review 35 miles with a 14-mile Sunday · similar/ }).click();
  const preview = page.getByRole("region", { name: "Calendar preview" });
  await expect(preview.getByLabel("Priority when a week gets busy")).toHaveValue("longRun");
  await expect(preview.getByRole("table", { name: "Opening and busiest training weeks" })).toContainText("41 mi");

  // Changing an intake answer invalidates the previous offer before it can be accepted.
  await page.getByLabel("Thursday limit (minutes, optional)").fill("75");
  await expect(preview).toHaveCount(0);
  await page.getByRole("button", { name: "Compare four-day plans" }).click();
  await expect(comparison.getByRole("button", { name: /Review 35 miles/ })).toHaveCount(0);
  await comparison.getByRole("button", { name: /Review 30 miles with a 12-mile Sunday · similar/ }).click();
  await preview.getByLabel("Priority when a week gets busy").selectOption("weeklyMiles");
  await preview.getByRole("button", { name: "Accept plan for this rehearsal" }).click();

  const accepted = page.getByRole("region", { name: "Accepted four-day plan" });
  const entry = accepted.getByRole("button", {name: "Review a schedule conflict"});
  await entry.click();
  const dialog = page.getByRole("dialog", {name: "Training Check"});
  const weekSelector = dialog.getByLabel("Week to check");
  await weekSelector.selectOption("6");
  const check = dialog.getByRole("region", { name: "One-week Training Check" });
  const days = check.locator(".check-day summary");
  await days.filter({ hasText: /^Thu,/ }).click();
  await check.getByLabel("Thursday time limit (minutes)").fill("60");
  await days.filter({ hasText: /^Tue,/ }).click();
  await check.getByLabel("Tuesday time limit (minutes)").fill("70");
  await check.getByLabel("Tuesday comfortable easy distance (miles)").fill("7");
  await days.filter({ hasText: /^Sat,/ }).click();
  await check.getByLabel("Saturday time limit (minutes)").fill("60");
  await days.filter({ hasText: /^Sun,/ }).click();
  await check.getByLabel("Sunday time limit (minutes)").fill("140");
  await check.getByLabel(/I feel recovered/).check();
  await check.getByRole("button", { name: "Preview this week’s change" }).click();
  const changes = check.getByRole("table", { name: "Week 6 changes" });
  await expect(changes.getByRole("row", { name: /Weekly total/ }).getByRole("cell")).toHaveText(["33 mi", "33 mi"]);

  await check.getByRole("button", { name: "Edit answers" }).click();
  await expect(check.getByLabel("Tuesday time limit (minutes)")).toHaveValue("70");
  await check.getByLabel("Tuesday time limit (minutes)").fill("60");
  await expect(changes).toHaveCount(0);
  await check.getByRole("button", { name: "Preview this week’s change" }).click();
  await expect(changes.getByRole("row", { name: /Weekly total/ }).getByRole("cell")).toHaveText(["33 mi", "32 mi"]);
  await expect(weekSelector.getByRole("option", { name: /Week 6 ·/ })).toContainText("33 training miles");
  await check.getByRole("button", { name: "Apply this week in rehearsal" }).click();
  await expect(weekSelector.getByRole("option", { name: /Week 6 ·/ })).toContainText("32 training miles");
  await expect(weekSelector.getByRole("option", { name: /Week 7 ·/ })).toContainText("34 training miles");
  await dialog.getByRole("button", {name: "Back to Plan"}).click();
  await expect(entry).toBeFocused();
  const surface = page.getByRole("region", { name: "Four-day marathon plan rehearsal" });
  const bounds = await surface.boundingBox();
  expect(bounds).not.toBeNull();
  expect(bounds!.x).toBeGreaterThanOrEqual(0);
  expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(390);

  await page.reload();
  await expect(accepted).toHaveCount(0);
});
