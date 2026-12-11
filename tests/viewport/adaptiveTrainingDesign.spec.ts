import { expect, test } from "@playwright/test";
import { examples } from "../../docs/design/adaptive-training/examples";

test("one review from Home across the example paths, with an explicit calendar decision", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("docs/design/adaptive-training/");
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  for (const [index, example] of examples.entries()) {
    await page.getByLabel("Preview scenario").selectOption(String(index));
    const ui = page.getByRole("main");
    if (example.mode === "routine") {
      await expect(button("Review my week")).toHaveCount(0);
      await ui.getByRole("button", { name: /View in Plan/ }).click();
      await expect(ui.getByRole("heading", { name: "Plan" })).toBeVisible();
      continue;
    }
    if (example.mode === "setup") {
      await button("Finish later").click();
      await button("Review my first week").click();
    } else {
      await button("Review my week").click();
      await expect(ui.getByRole("heading", { name: example.question })).toBeVisible();
      await ui.getByRole("button", { name: example.options[0].answer }).click();
    }
    await expect(ui.getByRole("heading", { name: example.options[0].title })).toBeVisible();
    await ui.getByRole("button", { name: /^(Start my week|Apply to my plan|Use this week)$/ }).click();
    await expect(ui.getByRole("status")).toHaveText(/saved|added/i);
    await ui.getByRole("button", { name: /View in Plan/ }).click();
    for (const [day, target] of example.options[0].week) {
      await expect(ui.getByRole("listitem").filter({ hasText: day.replace(" ", ", Dec ") })).toContainText(target);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  }
});

test("keeping a schedule or flagging symptoms does not apply the proposed increase", async ({ page }) => {
  await page.goto("docs/design/adaptive-training/");
  await page.getByRole("button", { name: "Review my week" }).click();
  await page.getByRole("button", { name: "Comfortable to repeat" }).click();
  await page.getByRole("button", { name: "Keep my current schedule" }).click();
  await expect(page.getByText("4 mi", { exact: true })).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: "Review my week" }).click();
  await page.getByRole("button", { name: "Report pain or unusual symptoms" }).click();
  await expect(page.getByRole("heading", { name: "Pause the training change" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Apply to my plan" })).toHaveCount(0);
});
