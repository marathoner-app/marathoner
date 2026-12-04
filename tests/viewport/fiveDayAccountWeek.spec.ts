import { expect, test } from "@playwright/test";
import { prepareFiveDayEmulatorRunner } from "../../scripts/prepare-five-day-emulator-runner.mjs";

test("a canceled Wednesday stays at three miles on reload and an approved Wednesday restores on Home and Plan", async ({ page }) => {
  test.skip(!process.env.FIRESTORE_EMULATOR_HOST, "Runs in the material-command emulator job.");
  await page.goto(await prepareFiveDayEmulatorRunner());
  await page.getByRole("button", { name: "Save the 24-mile practice week" }).click();
  const saved = page.getByRole("table", { name: "Saved practice week" });
  const total = saved.getByRole("row", { name: /Weekly total/ });
  const preview = async () => {
    await page.getByRole("combobox", { name: "How did five running days feel?" }).selectOption({ label: "Manageable" });
    await page.getByRole("combobox", { name: "Would you repeat this schedule?" }).selectOption({ label: "Yes" });
    await page.getByRole("button", { name: "Preview Wednesday’s extra mile" }).click();
  };
  await expect(total).toContainText("24 mi");
  await preview();
  const proposed = page.getByRole("table", { name: "Proposed week" });
  await expect(proposed.getByRole("row", { name: /Wednesday/ })).toContainText(/3 mi.*4 mi/);
  await page.getByRole("button", { name: "Cancel preview" }).click();
  await page.reload();
  await expect(total).toContainText("24 mi");
  await expect(saved.getByRole("row", { name: /Wednesday/ })).toContainText("3 mi");
  await page.getByText("Opening week’s practice activity", { exact: true }).click();
  const previousLog = await page.locator("details").innerText();
  await preview();
  await page.getByRole("button", { name: "Accept the 25-mile week" }).click();
  await expect(total).toContainText("25 mi");
  await expect(saved.getByRole("row", { name: /Wednesday/ })).toContainText("4 mi");
  await expect(saved.getByRole("row", { name: /Sunday/ })).toContainText("9 mi");
  const chosenWeek = await saved.innerText();
  for (const screen of ["Plan", "Home"]) {
    await page.getByRole("link", { name: screen, exact: true }).click();
    await page.reload();
    await expect(saved).toHaveText(chosenWeek, { useInnerText: true });
    await expect(page.getByText(/Weekly goal 30 mi.*No race selected/)).toBeVisible();
    await page.getByText("Opening week’s practice activity", { exact: true }).click();
    await expect(page.locator("details")).toHaveText(previousLog, { useInnerText: true });
    await expect(page.getByRole("button", { name: "Accept the 25-mile week" })).toHaveCount(0);
  }
});

test("Wednesday Training Check reads a recorded Track run and restores effort without guessing recovery", async ({ page }) => {
  test.skip(!process.env.FIRESTORE_EMULATOR_HOST, "Runs in the material-command emulator job.");
  test.setTimeout(90_000); // Auth, Functions and Firestore can all start cold in CI.
  const expectLoaded = expect.configure({ timeout: 20_000 });
  await page.goto(await prepareFiveDayEmulatorRunner());
  await page.getByRole("button", { name: "Save the 24-mile practice week" }).click();
  await page.getByRole("combobox", { name: "How did five running days feel?" }).selectOption({ label: "Manageable" });
  await page.getByRole("combobox", { name: "Would you repeat this schedule?" }).selectOption({ label: "Yes" });
  await page.getByRole("button", { name: "Preview Wednesday’s extra mile" }).click();
  await page.getByRole("button", { name: "Accept the 25-mile week" }).click();
  const open = page.getByRole("button", { name: "Review Wednesday in Training Check" });
  await open.click();
  const check = page.getByRole("region", { name: "Wednesday Training Check" });
  await expectLoaded(check.getByText("Unreported", { exact: true })).toBeVisible();
  const track = page.getByRole("region", { name: "Local Track examples" });
  for (const [miles, day] of [[4, "Wednesday"], [2, "Monday"]] as const) {
    await track.getByRole("button", { name: `Record ${miles} miles on ${day}` }).click();
    await expectLoaded(track.getByRole("status")).toContainText(`Recorded ${miles} miles`);
  }
  await check.getByRole("button", { name: "Refresh recorded activity" }).click();
  await expectLoaded(check).toContainText("6 recorded miles, including 2 optional miles");
  await expectLoaded(check).toContainText("0 of 1 required runs credited");
  await check.getByRole("button", { name: "Use this run for Wednesday" }).click();
  await expectLoaded(check).toContainText("1 of 1 required runs credited");
  await check.getByLabel("How did Wednesday feel?").selectOption({ label: "Unusually hard" });
  await check.getByRole("button", { name: "Save check-in" }).click();
  await expectLoaded(check.getByText("Completed and felt unusually hard", { exact: true })).toBeVisible();
  await page.reload();
  await open.click();
  await expectLoaded(check.getByText("Completed and felt unusually hard", { exact: true })).toBeVisible();
  await expectLoaded(check.getByLabel("How is your recovery?")).toHaveValue("");
  await expectLoaded(check).toContainText("25-mile week and 9-mile Sunday");
});
