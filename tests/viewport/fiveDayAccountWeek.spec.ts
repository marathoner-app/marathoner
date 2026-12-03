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
