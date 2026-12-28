import { expect, test } from "@playwright/test";
import {
  expectMinimumTouchTarget,
  expectNoHorizontalOverflow,
} from "./layoutAssertions";

const viewports = [
  {
    name: "narrow phone",
    width: 320,
    height: 568,
    explanationColumns: 1,
    platformColumns: 1,
    platformCardColumns: 1,
    trustColumns: 1,
  },
  {
    name: "phone",
    width: 390,
    height: 844,
    explanationColumns: 1,
    platformColumns: 1,
    platformCardColumns: 1,
    trustColumns: 1,
  },
  {
    name: "tablet",
    width: 768,
    height: 1_024,
    explanationColumns: 1,
    platformColumns: 1,
    platformCardColumns: 2,
    trustColumns: 1,
  },
  {
    name: "laptop",
    width: 1_280,
    height: 800,
    explanationColumns: 3,
    platformColumns: 2,
    platformCardColumns: 2,
    trustColumns: 3,
  },
  {
    name: "desktop",
    width: 1_440,
    height: 900,
    explanationColumns: 3,
    platformColumns: 2,
    platformCardColumns: 2,
    trustColumns: 3,
  },
] as const;

for (const viewport of viewports) {
  test(`keeps the signed-out landing shell usable at ${viewport.name} width`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    await page.goto("tests/viewport/landing.html");

    const landingFrame = page.locator(".landing-page__frame");
    const landingFrameBounds = await landingFrame.boundingBox();
    expect(
      landingFrameBounds,
      "landing frame should have visible bounds",
    ).not.toBeNull();
    if (viewport.width >= 1_280 && landingFrameBounds) {
      expect(
        landingFrameBounds.width / viewport.width,
        "laptop and desktop landing frames should use at least 90% of the viewport",
      ).toBeGreaterThanOrEqual(0.9);
    }

    const skipLink = page.getByRole("link", { name: "Skip to main content" });
    await page.keyboard.press("Tab");
    await expect(skipLink).toBeFocused();
    await expect(skipLink).toBeInViewport();
    await expectMinimumTouchTarget(skipLink, "skip link");
    await page.keyboard.press("Enter");
    await expect(page.locator("#landing-main-content")).toBeFocused();

    await expect(
      page.getByRole("heading", {
        level: 1,
        name: "Training for a marathon is enough work.",
      }),
    ).toBeVisible();
    await expect(
      page.getByText(
        "Marathoner brings your race date, weekly schedule, training plan, and completed runs into one place. It is built for first-time marathoners who want to understand what to do next and how each week leads to race day.",
      ),
    ).toBeVisible();
    const preview = page.getByRole("complementary", {
      name: "See how one run connects to the rest of your training.",
    });
    await expect(preview).toBeVisible();
    await preview.hover();
    await expect(preview).toHaveAttribute("data-preview-mode", "paused");
    await expect(preview.getByText("Sample data")).toBeVisible();
    await expect(
      preview.getByText(/synthetic|not a live plan|manually entered/i),
    ).toHaveCount(0);
    const previewAreaButtons = ["Plan", "Track", "Analyze"].map((name) =>
      preview.getByRole("button", { name }),
    );
    const followingSection = page.locator(".landing-how-it-works");
    const followingSectionTop = await followingSection.evaluate(
      (section) => section.getBoundingClientRect().top + window.scrollY,
    );
    const expectStablePreviewLayout = async () => {
      await expect
        .poll(() =>
          followingSection.evaluate(
            (section) => section.getBoundingClientRect().top + window.scrollY,
          ),
        )
        .toBeCloseTo(followingSectionTop, 1);
    };
    await expect(preview.getByRole("button")).toHaveCount(3);
    await expect(preview.getByRole("link")).toHaveCount(0);
    const demoCursor = preview.getByTestId("landing-preview-cursor");
    await expect(demoCursor).toBeVisible();
    const cursorBounds = await demoCursor.boundingBox();
    expect(cursorBounds, "demo cursor should have visible bounds").not.toBeNull();
    if (cursorBounds) {
      expect(cursorBounds.width).toBeGreaterThanOrEqual(32);
      expect(cursorBounds.height).toBeGreaterThanOrEqual(40);
    }
    await previewAreaButtons[1].click();
    await expect(preview.getByText("Run ready for review")).toBeVisible();
    await expectStablePreviewLayout();
    await previewAreaButtons[2].click();
    await expect(preview.getByText("12.8 mi")).toBeVisible();
    await expectStablePreviewLayout();
    await previewAreaButtons[0].click();
    await expect(preview.getByText("Today · Easy run")).toBeVisible();
    await expectStablePreviewLayout();
    await expect(preview).toHaveAttribute("data-preview-mode", "manual");
    await expect(
      page.getByRole("heading", { name: "New account registration is closed." }),
    ).toBeVisible();
    const interestSignup = page.locator("#interest-list");
    await expect(interestSignup).toBeVisible();
    await expect(
      interestSignup.getByRole("textbox", { name: "Email address" }),
    ).toBeVisible();
    await expect(
      interestSignup.getByRole("checkbox", {
        name: /Email me occasional Marathoner product and beta-access updates/i,
      }),
    ).toBeVisible();
    await expect(
      interestSignup.getByRole("button", { name: "Get updates" }),
    ).toBeVisible();
    const updatesLink = page
      .locator(".landing-hero")
      .getByRole("link", { name: "Get Marathoner updates" });
    await expect(updatesLink).toHaveAttribute("href", "#interest-list");
    await updatesLink.click();
    await expect(page).toHaveURL(/#interest-list$/);
    await expect(interestSignup).toBeVisible();
    const accessLink = page.getByRole("link", {
      name: "Current access",
      exact: true,
    });
    await expect(accessLink).toHaveAttribute("href", "#access-status");
    await accessLink.click();
    await expect(page).toHaveURL(/#access-status$/);
    await expect(page.locator("#access-status")).toBeVisible();
    await expect(
      page
        .locator(".landing-hero")
        .getByText("Private founding beta testing is underway.", {
          exact: true,
        }),
    ).toBeVisible();
    const explanation = page.getByRole("region", {
      name: "Start with the week you can actually train.",
    });
    await expect(explanation).toBeVisible();
    await expect(
      explanation.getByRole("heading", { name: "Plan around your life" }),
    ).toBeVisible();
    await expect(
      explanation.getByRole("heading", { name: "Track what matters" }),
    ).toBeVisible();
    await expect(
      explanation.getByRole("heading", { name: "Adjust with confidence" }),
    ).toBeVisible();
    await expect
      .poll(() =>
        explanation
          .locator(".landing-how-it-works__cards")
          .evaluate(
            (cards) =>
              window.getComputedStyle(cards).gridTemplateColumns.split(" ")
                .length,
          ),
      )
      .toBe(viewport.explanationColumns);
    const platforms = page.getByRole("region", {
      name: "Keep up with training on your phone. See the full picture on the web.",
    });
    await expect(platforms).toBeVisible();
    await expect(
      platforms.getByText("Private founding beta testing is underway."),
    ).toBeVisible();
    await expect(
      platforms.getByRole("link", { name: "View beta access details" }),
    ).toHaveAttribute("href", "#access-status");
    await expect(
      platforms.getByRole("button", { name: "Log in on web" }),
    ).toBeVisible();
    await expect
      .poll(() =>
        platforms.evaluate(
          (section) =>
            window.getComputedStyle(section).gridTemplateColumns.split(" ")
              .length,
        ),
      )
      .toBe(viewport.platformColumns);
    await expect
      .poll(() =>
        platforms
          .locator(".landing-platforms__cards")
          .evaluate(
            (cards) =>
              window.getComputedStyle(cards).gridTemplateColumns.split(" ")
                .length,
          ),
      )
      .toBe(viewport.platformCardColumns);
    await expect
      .poll(() =>
        page
          .locator(".trust-grid")
          .evaluate(
            (grid) =>
              window.getComputedStyle(grid).gridTemplateColumns.split(" ")
                .length,
          ),
      )
      .toBe(viewport.trustColumns);
    const headerLogin = page.getByRole("button", {
      name: "Log in",
      exact: true,
    });
    const webLogin = platforms.getByRole("button", {
      name: "Log in on web",
    });
    await expect(headerLogin).toBeVisible();
    await expect(webLogin).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Log in on web" }),
    ).toHaveCount(1);

    const touchTargets = [
      {
        locator: page
          .locator(".landing-header")
          .getByRole("link", { name: "Current access" }),
        label: "header access link",
      },
      { locator: headerLogin, label: "header login button" },
      {
        locator: page
          .locator(".landing-hero")
          .getByRole("link", { name: "Get Marathoner updates" }),
        label: "hero updates link",
      },
      ...previewAreaButtons.map((locator, index) => ({
        locator,
        label: `${["Plan", "Track", "Analyze"][index]} preview button`,
      })),
      {
        locator: platforms.getByRole("link", {
          name: "View beta access details",
        }),
        label: "iOS status link",
      },
      { locator: webLogin, label: "platform login button" },
      {
        locator: interestSignup.getByRole("button", { name: "Get updates" }),
        label: "interest-list submit button",
      },
      {
        locator: interestSignup.locator(".interest-signup__consent"),
        label: "interest-list consent control",
      },
      ...["Access", "Privacy and data", "Support and deletion"].map(
        (name) => ({
          locator: page
            .getByRole("navigation", { name: "Beta trust information" })
            .getByRole("link", { name, exact: true }),
          label: `${name} trust link`,
        }),
      ),
    ];

    for (const target of touchTargets) {
      await expectMinimumTouchTarget(target.locator, target.label);
    }

    await expectNoHorizontalOverflow(
      page,
      "Public landing page",
      "before login",
    );

    await webLogin.click();
    const loginDialog = page.getByRole("dialog", {
      name: "Existing account login",
    });
    await expect(loginDialog).toBeVisible();
    await expect(loginDialog).toHaveCSS("background-color", "rgb(255, 255, 255)");
    await expect(loginDialog).toHaveCSS("border-color", "rgb(225, 228, 233)");
    await expect(loginDialog).toHaveCSS("border-radius", "12px");
    await expect(loginDialog.getByRole("heading")).toHaveCSS(
      "color",
      "rgb(22, 25, 31)",
    );
    await expect(loginDialog.getByLabel("Email")).toHaveCSS(
      "border-color",
      "rgb(163, 170, 182)",
    );
    await expect(
      loginDialog.getByRole("button", { name: "Log in", exact: true }),
    ).toHaveCSS("background-color", "rgb(22, 25, 31)");
    await expect(
      loginDialog.getByRole("button", { name: "Forgot password?" }),
    ).toHaveCSS("color", "rgb(33, 85, 216)");
    const dialogBounds = await loginDialog.boundingBox();
    expect(dialogBounds, "login dialog should have visible bounds").not.toBeNull();
    if (dialogBounds) {
      expect(dialogBounds.x).toBeGreaterThanOrEqual(0);
      expect(dialogBounds.y).toBeGreaterThanOrEqual(0);
      expect(dialogBounds.x + dialogBounds.width).toBeLessThanOrEqual(
        viewport.width,
      );
      expect(dialogBounds.y + dialogBounds.height).toBeLessThanOrEqual(
        viewport.height,
      );
    }
    await expectNoHorizontalOverflow(
      page,
      "Public landing page",
      "with the login dialog open",
    );

    await page.getByRole("button", { name: "Close login" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(webLogin).toBeFocused();
  });
}

test("keeps the public site light while the application theme stays dark", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1_440, height: 900 });
  await page.goto("tests/viewport/landing.html");

  await expect(page.locator("html")).toHaveCSS(
    "background-color",
    "rgb(16, 17, 20)",
  );

  const landingPage = page.getByTestId("public-landing-page");
  await expect(landingPage).toHaveCSS("color-scheme", "light");
  await expect(landingPage).toHaveCSS(
    "background-color",
    "rgb(244, 245, 246)",
  );
  await expect(page.locator(".landing-header")).toHaveCSS(
    "background-color",
    "rgb(255, 255, 255)",
  );
  await expect(page.locator(".landing-platforms")).toHaveCSS(
    "background-color",
    "rgb(22, 25, 31)",
  );
});

