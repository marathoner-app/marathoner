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
    await preview.getByText("Minutes and miles", { exact: true }).click();
    await preview.getByLabel("Easy outing distance (mi)").fill("4");
    await preview.getByLabel("Total elapsed minutes").fill("60");
    await expect(preview).toContainText("62 minutes scheduled · about 4.1 mi");
    await expect(preview).toContainText("22 min · about 1.5 mi");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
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
  await reportWeek(page, "comfortable");
  const balance = page.getByLabel("Schedule for next week");
  await expect(balance.locator('option[value="build"]')).toHaveCount(0);
  await balance.selectOption("repeat");
  await page.getByLabel(/Could you comfortably repeat/).selectOption("yes");
  await page.getByRole("button", { name: "Preview next week" }).click();
  await expect(page.getByText("70 minutes this week")).toBeVisible();
});

for (const [day, date, outcome] of [
  ["Monday", "Jan 18", "difficult"],
  ["Saturday", "Jan 23", "travel_miss"],
]) {
  test(`compares, accepts and eases the longer ${day} while preserving Wednesday`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("tests/viewport/firstBaseWeek.html?entry=training-check&stage=second-day");
    await page.getByRole("button", { name: "Check in on this week" }).click();
    const outings = page.getByRole("combobox", { name: /^(Monday|Wednesday|Saturday),/ });
    for (const outing of await outings.all()) await outing.selectOption("comfortable");
    await page.getByLabel(/Any unusual pain/).selectOption("clear");
    await page.getByLabel("Compare adding time on").selectOption(day.toLowerCase());
    const table = page.getByRole("table", { name: "Compare next week" });
    await expect(table.getByRole("row", { name: new RegExp("^" + day + ",") })).toContainText(date);
    await expect(table.getByRole("row", { name: new RegExp("^" + day + ",") })).toContainText(/20.*22/);
    await expect(table.getByRole("row").filter({ hasText: "Wednesday" })).toContainText(/30.*30/);
    await expect(table).toContainText(/70.*72/);

    await page.getByText("Compare with a marathon plan", { exact: true }).click();
    const opening = page.getByLabel("Which opening week would you like to work toward?");
    await opening.selectOption("three-day");
    await expect(page.getByText(/The draft starts with two 30-minute easy outings/)).toContainText(day);
    await opening.selectOption("35/14-longerThursday");
    await expect(page.getByText(/This opening schedules/)).toContainText(/6 miles on Tuesday, 9 miles on Thursday, 6 miles on Saturday, 14 miles on Sunday/);
    await page.getByLabel("Schedule for next week").selectOption("build_second");
    await page.getByLabel(/Could you comfortably repeat/).selectOption("yes");
    await page.getByRole("button", { name: "Preview next week" }).click();
    await expect(page.getByText("72 minutes this week")).toBeVisible();
    await page.getByRole("button", { name: "Accept this week" }).click();
    const schedule = page.getByRole("list", { name: "Your next three outings" });
    await expect(schedule.getByRole("listitem").filter({ hasText: day })).toContainText("22 min");

    await page.getByRole("button", { name: "Move to the end of the base week" }).click();
    await page.getByRole("button", { name: "Check in on this week" }).click();
    for (const weekday of ["Monday", "Wednesday", "Saturday"]) {
      await page.getByRole("combobox", { name: new RegExp("^" + weekday + ",") })
        .selectOption(weekday === day ? outcome : "comfortable");
    }
    await page.getByLabel(/Any unusual pain/).selectOption("clear");
    await page.getByLabel("Schedule for next week").selectOption("ease_second");
    await page.getByLabel(/Could you comfortably repeat/).selectOption("yes");
    await page.getByRole("button", { name: "Preview next week" }).click();
    await expect(schedule.getByRole("listitem").filter({ hasText: day })).toContainText("20 min");
    await expect(schedule.getByRole("listitem").filter({ hasText: "Wednesday" })).toContainText("30 min");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  });
}

