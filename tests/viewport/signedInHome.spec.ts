import { expect, test, type Locator, type Page } from "@playwright/test";
import {
  expectMinimumTouchTarget,
  expectNoHorizontalOverflow,
} from "./layoutAssertions";

async function expectBefore(upper: Locator, lower: Locator, label: string) {
  const upperBounds = await upper.boundingBox();
  const lowerBounds = await lower.boundingBox();
  expect(upperBounds, `${label} upper element should have bounds`).not.toBeNull();
  expect(lowerBounds, `${label} lower element should have bounds`).not.toBeNull();
  if (!upperBounds || !lowerBounds) return;

  expect(
    upperBounds.y + upperBounds.height,
    `${label} should not overlap`,
  ).toBeLessThanOrEqual(lowerBounds.y + 0.5);
}

async function expectMobileBottomNavigation(page: Page) {
  const navigation = page.getByRole("navigation", { name: "Training sections" });
  const navigationBounds = await navigation.boundingBox();
  expect(navigationBounds, "mobile navigation should have bounds").not.toBeNull();
  if (!navigationBounds) return;

  await expect(navigation).toHaveCSS("position", "fixed");
  expect(
    navigationBounds.y + navigationBounds.height,
    "mobile navigation should meet the bottom viewport edge",
  ).toBeCloseTo(await page.evaluate(() => window.innerHeight), 0);

  const triggerBounds = [];
  for (const name of ["Home", "Plan", "Track", "Analyze"]) {
    const trigger = page.getByRole("button", { name, exact: true });
    await expectMinimumTouchTarget(trigger, `${name} mobile navigation destination`);
    triggerBounds.push(await trigger.boundingBox());
  }

  expect(triggerBounds.every((bounds) => bounds !== null)).toBe(true);
  if (triggerBounds.some((bounds) => bounds === null)) return;
  const [homeBounds, planBounds, trackBounds, analyzeBounds] = triggerBounds as [
    NonNullable<(typeof triggerBounds)[number]>,
    NonNullable<(typeof triggerBounds)[number]>,
    NonNullable<(typeof triggerBounds)[number]>,
    NonNullable<(typeof triggerBounds)[number]>,
  ];
  expect(homeBounds.width).toBeCloseTo(planBounds.width, 0);
  expect(planBounds.width).toBeCloseTo(trackBounds.width, 0);
  expect(trackBounds.width).toBeCloseTo(analyzeBounds.width, 0);
  expect(homeBounds.x).toBeLessThan(planBounds.x);
  expect(planBounds.x).toBeLessThan(trackBounds.x);
  expect(trackBounds.x).toBeLessThan(analyzeBounds.x);
}

async function expectDockedAccountHeader(page: Page) {
  const header = page.locator(".session-controls");
  const headerBounds = await header.boundingBox();
  expect(headerBounds, "signed-in header should have bounds").not.toBeNull();
  if (!headerBounds) return;

  await expect(header).toHaveCSS("position", "fixed");
  expect(headerBounds.x, "signed-in header should meet the left edge").toBeCloseTo(
    0,
    0,
  );
  expect(
    headerBounds.x + headerBounds.width,
    "signed-in header should meet the right edge",
  ).toBeCloseTo(await page.evaluate(() => window.innerWidth), 0);
  expect(headerBounds.y, "signed-in header should meet the top edge").toBeCloseTo(
    0,
    0,
  );

  await expect(page.getByRole("img", { name: "Marathoner" })).toBeVisible();
  await expectMinimumTouchTarget(
    page.getByRole("button", { name: "Account settings" }),
    "docked account settings action",
  );
  await expectMinimumTouchTarget(
    page.getByRole("button", { name: "Log out" }),
    "docked log out action",
  );
}

async function expectAboveNavigation(
  content: Locator,
  navigation: Locator,
  label: string,
) {
  const contentBounds = await content.boundingBox();
  const navigationBounds = await navigation.boundingBox();
  expect(contentBounds, `${label} should have bounds`).not.toBeNull();
  expect(navigationBounds, "navigation should have bounds").not.toBeNull();
  if (!contentBounds || !navigationBounds) return;

  expect(
    contentBounds.y + contentBounds.height,
    `${label} should not be covered by the bottom navigation`,
  ).toBeLessThanOrEqual(navigationBounds.y + 0.5);
}

