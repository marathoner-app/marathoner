import { expect, test } from "@playwright/test";

test("opens the self-reported base routine directly for an established runner", async ({ page }) => {
  await page.goto("tests/viewport/learnToRun.html");
  await page.getByLabel("Which describes your recent running?").selectOption("regular");
  await page.getByRole("button", { name: "Preview my first week" }).click();
  await page.getByRole("button", { name: "Explore a first base week" }).click();
  await expect(page.getByRole("group", { name: "Your last three completed weeks" })).toBeVisible();
  await expect(page.getByRole("group", { name: "Your run/walk check-ins" })).toHaveCount(0);
});

test("previews, keeps and eases a first run/walk week at phone width", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("tests/viewport/learnToRun.html");
  await page.getByLabel("Which describes your recent running?").selectOption("occasional_start");
  for (const day of ["Monday", "Wednesday", "Friday"]) {
    await page.getByRole("checkbox", { name: day }).check();
  }
  await page.getByLabel(/Can you comfortably walk/).selectOption("yes");
  await page.getByLabel(/Do you have unusual pain/).selectOption("clear");
  await page.getByRole("button", { name: "Preview my first week" }).click();
  const preview = page.getByRole("region", { name: "Run/walk week preview" });
  await expect(preview).toContainText("22 min per outing");
  await expect(preview).toContainText("4 min of easy running");
  await expect(preview.getByRole("list", { name: "Planned outings" })).toContainText("Dec 7");
  await preview.getByRole("button", { name: "Accept this week" }).click();

  const accepted = page.getByRole("region", { name: "Accepted run/walk week" });
  await expect(accepted).toContainText("22 min per outing");
  await expect(accepted).toContainText("Dec 11");
  await page.getByRole("button", { name: "Move ahead one week" }).click();
  await accepted.getByRole("button", { name: "Check in on this week" }).click();
  await page.getByLabel("Which outings did you complete?").selectOption("all");
  await page.getByLabel("How did the outings feel overall?").selectOption("difficult");
  await page.getByLabel("Could you comfortably repeat that week?").selectOption("no");
  await page.getByLabel(/Any unusual pain/).selectOption("clear");
  await page.getByLabel("Which week would you like to preview?").selectOption("easier");
  await page.getByRole("button", { name: "Review next week" }).click();
  await expect(preview).toContainText("19 min per outing");
  await expect(preview.getByRole("list", { name: "Planned outings" })).toContainText("Dec 14");
  await preview.getByRole("button", { name: "Keep my saved week" }).click();
  await expect(accepted).toContainText("22 min per outing");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);

  for (const next of ["Accept this week", "Explore a first base week"]) {
    await accepted.getByRole("button", { name: "Check in on this week" }).click();
    await page.getByLabel("Which outings did you complete?").selectOption("all");
    await page.getByLabel("How did the outings feel overall?").selectOption("comfortable");
    await page.getByLabel("Could you comfortably repeat that week?").selectOption("yes");
    await page.getByLabel(/Any unusual pain/).selectOption("clear");
    await page.getByRole("button", { name: "Review next week" }).click();
    await preview.getByRole("button", { name: next }).click();
    if (next === "Accept this week") await page.getByRole("button", { name: "Move ahead one week" }).click();
  }
  const history = page.getByRole("group", { name: "Your run/walk check-ins" });
  await expect(history).toContainText("Dec 7–Dec 13");
  await expect(history).toContainText("Dec 14–Dec 20");
  for (const day of ["Monday", "Wednesday", "Friday"]) {
    await expect(page.getByLabel(day + " minutes")).toHaveValue("12");
  }
});
