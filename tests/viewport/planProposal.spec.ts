import { expect, test, type Page } from "@playwright/test";
import {
  expectMinimumTouchTarget,
  expectNoHorizontalOverflow,
} from "./layoutAssertions";

test.use({ viewport: { width: 390, height: 844 } });

async function exerciseProposal(page: Page, textSizeLabel: string) {
  await expect(
    page.getByRole("heading", { name: "Choose where training begins" }),
  ).toBeVisible();
  const start = page.getByRole("radio", {
    name: /December 10, 2029 22 weeks to race day/i,
  });
  const noSymptoms = page.getByRole("radio", { name: "No" });
  const create = page.getByRole("button", { name: "Create plan proposal" });
  await expectMinimumTouchTarget(create, `create proposal at ${textSizeLabel}`);
  await expectNoHorizontalOverflow(page, "Plan proposal", textSizeLabel);

  await start.click();
  await create.click();
  await expect(
    page.getByText("Choose Yes or No before creating a plan proposal."),
  ).toBeVisible();
  await expect(noSymptoms).toBeFocused();
  await expectNoHorizontalOverflow(
    page,
    "Plan proposal validation",
    textSizeLabel,
  );

  await noSymptoms.click();
  await create.click();

  await expect(
    page.getByRole("heading", { name: "Founding beta completion plan" }),
  ).toBeVisible();
  await expectNoHorizontalOverflow(
    page,
    "Generated plan proposal",
    textSizeLabel,
  );

  const index = page.getByRole("navigation", { name: "Plan index" });
  const weekSelector = index.getByLabel("Jump to week");
  const goToWeek = index.getByRole("link", { name: "Go to week" });
  await expectMinimumTouchTarget(weekSelector, `proposal week selector at ${textSizeLabel}`);
  await expectMinimumTouchTarget(goToWeek, `proposal week link at ${textSizeLabel}`);
  await weekSelector.selectOption("23");
  await goToWeek.focus();
  await page.keyboard.press("Enter");
  const recoveryHeading = page.getByRole("heading", { name: "Week 23: Recovery" });
  await expect(recoveryHeading).toBeFocused();
  await expect(recoveryHeading).toBeInViewport();
  const recoveryWeek = page.getByRole("region", { name: "Week 23: Recovery" });
  await expect(recoveryWeek.getByRole("listitem")).toHaveCount(7);
  await expect(page.locator(".proposed-plan-week")).toHaveCount(23);
  // This fixture schedules four runs in each training week, then seven recovery days.
  await expect(page.locator(".proposed-plan-workouts > li")).toHaveCount(22 * 4 + 7);
  await expect(page.getByRole("button", { name: "Approve and activate" })).toHaveCount(0);
  const backToIndex = recoveryWeek.getByRole("link", { name: "Back to plan index" });
  await backToIndex.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "Plan index" })).toBeFocused();
  await expect(page.getByRole("heading", { name: "Plan index" })).toBeInViewport();

  const firstPhase = index.getByRole("link", { name: /Base building/ });
  await firstPhase.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "Week 1: Base building" })).toBeFocused();
  await expectNoHorizontalOverflow(page, "Proposal navigation", textSizeLabel);

  const continueReview = page.getByRole("button", { name: "Continue review" });
  await expect(continueReview).toHaveCount(1);
  await expectMinimumTouchTarget(
    continueReview,
    `continue proposal review at ${textSizeLabel}`,
  );
  await continueReview.click();

  await expect(
    page.getByRole("heading", {
      name: "Activate Founding beta completion plan?",
    }),
  ).toBeVisible();
  const approve = page.getByRole("button", { name: "Approve and activate" });
  await expectMinimumTouchTarget(approve, `approve plan at ${textSizeLabel}`);
  await expectNoHorizontalOverflow(
    page,
    "Plan approval confirmation",
    textSizeLabel,
  );

  await approve.click();
  await expect(
    page.getByRole("heading", { name: "Approval was not completed" }),
  ).toBeVisible();
  await expectNoHorizontalOverflow(
    page,
    "Plan approval retry state",
    textSizeLabel,
  );
}

test("keeps plan creation usable at phone width", async ({ page }) => {
  await page.goto("tests/viewport/planProposal.html");
  await exerciseProposal(page, "default text size");
});

test("keeps plan creation usable with 200% text", async ({ page }) => {
  await page.goto("tests/viewport/planProposal.html");
  await page.addStyleTag({ content: ":root { font-size: 200% !important; }" });
  await exerciseProposal(page, "200% text");
});

test("keeps proposal navigation and separate confirmation usable inside the phone shell", async ({ page }) => {
  await page.goto("tests/viewport/planProposal.html?shell=1");
  await page.addStyleTag({ content: ":root { font-size: 200% !important; }" });
  await exerciseProposal(page, "200% text inside the app shell");
});