async function expectHomeVisible(page: Page) {
  await expectDockedAccountHeader(page);
  await expect(page.getByRole("heading", { level: 1, name: "Home" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Edit runner profile" })).toBeVisible();
  await expect(page.getByRole("heading", { level: 2, name: "No active plan yet" })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Training sections" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Home", exact: true })).toHaveAttribute(
    "aria-current",
    "page",
  );
}

test("uses the shared canvas, docked header, and card surface hierarchy", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("tests/viewport/signedInHome.html");
  await expectHomeVisible(page);

  await expect(page.locator("main")).toHaveCSS(
    "background-color",
    "rgb(16, 17, 20)",
  );
  await expect(page.locator(".session-controls")).toHaveCSS(
    "background-color",
    "rgb(25, 27, 32)",
  );
  await expect(page.locator(".next-workout-summary")).toHaveCSS(
    "background-color",
    "rgb(25, 27, 32)",
  );

  await page.getByRole("button", { name: "Plan", exact: true }).click();
  const panel = page.locator(".section-panel");
  await expect(panel).toHaveCSS("background-color", "rgb(16, 17, 20)");
  await expect
    .poll(() =>
      panel.evaluate((element) =>
        window.getComputedStyle(element, "::before").content,
      ),
    )
    .toBe("none");
});

test("keeps the signed-in home below the docked header at phone width", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("tests/viewport/signedInHome.html");
  await expectHomeVisible(page);

  const controls = page.locator(".session-controls");
  const title = page.getByRole("heading", { level: 1, name: "Home" });
  const profile = page.locator(".runner-profile-entry");
  const nextWorkout = page.locator(".next-workout-summary");
  const navigation = page.getByRole("navigation", { name: "Training sections" });

  await expectBefore(controls, title, "account controls and brand");
  await expectBefore(title, nextWorkout, "page heading and next workout");
  await expectBefore(nextWorkout, profile, "next workout and runner setup");
  await expectDockedAccountHeader(page);
  await expectMobileBottomNavigation(page);

  for (const name of [
    "Account settings",
    "Log out",
    "Edit runner profile",
    "View workout",
    "Home",
    "Plan",
    "Track",
    "Analyze",
  ]) {
    await expectMinimumTouchTarget(
      page.getByRole("button", { name, exact: true }),
      `${name} on signed-in phone home`,
    );
  }
  const finalAction = page.getByRole("button", { name: "Final signed-in action" });
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await expectDockedAccountHeader(page);
  await expect(finalAction).toBeInViewport();
  await expectAboveNavigation(finalAction, navigation, "final signed-in action");
  await expectNoHorizontalOverflow(page, "signed-in home", "at phone width");
});

test("keeps the signed-in home usable with 200% text", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("tests/viewport/signedInHome.html");
  await page.addStyleTag({
    content: ":root { font-size: 200% !important; }",
  });

  await expect
    .poll(() =>
      page.evaluate(() => window.getComputedStyle(document.documentElement).fontSize),
    )
    .toBe("32px");
  await expectHomeVisible(page);

  const controls = page.locator(".session-controls");
  const title = page.getByRole("heading", { level: 1, name: "Home" });
  const profile = page.locator(".runner-profile-entry");
  const nextWorkout = page.locator(".next-workout-summary");
  const navigation = page.getByRole("navigation", { name: "Training sections" });

  await expectBefore(controls, title, "large-text account controls and brand");
  await expectBefore(title, nextWorkout, "large-text page heading and next workout");
  await expectBefore(nextWorkout, profile, "large-text next workout and runner setup");
  await expectDockedAccountHeader(page);
  await expectMobileBottomNavigation(page);
  const finalAction = page.getByRole("button", { name: "Final signed-in action" });
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await expect(finalAction).toBeInViewport();
  await expectAboveNavigation(
    finalAction,
    navigation,
    "large-text final signed-in action",
  );
  await expectNoHorizontalOverflow(
    page,
    "signed-in home",
    "at phone width with 200% text",
  );

  await page.getByRole("button", { name: "Plan", exact: true }).click();
  const planContent = page.getByRole("region", { name: "Plan sample content" });
  await expect(
    page.getByRole("button", { name: "Close Plan Your Workouts panel" }),
  ).toHaveCount(0);
  await expect(planContent).toBeVisible();
  await expect(
    page.getByRole("heading", { level: 1, name: "Plan Your Workouts" }),
  ).toHaveCount(0);
  await expectMobileBottomNavigation(page);
  await expectNoHorizontalOverflow(
    page,
    "signed-in Plan section",
    "at phone width with 200% text",
  );
});

