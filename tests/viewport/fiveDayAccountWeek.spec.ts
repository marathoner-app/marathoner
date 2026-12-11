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

for (const skipped of [false, true]) {
  const outcome = skipped ? "four completions and 25 miles" : "five completions and 27 miles";
  test(`Weekly Training Check restores ${outcome} from Track`, async ({ page }) => {
    test.skip(!process.env.FIRESTORE_EMULATOR_HOST, "Runs in the material-command emulator job.");
    test.setTimeout(90_000);
    const see = expect.configure({ timeout: 20_000 });
    await page.goto(await prepareFiveDayEmulatorRunner());
    await page.getByRole("button", { name: "Save the 24-mile practice week" }).click();
    await page.getByRole("combobox", { name: "How did five running days feel?" }).selectOption({ label: "Manageable" });
    await page.getByRole("combobox", { name: "Would you repeat this schedule?" }).selectOption({ label: "Yes" });
    await page.getByRole("button", { name: "Preview Wednesday’s extra mile" }).click();
    await page.getByRole("button", { name: "Accept the 25-mile week" }).click();
    const open = page.getByRole("button", { name: "Review week in Training Check" });
    await open.click();
    const check = page.getByRole("region", { name: "Weekly Training Check" });
    await see(check).toContainText("0/5 prescribed runs completed");

    const track = page.getByRole("region", { name: "Local Track examples" });
    const required = ["Tuesday", "Wednesday", "Thursday", "Saturday", "Sunday"];
    const recorded = skipped ? ["Monday", "Tuesday", "Thursday", "Friday", "Saturday", "Sunday"] : ["Monday", ...required];
    for (const name of recorded) {
      await track.getByRole("combobox", { name: "Example outing" }).selectOption(name.toLowerCase());
      await track.getByRole("button", { name: "Record example run" }).click();
      await see(track.getByRole("status")).toContainText("Recorded");
    }
    await check.getByRole("button", { name: "Refresh recorded activity" }).click();
    const miles = skipped ? "25 recorded miles, including 4 optional miles" : "27 recorded miles, including 2 optional miles";
    await see(check).toContainText(miles);
    await see(check).toContainText("0/5 prescribed runs completed");
    for (const name of required) {
      await check.getByRole("button", { name: `Review ${name}`, exact: true }).click();
      const editor = check.getByRole("region", { name: name + " outing" });
      if (skipped && name === "Wednesday") {
        await editor.getByRole("button", { name: "Mark Wednesday as skipped" }).click();
        await see(check.getByRole("row", { name: /Review Wednesday/ })).toContainText("Intentionally skipped");
      } else {
        await editor.getByRole("button", { name: `Use this run for ${name}` }).click();
        await see(editor).toContainText(`Credited to ${name}`);
        if (name === "Wednesday") {
          await editor.getByLabel("How did Wednesday feel?").selectOption({ label: "Unusually hard" });
          await editor.getByRole("button", { name: "Save check-in" }).click();
          await see(check.getByRole("row", { name: /Review Wednesday/ })).toContainText("Recovery pending");
        }
      }
    }
    await page.reload();
    await open.click();
    await see(check).toContainText(`${skipped ? 4 : 5}/5 prescribed runs completed`);
    await see(check).toContainText(miles);
    const wednesday = check.getByRole("row", { name: /Review Wednesday/ });
    await see(wednesday).toContainText(skipped ? "Intentionally skipped" : "Completed and felt unusually hard");
    if (!skipped) await see(wednesday).toContainText("Recovery pending");
    await page.getByRole("link", { name: "Plan", exact: true }).click();
    await see(page.getByRole("table", { name: "Saved practice week" }).getByRole("row", { name: /Sunday/ })).toContainText("9 mi");
    await see(page.getByText(/Weekly goal 30 mi/)).toBeVisible();
  });
}
