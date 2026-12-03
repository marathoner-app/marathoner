import { expect, test, type Locator, type Page } from "@playwright/test";

const url = "tests/viewport/fiveDayOpening.html";
test.use({ viewport: { width: 390, height: 844 } });

async function chooseOpening(page: Page, options: { seven?: boolean; race?: boolean } = {}) {
  await page.goto(url + (options.seven ? "?start=seven" : ""));
  if (options.race) {
    await page.getByRole("button", { name: "Review the 20-week calendar" }).click();
    await page.getByRole("button", { name: "Choose this 20-week practice calendar" }).click();
    await page.getByRole("button", { name: "Return to the opening week" }).click();
  }
  await page.getByRole("button", { name: "Choose this opening" }).click();
  const log = page.getByRole("region", { name: "Chosen practice week" });
  const check = page.getByRole("region", { name: "Five-day Training Check rehearsal" });
  return {
    log, check,
    preview: check.getByRole("table", { name: "Week two preview" }),
    accepted: check.getByRole("table", { name: "Accepted week two" }),
    apply: check.getByRole("button", { name: "Apply this practice week" }),
    hold: check.getByRole("button", { name: "Preview holding the week" }),
    cancel: check.getByRole("button", { name: "Cancel preview" }),
  };
}

const required = ["Tuesday", "Wednesday", "Thursday", "Saturday", "Sunday"];
async function recordRuns(log: Locator, days: readonly string[]) {
  for (const day of days) await log.getByLabel(`Completed ${day} as planned`).check();
}
async function feedback(check: Locator, felt = "Manageable") {
  await check.getByLabel("How did five running days feel?").selectOption({ label: felt });
  await check.getByLabel("Would you repeat this schedule?").selectOption({ label: "Yes" });
}
function row(table: Locator, name: RegExp) {
  return table.getByRole("row", { name }).getByRole("cell");
}

test("five completions with missing or unusually hard feedback only offer a hold", async ({ page }) => {
  const { log, check, preview, accepted, apply, hold, cancel } = await chooseOpening(page);
  await recordRuns(log, required);
  await check.getByLabel("Compare faster stretches on Tuesday").check();
  const faster = check.getByRole("button", { name: "Preview faster stretches", disabled: false });
  await expect(faster).toHaveCount(0);
  await hold.click();
  await expect(row(preview, /Sunday, Jan 17/).nth(1)).toHaveText("12 mi");
  await expect(accepted).toHaveCount(0);
  await cancel.click();
  await expect(preview).toHaveCount(0);
  await expect(apply).toHaveCount(0);
  await feedback(check, "Unusually hard");
  await expect(faster).toHaveCount(0);
  await hold.click();
  await apply.click();
  await expect(row(accepted, /Weekly total/).nth(1)).toHaveText("30 mi");
  await expect(row(accepted, /Sunday, Jan 17/).nth(1)).toHaveText("12 mi");
  await expect(apply).toHaveCount(0);
  await expect(log).toContainText("5/5");
});

test("a runner can approve one effort change within a familiar four-mile Tuesday", async ({ page }) => {
  const { log, check, preview, accepted, apply, cancel } = await chooseOpening(page, { race: true });
  await recordRuns(log, required);
  await feedback(check);
  const faster = check.getByRole("button", { name: "Preview faster stretches" });
  await expect(check.getByRole("button", { name: "Preview faster stretches", disabled: false })).toHaveCount(0);
  await check.getByLabel("Compare faster stretches on Tuesday").check();
  await faster.click();
  const tuesday = row(preview, /Tuesday, Jan 12/);
  await expect(tuesday.nth(0)).toHaveText("4 mi");
  await expect(tuesday.nth(1)).toHaveText("4 mi");
  await expect(tuesday.last()).toContainText(/stretch|controlled/i);
  await expect(check).toContainText(/(?:4|four)[^.!?]*20[ -]second/i);
  await expect(check).toContainText(/90 seconds/i);
  await expect(row(preview, /Weekly total/).nth(1)).toHaveText("30 mi");
  await expect(accepted).toHaveCount(0);
  await cancel.click();
  await expect(accepted).toHaveCount(0);
  await faster.click();
  await apply.click();
  await expect(row(accepted, /Tuesday, Jan 12/).last()).toContainText(/stretch|controlled/i);
  await expect(row(accepted, /Sunday, Jan 17/).nth(1)).toHaveText("12 mi");
  await expect(row(accepted, /Weekly total/).nth(1)).toHaveText("30 mi");
  await expect(check).toContainText(/May 23, 2027|2027-05-23/);
  await expect(check.getByRole("button", { name: /Preview |Apply this practice week/, disabled: false })).toHaveCount(0);
  await expect(log).toContainText("5/5");
});