test("keeps signed-out content below iPhone safe areas", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("tests/viewport/landing.html");
  await page.addStyleTag({
    content: `
      .landing-page {
        --landing-safe-area-top: 47px;
        --landing-safe-area-bottom: 34px;
      }
    `,
  });

  const landingFrame = page.locator(".landing-page__frame");
  await expect(landingFrame).toHaveCSS("padding-top", "63px");
  await expect(landingFrame).toHaveCSS("padding-bottom", "66px");

  const headerBounds = await page.locator(".landing-header").boundingBox();
  expect(headerBounds, "landing header should have visible bounds").not.toBeNull();
  if (headerBounds) expect(headerBounds.y).toBeGreaterThanOrEqual(63);

  await expectNoHorizontalOverflow(
    page,
    "Public landing page",
    "with simulated iPhone safe areas",
  );
});

test("uses semantic authentication feedback and keeps password reset in the same dialog", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("tests/viewport/landing.html");

  await page
    .locator(".landing-header")
    .getByRole("button", { name: "Log in" })
    .click();
  const loginDialog = page.getByRole("dialog", {
    name: "Existing account login",
  });
  await loginDialog
    .getByRole("button", { name: "Log in", exact: true })
    .click();

  const error = loginDialog.getByRole("alert");
  await expect(error).toHaveText("Enter a valid email address.");
  await expect(error).toHaveCSS("background-color", "rgb(255, 242, 241)");
  await expect(error).toHaveCSS("border-color", "rgb(228, 170, 166)");
  await expect(error).toHaveCSS("color", "rgb(161, 38, 32)");

  await loginDialog.getByRole("button", { name: "Forgot password?" }).click();
  const resetDialog = page.getByRole("dialog", {
    name: "Reset your password",
  });
  await expect(resetDialog).toBeVisible();
  await expect(resetDialog.getByLabel("Email", { exact: true })).toBeFocused();
  await expectNoHorizontalOverflow(
    page,
    "Public landing page",
    "with the password-reset dialog open",
  );
});