test("keeps the signed-in shell visible and inert behind runner setup", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("tests/viewport/signedInHome.html");

  const navigation = page.getByRole("navigation", {
    name: "Training sections",
  });
  await page.getByRole("button", { name: "Edit runner profile" }).click();

  const dialog = page.getByRole("dialog", {
    name: "Review your starting point",
  });
  const sheet = page.locator(".onboarding-card");
  const close = page.getByRole("button", { name: "Close runner setup" });
  await expect(dialog).toBeVisible();
  await expect(navigation).toBeVisible();
  await expect(navigation).toHaveAttribute("inert", "");
  await expect(
    page.getByRole("button", { name: "Home", exact: true }),
  ).toHaveAttribute("aria-current", "page");
  await expectMinimumTouchTarget(close, "runner setup close action");

  const sheetBounds = await sheet.boundingBox();
  const navigationBounds = await navigation.boundingBox();
  expect(sheetBounds, "runner setup sheet should have bounds").not.toBeNull();
  expect(navigationBounds, "navigation should have bounds").not.toBeNull();
  if (sheetBounds && navigationBounds) {
    expect(
      sheetBounds.y + sheetBounds.height,
      "runner setup should leave the stable bottom navigation visible behind it",
    ).toBeLessThanOrEqual(navigationBounds.y + 0.5);
  }

  await close.click();
  await expect(dialog).toHaveCount(0);
  await expect(navigation).not.toHaveAttribute("inert", "");

  await page.getByRole("button", { name: "Plan", exact: true }).click();
  await page.getByRole("button", { name: "Review runner setup" }).click();
  await expect(dialog).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Plan", exact: true }),
  ).toHaveAttribute("aria-current", "page");
  await expect(navigation).toHaveAttribute("inert", "");

  await close.click();
  await expect(dialog).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Plan", exact: true }),
  ).toHaveAttribute("aria-current", "page");
});

test("uses one complete branded surface while startup is delayed", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("tests/viewport/signedInHome.html?startup=delayed");

  await expect(page.getByRole("heading", { name: "Marathoner." })).toBeVisible();
  await expect(page.getByRole("banner")).toHaveCount(0);
  await expect(
    page.getByRole("navigation", { name: "Training sections" }),
  ).toHaveCount(0);
  await expect(
    page.getByText(
      "This is taking longer than usual. Check your connection.",
    ),
  ).toBeVisible();

  const retry = page.getByRole("button", { name: "Try again" });
  await expectMinimumTouchTarget(retry, "delayed startup retry");
  await retry.click();
  await expect(page.getByRole("alert")).toHaveText("Retry requested");
  await expectNoHorizontalOverflow(
    page,
    "signed-in delayed startup",
    "at phone width",
  );
});

test("keeps the startup surface contained with enlarged text and reduced motion", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("tests/viewport/signedInHome.html?startup=delayed");
  await page.addStyleTag({
    content: ":root { font-size: 200% !important; }",
  });

  await expect(page.getByRole("heading", { name: "Marathoner." })).toBeVisible();
  await expect(
    page.getByText("This is taking longer than usual. Check your connection."),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
  await expect(page.locator(".signed-in-startup-spinner")).toHaveCSS(
    "animation-name",
    "none",
  );
  await expectNoHorizontalOverflow(
    page,
    "signed-in startup",
    "at phone width with 200% text",
  );
});

test("hides training destinations until runner setup is complete", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("tests/viewport/signedInHome.html?setup=incomplete");

  await expect(
    page.getByRole("button", { name: "Resume runner setup" }),
  ).toBeVisible();
  await expectDockedAccountHeader(page);
  await expect(
    page.getByRole("navigation", { name: "Training sections" }),
  ).toHaveCount(0);
  for (const name of ["Home", "Plan", "Track", "Analyze"]) {
    await expect(
      page.getByRole("button", { name, exact: true }),
    ).toHaveCount(0);
  }
  await expectNoHorizontalOverflow(
    page,
    "incomplete runner setup home",
    "at phone width",
  );
});

test("keeps the desktop signed-in header docked above the page", async ({ page }) => {
  await page.setViewportSize({ width: 1_440, height: 900 });
  await page.goto("tests/viewport/signedInHome.html");
  await expectHomeVisible(page);

  const controls = page.locator(".session-controls");
  const title = page.getByRole("heading", { level: 1, name: "Home" });

  await expect(controls).toHaveCSS("position", "fixed");
  await expect(controls).toHaveCSS(
    "background-color",
    "rgb(25, 27, 32)",
  );
  await expectBefore(controls, title, "desktop account header and brand");
  await expect(page.locator(".session-wordmark")).toHaveText("Marathoner.");
  const navigation = page.getByRole("navigation", { name: "Training sections" });
  const headerBounds = await controls.boundingBox();
  const navigationBounds = await navigation.boundingBox();
  expect(headerBounds).not.toBeNull();
  expect(navigationBounds).not.toBeNull();
  if (headerBounds && navigationBounds) {
    expect(navigationBounds.y).toBeGreaterThanOrEqual(headerBounds.y);
    expect(navigationBounds.y + navigationBounds.height).toBeLessThanOrEqual(
      headerBounds.y + headerBounds.height,
    );
  }
  await expect(
    page.getByRole("navigation", { name: "Training sections" }),
  ).toHaveCSS("position", "fixed");
  await expectNoHorizontalOverflow(page, "signed-in home", "at desktop width");
});