test("optional mileage cannot replace a missed required run even at 30 actual miles", async ({ page }) => {
  const { log, check, preview, apply, hold, cancel } = await chooseOpening(page, { seven: true });
  await recordRuns(log, required);
  await log.getByLabel("Completed Thursday as planned").uncheck();
  await log.getByLabel("Monday optional miles").fill("5");
  await log.getByLabel("Friday optional miles").fill("5");
  await expect(log).toContainText("4/5");
  await expect(log).toContainText("30 mi");
  await feedback(check);
  await check.getByLabel("Which ordinary run has room to grow?").selectOption({ label: "Wednesday" });
  await expect(check.getByRole("button", { name: "Preview one extra mile", disabled: false })).toHaveCount(0);
  await hold.click();
  await expect(row(preview, /Weekly total/).nth(1)).toHaveText("24 mi");
  await expect(row(preview, /Sunday, Jan 17/).nth(1)).toHaveText("9 mi");
  await cancel.click();
  await expect(apply).toHaveCount(0);
});

test("a Thursday conflict invalidates a preview and another day can still grow", async ({ page }) => {
  const { log, check, preview, accepted, apply } = await chooseOpening(page, { seven: true });
  await recordRuns(log, required);
  await feedback(check);
  const ordinary = check.getByLabel("Which ordinary run has room to grow?");
  const change = check.getByRole("button", { name: "Preview one extra mile" });
  await ordinary.selectOption({ label: "Thursday" });
  await change.click();
  await expect(row(preview, /Thursday, Jan 14/).nth(1)).toHaveText("5 mi");
  const story = page.getByRole("region", { name: "Seven days down to five" });
  await story.getByLabel("Limit Thursday to 45 minutes").check();
  await expect(check.getByRole("button", { name: "Apply this practice week", disabled: false })).toHaveCount(0);
  await expect(check).toContainText(/50 min/);
  await expect(check).toContainText(/45.min/);
  await change.click();
  await expect(apply).toBeDisabled();
  await expect(accepted).toHaveCount(0);
  await ordinary.selectOption({ label: "Wednesday" });
  await change.click();
  const wednesday = row(preview, /Wednesday, Jan 13/);
  await expect(wednesday.nth(0)).toHaveText("3 mi");
  await expect(wednesday.nth(1)).toHaveText("4 mi");
  await expect(wednesday.nth(2)).toHaveText("+1 mi");
  await expect(row(preview, /Weekly total/).nth(1)).toHaveText("25 mi");
  await apply.click();
  await expect(row(accepted, /Thursday, Jan 14/).nth(1)).toHaveText("4 mi");
  await expect(row(accepted, /Sunday, Jan 17/).nth(1)).toHaveText("9 mi");
  await expect(row(accepted, /Weekly total/).nth(1)).toHaveText("25 mi");
  await expect(check.getByRole("button", { name: /Preview |Apply this practice week/, disabled: false })).toHaveCount(0);
  await expect(check).not.toContainText(/May 23, 2027|2027-05-23/);
  await expect(log).toContainText("5/5");
  await expect(log).toContainText("24 mi");
});
