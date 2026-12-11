import { expect, test, type Page } from "@playwright/test";

async function openCalendar(page: Page, exactSeconds = false) {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("tests/viewport/firstBaseWeek.html?entry=training-check&stage=marathon-calendar" + (exactSeconds ? "&exactSeconds" : ""));
  await page.getByText("Compare with the three-day opening", { exact: true }).click();
  await page.getByText("Recent training and race timing", { exact: true }).click();
  await page.getByRole("button", { name: "Explore full three-day calendar" }).click();
  return page.getByRole("region", { name: "Full three-day marathon rehearsal" });
}

test("keeps base intact through undated, short and conflicting races, then accepts the full calendar separately", async ({ page }) => {
  const calendar = await openCalendar(page);
  const accept = calendar.getByRole("button", { name: "Accept this full schedule" });
  const race = calendar.getByLabel("Compare a race date (optional)");
  const allWeeks = calendar.getByRole("list", { name: "All weeks of the three-day calendar" });
  await expect(allWeeks.locator(":scope > li")).toHaveCount(20);
  await expect(calendar).toContainText("No race date yet");
  await expect(accept).toHaveCount(0);
  await race.fill("2026-11-08");
  await expect(calendar.getByRole("list", { name: "Calendar conflicts" })).toContainText(/Week 1/);
  await expect(accept).toHaveCount(0);
  await race.fill("2027-03-14");
  await calendar.getByLabel("Easy day that can gradually get longer").selectOption("thursday");
  await calendar.getByLabel(/Thursday training limit/).fill("50");
  const conflicts = calendar.getByRole("list", { name: "Calendar conflicts" });
  await expect(conflicts).toContainText(/Week 15/);
  await expect(conflicts).toContainText(/Week 17/);
  await expect(accept).toHaveCount(0);
  await expect(calendar.getByRole("button", { name: "Compare Tuesday as my growing day" })).toBeVisible();
  await calendar.getByRole("button", { name: "Swap easy outings in weeks 15, 17 only" }).click();
  await expect(calendar.getByLabel("Week-specific changes")).toContainText(/Week 15.*55 min.*30 min/);
  await expect(accept).toBeVisible();
  await allWeeks.locator("summary").nth(16).click();
  await expect(calendar.getByLabel("Week 17 outings")).toContainText(/210 min/);
  await expect(calendar.getByLabel("Week 17 outings")).toContainText(/Run 180 sec \/ walk 60 sec/);
  await expect(calendar).toContainText(/295 training minutes/);
  await expect(page.getByRole("list", { name: "Your next three outings" })).toContainText("60 min");
  await accept.click();
  await expect(calendar.getByRole("heading", { name: "Your accepted three-day calendar" })).toBeVisible();
  await page.getByRole("button", { name: "Hide full three-day calendar" }).click();
  await page.getByRole("button", { name: "Explore full three-day calendar" }).click();
  await expect(calendar.getByRole("heading", { name: "Your accepted three-day calendar" })).toBeVisible();
  await expect(calendar.getByLabel("Week-specific changes")).toContainText(/Week 17/);
  await expect(page.getByRole("list", { name: "Your next three outings" })).toContainText("60 min");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test("carries a 35:52 lighter Sunday into the accepted calendar and weekly check-in", async ({ page }) => {
  const calendar = await openCalendar(page, true);
  await expect(page.getByText(/Your opening rhythm looks familiar/)).toBeVisible();
  const today = await page.locator("aside time").getAttribute("datetime");
  const raceDate = new Date(today + "T00:00:00Z");
  raceDate.setUTCDate(raceDate.getUTCDate() + 140);
  await calendar.getByLabel("Compare a race date (optional)").fill(raceDate.toISOString().slice(0, 10));
  await calendar.getByText(/^Week 2 · Lighter week/).click();
  await expect(calendar.getByLabel("Week 2 outings")).toContainText("35:52 min");
  await calendar.getByRole("button", { name: "Accept this full schedule" }).click();
  await expect(calendar.getByRole("heading", { name: "Your accepted three-day calendar" })).toBeVisible();
  const advance = page.getByRole("button", { name: "Move to the end of the base week" });
  await advance.click();
  await advance.click();
  await calendar.getByLabel("Training week").selectOption("2");
  await expect(calendar.getByRole("group", { name: "Week 2 outings" })).toContainText("35:52 min");
  await expect(calendar.getByRole("region", { name: "Marathon Training Check" })).toContainText("180 seconds running and 60 seconds walking");
});

test("a six-hour course cutoff uses measured elapsed time and distinguishes easy from comparable outings", async ({ page }) => {
  const calendar = await openCalendar(page);
  await calendar.getByLabel(/Course cutoff/).fill("360");
  await expect(calendar).toContainText("13:44 per mile");
  await expect(calendar).toContainText(/week 5.*week 9.*week 13.*week 17/);
  await calendar.getByText("Compare an outing you have completed", { exact: true }).click();
  for (const [date, effort] of [["2026-10-01","easy"],["2026-10-12","representative"],["2026-10-24","representative"]]) {
    await calendar.getByLabel("Measured outing date").fill(date);
    await calendar.getByLabel("Measured miles").fill("12");
    await calendar.getByLabel("Elapsed minutes including stops").fill("180");
    await calendar.getByLabel("How comparable was this outing?").selectOption(effort);
    await calendar.getByRole("button", {name:"Compare measured outing"}).click();
    if (effort === "easy") await expect(calendar).toContainText("no recent race-effort comparison");
    if (date === "2026-10-12") await expect(calendar).toContainText("One comparable outing");
  }
  await expect(calendar).toContainText("76 seconds per mile slower");
  await calendar.getByText("Compare a more generous cutoff", {exact:true}).click();
  await calendar.getByLabel("Alternative cutoff in minutes").fill("420");
  await expect(calendar).toContainText("16:01/mi");
  await expect(calendar.getByLabel(/Course cutoff/)).toHaveValue("360");
  await expect(calendar.getByRole("button",{name:"Accept this full schedule"})).toHaveCount(0);
});