test("keeps mobile navigation available while switching sections", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("tests/viewport/signedInHome.html");

  await page.getByRole("button", { name: "Plan", exact: true }).click();
  await expect(
    page.getByRole("region", { name: "Plan Your Workouts" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { level: 1, name: "Plan Your Workouts" }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Plan", exact: true }),
  ).toHaveAttribute("aria-current", "page");
  await expectMobileBottomNavigation(page);
  await expectDockedAccountHeader(page);

  await page.getByRole("button", { name: "Track", exact: true }).click();
  await expect(
    page.getByRole("region", { name: "Track Your Runs" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { level: 1, name: "Track Your Runs" }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Plan", exact: true }),
  ).not.toHaveAttribute("aria-current");
  await expect(
    page.getByRole("button", { name: "Track", exact: true }),
  ).toHaveAttribute("aria-current", "page");
  await expectDockedAccountHeader(page);

  await page.getByRole("button", { name: "Analyze", exact: true }).click();
  await expect(
    page.getByRole("region", { name: "Analyze Your Progress" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { level: 1, name: "Analyze Your Progress" }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Analyze", exact: true }),
  ).toHaveAttribute("aria-current", "page");
  await expectDockedAccountHeader(page);

  const finalAction = page.getByRole("button", { name: "Final section action" });
  await finalAction.scrollIntoViewIfNeeded();
  await expect(finalAction).toBeInViewport();
  await expectAboveNavigation(
    finalAction,
    page.getByRole("navigation", { name: "Training sections" }),
    "final section action",
  );
  await expectNoHorizontalOverflow(
    page,
    "signed-in training section",
    "after mobile tab switching",
  );

  await page.getByRole("button", { name: "Home", exact: true }).click();
  await expectHomeVisible(page);
  await expectNoHorizontalOverflow(
    page,
    "signed-in home",
    "after returning from mobile tabs",
  );
});

test("keeps mobile navigation anchored at the document scroll boundary", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("tests/viewport/signedInHome.html");
  await page.addStyleTag({
    content: `
      @media (max-width: 768px) {
        .main.signed-in-home {
          padding-bottom: calc(5.5rem + 34px);
        }

        .section-navigation {
          padding-bottom: calc(0.375rem + 34px);
        }
      }
    `,
  });

  await expect(page.locator("html")).toHaveCSS("overscroll-behavior-y", "none");
  await expect(page.locator("body")).toHaveCSS("overscroll-behavior-y", "auto");

  const layout = await page.evaluate(() => ({
    viewportHeight: window.innerHeight,
    documentHeight: document.documentElement.scrollHeight,
  }));
  expect(layout.documentHeight).toBeGreaterThan(layout.viewportHeight);

  await page.evaluate(() => {
    window.scrollTo(0, document.documentElement.scrollHeight);
  });
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(0);

  await expectMobileBottomNavigation(page);

  const navigation = page.getByRole("navigation", {
    name: "Training sections",
  });
  await expect(navigation).toHaveCSS("padding-bottom", "40px");
  const navigationHandle = await navigation.elementHandle();
  expect(
    navigationHandle,
    "navigation should have an element handle",
  ).not.toBeNull();

  await page.getByRole("button", { name: "Plan", exact: true }).click();
  await expect(
    page.getByRole("region", { name: "Plan Your Workouts" }),
  ).toBeVisible();
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  expect(
    await navigationHandle?.evaluate(
      (element) =>
        element.isConnected &&
        element === document.querySelector(".section-navigation"),
    ),
    "Home-to-section navigation should reuse the mounted dock",
  ).toBe(true);
  await expectMobileBottomNavigation(page);
});

test("keeps overflowing signed-in content reachable at desktop width", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1_440, height: 900 });
  await page.goto("tests/viewport/signedInHome.html");

  const finalAction = page.getByRole("button", {
    name: "Final signed-in action",
  });
  const layout = await page.evaluate(() => ({
    viewportHeight: window.innerHeight,
    documentHeight: document.documentElement.scrollHeight,
  }));

  expect(layout.documentHeight).toBeGreaterThan(layout.viewportHeight);
  await finalAction.scrollIntoViewIfNeeded();
  await expect(finalAction).toBeInViewport();
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
  await expectNoHorizontalOverflow(
    page,
    "overflowing signed-in home",
    "after scrolling at desktop width",
  );
});


test("emphasizes the existing next-workout targets without hiding its Plan action", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("tests/viewport/signedInHome.html?workout=run");
  const workout = page.getByRole("region", { name: "Tempo run" });
  await expect(workout.locator(".next-workout-target-distance")).toContainText("5 mi");
  await expect(workout.locator(".next-workout-target-duration")).toContainText("45 min");
  await expect(workout).toContainText("Thursday, November 26, 2026");
  await expect(workout).toHaveCSS("background-color", "rgb(32, 76, 186)");
  await expectMinimumTouchTarget(workout.getByRole("button", { name: "View workout" }), "next workout Plan action");
  await page.addStyleTag({ content: ":root { font-size: 200% !important; }" });
  await expectNoHorizontalOverflow(page, "populated next workout", "at 200% text");
  await workout.getByRole("button", { name: "View workout" }).click();
  await expect(page.getByRole("button", { name: "Plan", exact: true })).toHaveAttribute("aria-current", "page");
});