test("a runner can build the same ordinary day to the completion opening across check-ins", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("tests/viewport/firstBaseWeek.html?entry=training-check&stage=second-day");
  // The runner chooses to repeat 26 for a week after three increases.
  for (const [index, minutes] of [22, 24, 26, 26, 28, 30].entries()) {
    if (index > 0) await page.getByRole("button", { name: "Move to the end of the base week" }).click();
    await page.getByRole("button", { name: "Check in on this week" }).click();
    for (const day of ["Monday", "Wednesday", "Saturday"]) {
      await page.getByRole("combobox", { name: new RegExp("^" + day + ",") }).selectOption("comfortable");
    }
    await page.getByLabel(/Any unusual pain/).selectOption("clear");
    if (index === 0) await page.getByLabel("Compare adding time on").selectOption("saturday");
    if (index === 1) await page.getByRole("checkbox", { name: /work toward.*30.minute easy outing/i }).check();
    const schedule = page.getByLabel("Schedule for next week");
    if (index === 0) await schedule.selectOption("build_second");
    else if (index === 3) {
      await expect(schedule.locator('option[value="build_second_toward_30"]')).toHaveCount(0);
      await schedule.selectOption("repeat");
    } else await schedule.selectOption("build_second_toward_30");
    await page.getByLabel(/Could you comfortably repeat/).selectOption("yes");
    await page.getByRole("button", { name: "Preview next week" }).click();
    await page.getByRole("button", { name: "Accept this week" }).click();
    const next = page.getByRole("list", { name: "Your next three outings" });
    await expect(next.getByRole("listitem").filter({ hasText: "Monday" })).toContainText("20 min");
    await expect(next.getByRole("listitem").filter({ hasText: "Wednesday" })).toContainText("30 min");
    await expect(next.getByRole("listitem").filter({ hasText: "Saturday" })).toContainText(minutes + " min");
  }
  await reportWeek(page, "comfortable");
  await expect(page.getByLabel("Schedule for next week").locator('option[value="build_second_toward_30"]')).toHaveCount(0);
});

test("compares both marathon opening weeks and previews the longer/lighter rhythm on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("tests/viewport/firstBaseWeek.html?entry=training-check&stage=three-day-opening");
  await page.getByRole("button", { name: "Check in on this week" }).click();
  const opening = page.getByRole("region", { name: "Three-day marathon opening" });
  const comparison = opening.getByRole("table");
  await expect(comparison.getByRole("rowheader", { name: "Total" })).toBeVisible();
  await expect(comparison.getByRole("row").last()).toContainText(/80 min scheduled.*120 min.*60 min \+ your shorter outing/);
  await opening.getByLabel(/Usual shorter Wednesday/).fill("30");
  await expect(comparison.getByRole("row").last()).toContainText(/80 min scheduled.*120 min.*90 min/);

  await opening.getByText("Recent training and race timing", { exact: true }).click();
  await opening.getByRole("button", { name: "Explore full three-day calendar" }).click();
  const race = opening.getByLabel("Compare a race date (optional)");
  await race.fill("2027-03-13");
  await expect(opening.getByLabel("Calendar conflicts")).toContainText(/Week 1/);
  await race.fill("2027-03-15");
  await expect(opening.getByLabel("Calendar conflicts")).toContainText(/124 days short/);
  await race.fill("");

  for (const field of await page.getByRole("group", { name: "Your three outings" }).getByRole("combobox").all()) {
    await field.selectOption("comfortable");
  }
  await page.getByLabel(/Any unusual pain/).selectOption("clear");
  await expect(page.getByText(/We suggest building Monday first/)).toBeVisible();
  const choice = page.getByLabel("Schedule for next week");
  await choice.selectOption("build_bridge_easy");
  const next = page.getByRole("table", { name: "Compare next week" });
  await expect(next.getByRole("row", { name: /^Monday,/ })).toContainText(/20 min.*22 min/);
  await choice.selectOption("build_bridge_long");
  await expect(next.getByRole("row", { name: /^Wednesday,/ })).toContainText(/30 min.*32 min/);
  await expect(page.getByRole("list", { name: "Following familiar week" })).toContainText(/Wednesday.*30 min/);
  await page.getByLabel(/Could you comfortably repeat/).selectOption("yes");
  await page.getByRole("button", { name: "Preview next week" }).click();
  await page.getByRole("button", { name: "Keep my saved week" }).click();
  await expect(page.getByRole("list", { name: "Your next three outings" }).getByRole("listitem").filter({ hasText: "Wednesday" })).toContainText("30 min");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});
