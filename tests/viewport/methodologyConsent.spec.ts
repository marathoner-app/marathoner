import { expect, test, type Page } from "@playwright/test";

import {
  expectMinimumTouchTarget,
  expectNoHorizontalOverflow,
} from "./layoutAssertions";

test.use({ viewport: { width: 390, height: 844 } });

async function expectHeadingFocus(page: Page, name: string) {
  const heading = page.getByRole("heading", { name });
  await expect(heading).toBeFocused();
  await expect(heading).toHaveCSS("box-shadow", "none");
  await expect(heading).toHaveCSS("outline-style", "none");
  expect(await heading.evaluate(node =>
    getComputedStyle(node, "::before").borderInlineStartWidth,
  )).toBe("3px");
}

async function exerciseConsent(page: Page, textSizeLabel: string) {
  await expectHeadingFocus(page, "Before you use beta training features");
  await expect(page.getByRole("checkbox")).toBeVisible();
  await expect(page.getByText(/beta-rules@0.3.0-draft/)).toHaveCount(0);
  await expect(page.getByText(/closed-beta-provisional-methodology@0.2.0/)).toBeVisible();
  const action = page.getByRole("button", { name: "Accept and continue" });
  await expectMinimumTouchTarget(action, `consent action at ${textSizeLabel}`);
  await action.scrollIntoViewIfNeeded();
  await expect(action).toBeInViewport();
  await expectNoHorizontalOverflow(
    page,
    "Closed-beta methodology consent",
    `with ${textSizeLabel}`,
  );
}

test("keeps beta consent usable at phone width", async ({ page }) => {
  await page.goto("tests/viewport/methodologyConsent.html");
  await exerciseConsent(page, "default text size");
});

test("keeps beta consent usable with 200% text", async ({ page }) => {
  await page.goto("tests/viewport/methodologyConsent.html");
  await page.addStyleTag({ content: ":root { font-size: 200% !important; }" });
  await exerciseConsent(page, "200% text");
});

test("keeps focus visible through keyboard consent, a failed save and retry", async ({ page }) => {
  await page.goto("tests/viewport/methodologyConsent.html?failSave=1");
  await expectHeadingFocus(page, "Before you use beta training features");
  await page.keyboard.press("Tab");
  const checkbox = page.getByRole("checkbox");
  await expect(checkbox).toBeFocused();
  await expect(checkbox).not.toHaveCSS("outline-style", "none");
  await page.keyboard.press("Space");
  await page.keyboard.press("Tab");
  const accept = page.getByRole("button", { name: "Accept and continue" });
  await expect(accept).toBeFocused();
  await expect(accept).toHaveCSS("outline-width", "3px");
  await page.keyboard.press("Enter");
  await expectHeadingFocus(page, "Beta access needs attention");
  await page.keyboard.press("Tab");
  const retry = page.getByRole("button", { name: "Try again" });
  await expect(retry).toBeFocused();
  await expect(retry).toHaveCSS("outline-width", "3px");
  await page.keyboard.press("Enter");
  await expectHeadingFocus(page, "Before you use beta training features");
  await expect(checkbox).not.toBeChecked();
});