for (const workoutMode of ["duration", "distance"]) {
  test(`keeps a complete labeled ${workoutMode}-only target readable at 200% text`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`tests/viewport/signedInHome.html?workout=${workoutMode}`);
    await page.addStyleTag({ content: ":root { font-size: 200% !important; }" });
    const target = page.locator(`.next-workout-target-${workoutMode}`);
    await expect(target.locator("dt")).toHaveText(`Target ${workoutMode}`);
    await expect(target.locator("dd")).toHaveText(workoutMode === "duration" ? "1 hr 30 min 30 sec" : "5 mi");
    await expect(target.locator("dd")).toBeVisible();
    await expectNoHorizontalOverflow(page, `${workoutMode}-only target`, "at 200% text");
  });
}

for (const width of [390, 1280]) {
  for (const support of ["check", "decision"]) {
    test(`places completed profile after ${support} and guidance at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(`tests/viewport/signedInHome.html?workout=run&support=${support}`);
      const workout = page.locator(".next-workout-summary");
      const guidance = page.locator(".reviewed-guidance-card");
      const trainingAction = page.locator(support === "check"
        ? ".closed-beta-adaptation-surface--entry"
        : ".recommendation-decision-review");
      const profile = page.locator(".runner-profile-entry");
      await expectBefore(workout, guidance, "workout before guidance");
      await expectBefore(guidance, trainingAction, "guidance before training action");
      await expectBefore(trainingAction, profile, "training action before completed profile");
      const guidanceBounds = await guidance.boundingBox();
      const actionBounds = await trainingAction.boundingBox();
      expect(guidanceBounds?.x).toBe(actionBounds?.x);
      expect(guidanceBounds?.width).toBe(actionBounds?.width);
      await expect(guidance).toContainText("Stop and seek qualified help for pain or unusual symptoms.");
      await expect(guidance).toContainText("Provisional beta methodology");
      if (support === "check") {
        await expect(trainingAction).toContainText("It will never change your plan without showing you the exact recommendation first.");
        await expect(trainingAction).toHaveCSS("text-align", "left");
      } else {
        await expect(trainingAction).toContainText("The race date and every later training week remain unchanged");
        await expectMinimumTouchTarget(trainingAction.getByRole("button", { name: "Keep current plan" }), "keep plan action");
        await expectMinimumTouchTarget(trainingAction.getByRole("button", { name: "Apply this change" }), "apply recommendation action");
      }
      await page.addStyleTag({ content: ":root { font-size: 200% !important; }" });
      await expectNoHorizontalOverflow(page, `Home with ${support} and guidance`, "at 200% text");
      const editProfile = profile.getByRole("button", { name: "Edit runner profile" });
      await editProfile.scrollIntoViewIfNeeded();
      await expect(editProfile).toBeInViewport();
      await editProfile.click();
      await expect(page.getByRole("dialog", { name: "Review your starting point" })).toBeVisible();
    });
  }
}

test("keeps incomplete setup before the next workout", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("tests/viewport/signedInHome.html?setup=incomplete");
  await expectBefore(page.locator(".runner-profile-entry"), page.locator(".next-workout-summary"), "incomplete setup before workout");
  await expectMinimumTouchTarget(page.getByRole("button", { name: "Resume runner setup" }), "resume setup action");
});