test("keeps the surrounding page fixed during the automatic preview walkthrough", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1_280, height: 800 });
  await page.goto("tests/viewport/landing.html");

  const followingSection = page.locator(".landing-how-it-works");
  const initialTop = await followingSection.evaluate(
    (section) => section.getBoundingClientRect().top + window.scrollY,
  );
  const expectFollowingSectionToStayPut = async () => {
    await expect
      .poll(() =>
        followingSection.evaluate(
          (section) => section.getBoundingClientRect().top + window.scrollY,
        ),
      )
      .toBeCloseTo(initialTop, 1);
  };

  const preview = page.getByRole("complementary", {
    name: "See how one run connects to the rest of your training.",
  });
  await expect(preview).toHaveAttribute("data-preview-mode", "automatic");
  await expect(preview.getByRole("button", { name: "Track" })).toHaveAttribute(
    "aria-pressed",
    "true",
    { timeout: 4_000 },
  );
  await expectFollowingSectionToStayPut();
  await expect(
    preview.getByRole("button", { name: "Analyze" }),
  ).toHaveAttribute("aria-pressed", "true", { timeout: 4_000 });
  await expectFollowingSectionToStayPut();
});

test("scrolls from ordinary landing-page content at desktop width", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1_280, height: 720 });
  await page.goto("tests/viewport/landing.html");

  const heroHeading = page.getByRole("heading", {
    name: "Training for a marathon is enough work.",
  });
  const heroHeadingBounds = await heroHeading.boundingBox();
  if (heroHeadingBounds === null) {
    throw new Error("Landing hero heading should have visible bounds");
  }

  await page.mouse.move(
    heroHeadingBounds.x + heroHeadingBounds.width / 2,
    heroHeadingBounds.y + heroHeadingBounds.height / 2,
  );
  await page.mouse.wheel(0, 500);

  await expect
    .poll(() => page.evaluate(() => window.scrollY))
    .toBeGreaterThan(0);
});

