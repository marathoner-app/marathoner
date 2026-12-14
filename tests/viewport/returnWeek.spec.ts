import { expect, test } from "@playwright/test";

test("a runner can review their return all the way through the first base week at phone width", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("tests/viewport/returnWeek.html");
  await page.getByLabel("This matches my return to running").check();
  await page.getByLabel("Date of the 20-minute return run").fill("2026-12-07");
  for (const day of ["Monday", "Wednesday", "Friday"]) {
    await page.getByRole("checkbox", { name: day, exact: true }).check();
  }
  await page.getByLabel("Shorter outing minutes").fill("18");
  await page.getByLabel("How do you usually run?").selectOption("continuous");
  await page.getByLabel(/Could you comfortably repeat/).selectOption("yes");
  await page.getByLabel(/Any unusual pain/).selectOption("clear");
  await page.getByRole("button", { name: "Preview my return week" }).click();

  const preview = page.getByRole("region", { name: "Return week preview" });
  const saved = page.getByRole("region", { name: "Saved return week" });
  await expect(preview.getByRole("listitem").first()).toContainText(/Already completed/);
  await expect(preview).toContainText("56 minutes this week");
  await expect(preview).toContainText("Saving this practice week won’t change your training calendar.");
  await preview.getByRole("button", { name: "Save practice week" }).click();

  await expect(saved).toContainText("Practice week saved. Your training calendar is unchanged.");
  for (const choice of ["build", "repeat", "base"]) {
    await page.getByRole("button", { name: "Move ahead one week" }).click();
    await saved.getByRole("button", { name: "Check in on this week" }).click();
    const results = page.getByRole("combobox", { name: /^(Monday|Wednesday|Friday),/ });
    await expect(results).toHaveCount(choice === "build" ? 2 : 3);
    for (const result of await results.all()) await result.selectOption("completed");
    await page.getByLabel(/How did .*outings feel/).selectOption("comfortable");
    await page.getByLabel(/Any unusual pain/).selectOption("clear");
    if (choice === "repeat") {
      await expect(page.getByRole("option", { name: "Start base building" })).toHaveCount(0);
    }
    await page.getByLabel("What would you like to preview?").selectOption(choice);
    if (choice === "base") {
      await page.getByLabel("Which day would you like to run longer?").selectOption("friday");
      await page.getByLabel("I feel ready to start base building").check();
    }
    await page.getByLabel(/Could you comfortably repeat/).selectOption("yes");
    await page.getByLabel(/Any unusual pain/).selectOption("clear");
    await page.getByRole("button", { name: "Preview next week" }).click();
    await expect(preview).toContainText(choice === "base" ? "62 minutes this week" : "60 minutes this week");
    await preview.getByRole("button", { name: "Save practice week" }).click();
  }

  await expect(saved.getByRole("heading")).toHaveText("Your saved base week");
  await expect(saved.getByRole("listitem").filter({ hasText: "Friday" })).toContainText("22 min");
  await page.getByRole("button", { name: "Move ahead one week" }).click();
  await saved.getByRole("button", { name: "Check in on this week" }).click();
  const check = page.getByRole("region", { name: "First base week check-in" });
  await check.getByRole("combobox", { name: /^Monday,/ }).selectOption("comfortable");
  await check.getByRole("combobox", { name: /^Wednesday,/ }).selectOption("comfortable");
  await check.getByRole("combobox", { name: /^Friday,/ }).selectOption("travel_miss");
  await check.getByLabel(/Any unusual pain/).selectOption("clear");
  const choices = check.getByLabel("Longer outing next week");
  await expect(choices.locator("option[value=build]")).toHaveCount(0);
  await choices.selectOption("ease");
  await check.getByLabel(/Could you comfortably repeat/).selectOption("yes");
  await check.getByRole("button", { name: "Preview next week" }).click();
  await page.getByRole("button", { name: "Save practice week" }).click();
  await expect(page.getByRole("heading", { name: "Your next base week" })).toBeVisible();
  await expect(page.getByRole("listitem").filter({ hasText: "Friday" })).toContainText("20 min");
  await expect(page.getByText(/missed Friday for travel/i).first()).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});
