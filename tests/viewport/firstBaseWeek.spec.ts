import { expect, test, type Page } from "@playwright/test";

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

test("previews a longer Wednesday after the first comfortable base week and keeps the original on decline", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("tests/viewport/firstBaseWeek.html?entry=training-check");
  await page.getByRole("button", { name: "Review first base week" }).click();
  await page.getByRole("button", { name: "Accept this week" }).click();
  await page.getByRole("button", { name: "Move to the end of the base week" }).click();
  await page.getByRole("button", { name: "Check in on this week" }).click();

  const check = page.getByRole("region", { name: "First base week check-in" });
  const outings = check.getByRole("combobox", { name: /^(Monday|Wednesday|Saturday),/ });
  await expect(outings).toHaveCount(3);
  for (const outing of await outings.all()) await outing.selectOption("comfortable");
  await check.getByLabel(/Any unusual pain/).selectOption("clear");
  const choices = check.getByLabel("Longer outing next week");
  await expect(choices.locator("option[value=repeat]")).toContainText("22");
  await choices.selectOption("build");
  await check.getByLabel(/Could you comfortably repeat/).selectOption("yes");
  await check.getByRole("button", { name: "Preview next week" }).click();

  await expect(page.getByRole("listitem").filter({ hasText: "Wednesday" })).toContainText(/Dec 16.*24 min/);
  await expect(page.getByText(/64 minutes/).first()).toBeVisible();
  await page.getByRole("button", { name: "Keep my saved week" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: "Wednesday" })).toContainText(/Dec 9.*22 min/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

async function openAcceptedExample(page: Page) {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("tests/viewport/firstBaseWeek.html?entry=training-check");
  await page.getByRole("button", { name: "Review first base week" }).click();
  await page.getByRole("button", { name: "Accept this week" }).click();
}

async function reportWeek(page: Page, longerOutcome: "comfortable" | "travel_miss") {
  await page.getByRole("button", { name: "Move to the end of the base week" }).click();
  await page.getByRole("button", { name: "Check in on this week" }).click();
  for (const day of ["Monday", "Wednesday", "Saturday"]) {
    const field = page.getByRole("combobox", { name: new RegExp("^" + day + ",") });
    await field.selectOption(day === "Wednesday" ? longerOutcome : "comfortable");
  }
  await page.getByLabel(/Any unusual pain/).selectOption("clear");
  return page.getByLabel("Longer outing next week");
}

async function acceptDuration(page: Page, choice: "repeat" | "build" | "ease", minutes: number) {
  const choices = page.getByLabel("Longer outing next week");
  await expect(choices.locator(`option[value="${choice}"]`)).toContainText(String(minutes));
  await choices.selectOption(choice);
  await page.getByLabel(/Could you comfortably repeat/).selectOption("yes");
  await page.getByRole("button", { name: "Preview next week" }).click();
  await page.getByRole("button", { name: "Accept this week" }).click();
  const schedule = page.getByRole("list", { name: "Your next three outings" });
  for (const day of ["Monday", "Wednesday", "Saturday"]) {
    await expect(schedule.getByRole("listitem").filter({ hasText: day })).toContainText(
      (day === "Wednesday" ? minutes : 20) + " min",
    );
  }
}

test("reviews successive Wednesdays and returns to the latest comfortable duration after travel", async ({ page }) => {
  await openAcceptedExample(page);
  for (const minutes of [24, 26]) {
    await reportWeek(page, "comfortable");
    await acceptDuration(page, "build", minutes);
  }
  await reportWeek(page, "travel_miss");
  await acceptDuration(page, "ease", 24);
  await expect(page.getByRole("list", { name: "Your next three outings" })).toContainText("Dec 30");
  await expect(page.getByText(/180 seconds running and 60 seconds walking/).first()).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test("can take a lighter week and review the balance of the week at a comfortable 30", async ({ page }) => {
  await openAcceptedExample(page);
  for (const minutes of [24, 26]) {
    await reportWeek(page, "comfortable");
    await acceptDuration(page, "build", minutes);
  }
  const recovery = await reportWeek(page, "comfortable");
  await expect(recovery.locator('option[value="build"]')).toHaveCount(0);
  await expect(recovery.locator('option[value="repeat"]')).toContainText("26");
  await acceptDuration(page, "ease", 24);
  for (const minutes of [26, 28, 30]) {
    await reportWeek(page, "comfortable");
    await acceptDuration(page, "build", minutes);
  }
  const balance = await reportWeek(page, "comfortable");
  await expect(balance.locator('option[value="build"]')).toHaveCount(0);
  await expect(page.getByText(/you can keep wednesday at 30 minutes/i)).toContainText(
    /Monday \(20 min\) or Saturday \(20 min\)/,
  );
  await acceptDuration(page, "repeat", 30);
});