test("keeps the stabilized preview static when reduced motion is requested", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("tests/viewport/landing.html");

  const preview = page.getByRole("complementary", {
    name: "See how one run connects to the rest of your training.",
  });
  const activePanel = preview.getByRole("region", { name: "Plan preview" });

  await expect(preview).toHaveAttribute("data-preview-mode", "reduced-motion");
  await expect(preview.getByTestId("landing-preview-cursor")).toHaveCount(0);
  await expect(activePanel).toHaveCSS("animation-name", "none");
});

test("the real web entry stays public while session code is still downloading", async ({ page }) => {
  let release!: () => void;
  const held = new Promise<void>(resolve => { release = resolve; });
  await page.route("**/*", async route => {
    const url = new URL(route.request().url());
    if (url.hostname !== "127.0.0.1") return route.abort();
    if (url.pathname.endsWith("/Session.tsx")) await held;
    return route.continue();
  });
  await page.addInitScript(() => {
    const record = () => {
      if (document.querySelector(".startup-shell, .signed-in-startup")?.getBoundingClientRect().height) {
        document.documentElement.dataset.loaderSeen = "true";
      }
      requestAnimationFrame(record);
    };
    requestAnimationFrame(record);
  });
  try {
    await page.goto("/", { waitUntil: "domcontentloaded" });
    await expect(page.getByTestId("public-landing-page")).toBeVisible();
    await page.getByRole("button", { name: "Log in", exact: true }).click();
    await expect(page.getByRole("button", { name: "Connecting…" })).toBeDisabled();
    await expect(page.locator("html")).not.toHaveAttribute("data-loader-seen", "true");
    await page.getByRole("button", { name: "Close login" }).click();
    await page.getByRole("link", { name: "Get Marathoner updates" }).first().click();
    await expect(page).toHaveURL(/#interest-list$/);
  } finally {
    release();
  }
});
