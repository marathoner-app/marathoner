import { expect, test, type Locator, type Page } from "@playwright/test";
import {
  expectMinimumTouchTarget,
  expectNoHorizontalOverflow,
} from "./layoutAssertions";

async function tokenColor(page: Page, token: string) {
  return page.evaluate((name) => {
    const sample = document.createElement("span");
    sample.style.color = `var(${name})`;
    document.body.append(sample);
    const color = getComputedStyle(sample).color;
    sample.remove();
    return color;
  }, token);
}

const phoneViewport = { width: 390, height: 844 };

test.use({ viewport: phoneViewport });

test("shows retirement results at the restored shoe-management focus", async ({ page }) => {
  await page.goto("tests/viewport/track.html?shell=1");
  await page.getByRole("button", { name: "Shoes", exact: true }).click();
  const shoeForm = page.getByRole("form", { name: "Add new shoes" });
  for (const name of ["Daily Trainer", "Long Run Trainer", "Recovery Trainer"]) {
    await shoeForm.getByRole("textbox", { name: "Shoe name" }).fill(name);
    await shoeForm.getByRole("button", { name: "Add shoe", exact: true }).click();
  }
  await page.getByRole("button", { name: "Retire Recovery Trainer", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Retire shoe", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Shoe Mileage" })).toBeFocused();
  await expect(page.getByRole("status")).toHaveText("Recovery Trainer retired.");
  await expect(page.getByRole("status")).toBeInViewport();
});

test("keeps a failed deletion beside the surviving history record", async ({ page }) => {
  await page.goto("tests/viewport/track.html?shell=1&history=1&delete-error=1");
  await page.getByRole("button", { name: "Show all 3 runs" }).click();
  const deleteButton = page.getByRole("button", { name: "Delete run from 2026-10-19", exact: true });
  await deleteButton.click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete 2026-10-19 run", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(deleteButton).toBeFocused();
  await expect(page.getByRole("alert")).toBeInViewport();
  await expect(page.getByRole("alert")).toHaveText("The run could not be deleted. Try again.");
  await expect(page.getByRole("heading", { name: "2026-10-19", exact: true })).toBeVisible();
});

test("keeps setup navigation, draft values, and operation feedback visible", async ({ page }) => {
  await page.goto("tests/viewport/track.html?shell=1");
  const runForm = page.getByRole("form", { name: "Log a completed run" });
  await runForm.getByLabel("Distance (miles)").fill("5");
  await page.getByRole("link", { name: "Add shoes", exact: true }).click();
  const name = page.getByRole("textbox", { name: "Shoe name" });
  await expect(name).toBeFocused();
  const shoeForm = page.getByRole("form", { name: "Add new shoes" });
  await shoeForm.getByRole("button", { name: "Add shoe", exact: true }).click();
  await expect(shoeForm.getByRole("alert")).toBeInViewport();
  await page.getByRole("button", { name: "Runs", exact: true }).click();
  await expect(page.getByText("Check Shoes for a save error.")).toBeVisible();
  await page.getByRole("button", { name: "Shoes", exact: true }).click();
  await expect(shoeForm.getByRole("alert")).toHaveText("Enter a name for the shoe.");
  await name.fill("Daily Trainer");
  await shoeForm.getByRole("button", { name: "Add shoe", exact: true }).click();
  await expect(shoeForm.getByRole("status")).toBeInViewport();
  await page.getByRole("link", { name: "Return to logging" }).click();
  await expect(runForm.getByLabel("Run date")).toBeFocused();
  await expect(runForm.getByLabel("Distance (miles)")).toHaveValue("5");
  await expect(runForm.getByLabel("Running shoes")).toHaveValue("viewport-shoe-1");
  await runForm.getByLabel("Running shoes").selectOption("");
  await runForm.getByRole("button", { name: "Log Run", exact: true }).click();
  await expect(runForm.getByRole("alert")).toBeInViewport();
  await expect(runForm.getByRole("alert")).toHaveText("Choose running shoes for this run.");
  await runForm.getByLabel("Running shoes").selectOption("viewport-shoe-1");
  await runForm.getByRole("group", { name: "Elapsed time", exact: true }).getByLabel("Minutes").fill("45");
  await runForm.getByLabel("Did pain or unusual symptoms affect this run?").selectOption("no");
  await runForm.getByRole("button", { name: "Log Run", exact: true }).click();
  await expect(runForm.getByRole("status")).toBeInViewport();
  await expect(runForm.getByRole("status")).toContainText("Run logged for");
  await expect(page.getByRole("status")).toHaveCount(1);
  await expectNoHorizontalOverflow(page, "Track", "after logging with local feedback");
  await page.getByRole("link", { name: "History" }).click();
  await expect(page.getByRole("heading", { name: "Logged Runs" })).toBeFocused();
  await expect(page.getByRole("region", { name: "Logged Runs" }).getByText("45:00")).toBeVisible();
});

async function expectMinimumTouchTargets(
  targets: ReadonlyArray<{ locator: Locator; label: string }>,
) {
  for (const target of targets) {
    await expectMinimumTouchTarget(target.locator, target.label);
  }
}

async function expectComfortableLargeTextControl(
  locator: Locator,
  label: string,
) {
  const dimensions = await locator.evaluate((element) => {
    const style = window.getComputedStyle(element);
    const fontSize = Number.parseFloat(style.fontSize);
    const bounds = element.getBoundingClientRect();
    return {
      fontSize,
      height: bounds.height,
      paddingTop: Number.parseFloat(style.paddingTop),
      paddingBottom: Number.parseFloat(style.paddingBottom),
    };
  });

  expect(
    dimensions.height,
    `${label} should grow with its enlarged text`,
  ).toBeGreaterThanOrEqual(dimensions.fontSize * 2.25);
  expect(
    dimensions.paddingTop,
    `${label} should keep top inset around enlarged text`,
  ).toBeGreaterThanOrEqual(dimensions.fontSize * 0.3);
  expect(
    dimensions.paddingBottom,
    `${label} should keep bottom inset around enlarged text`,
  ).toBeGreaterThanOrEqual(dimensions.fontSize * 0.3);
}

async function expectContainedIosDateControl(locator: Locator, label: string) {
  const layout = await locator.evaluate((element) => {
    const input = element as HTMLInputElement;
    const card = input.closest<HTMLElement>(".entry, .run-history");
    if (card === null) throw new Error("Track date input card was not found.");

    const style = window.getComputedStyle(input);
    const inputBounds = input.getBoundingClientRect();
    const cardBounds = card.getBoundingClientRect();
    return {
      appearance: style.appearance,
      overflowX: style.overflowX,
      inputLeft: inputBounds.left,
      inputRight: inputBounds.right,
      cardLeft: cardBounds.left,
      cardRight: cardBounds.right,
    };
  });

  expect(layout.appearance, `${label} should suppress WebKit's intrinsic width`).toBe(
    "none",
  );
  expect(
    ["hidden", "clip"],
    `${label} should clip its native date value`,
  ).toContain(layout.overflowX);
  expect(
    layout.inputLeft,
    `${label} should stay inside its Track card`,
  ).toBeGreaterThanOrEqual(layout.cardLeft - 0.5);
  expect(
    layout.inputRight,
    `${label} should stay inside its Track card`,
  ).toBeLessThanOrEqual(layout.cardRight + 0.5);
}

async function expectEvenDurationSegments(
  segments: readonly [Locator, Locator, Locator],
  textSizeLabel: string,
) {
  const boxes = await Promise.all(segments.map((segment) => segment.boundingBox()));
  expect(boxes, `duration segments should be visible at ${textSizeLabel}`).not.toContain(
    null,
  );

  const [hours, minutes, seconds] = boxes as [
    NonNullable<(typeof boxes)[number]>,
    NonNullable<(typeof boxes)[number]>,
    NonNullable<(typeof boxes)[number]>,
  ];
  const widths = [hours.width, minutes.width, seconds.width];
  const gaps = [
    minutes.x - (hours.x + hours.width),
    seconds.x - (minutes.x + minutes.width),
  ];

  expect(
    Math.max(...widths) - Math.min(...widths),
    `duration segments should have equal widths at ${textSizeLabel}: ${widths.join(", ")}`,
  ).toBeLessThanOrEqual(1);
  expect(
    Math.abs(gaps[0] - gaps[1]),
    `duration segments should have equal gaps at ${textSizeLabel}: ${gaps.join(", ")}`,
  ).toBeLessThanOrEqual(1);
}

async function expectTrackerCardsToContainControls(
  page: Page,
  textSizeLabel: string,
) {
  const cards = page.locator(".entry, .shoe-tracking, .run-history");

  for (let index = 0; index < (await cards.count()); index += 1) {
    const card = cards.nth(index);
    const overflow = await card.evaluate((element) => {
      const cardBounds = element.getBoundingClientRect();
      return Array.from(
        element.querySelectorAll<HTMLElement>("h2, h3, input, select, textarea, button"),
      )
        .filter((child) => {
          const style = window.getComputedStyle(child);
          if (style.display === "none" || style.visibility === "hidden") return false;
          const bounds = child.getBoundingClientRect();
          return (
            bounds.left < cardBounds.left - 0.5 ||
            bounds.right > cardBounds.right + 0.5
          );
        })
        .map((child) => {
          const bounds = child.getBoundingClientRect();
          return `${child.tagName.toLowerCase()} (${Math.round(bounds.left)}..${Math.round(bounds.right)}) ${child.textContent?.trim() ?? child.getAttribute("name") ?? ""}`;
        });
    });

    expect(
      overflow,
      `Track card ${index + 1} should contain its headings and controls at ${textSizeLabel}`,
    ).toEqual([]);
  }
}

async function exerciseTrackWorkflow(page: Page, textSizeLabel: string) {
  const switcher = page.getByRole("group", { name: "Track view" });
  const shoes = switcher.getByRole("button", { name: "Shoes" });
  const runs = switcher.getByRole("button", { name: "Runs" });
  await expect(runs).toHaveAttribute("aria-pressed", "true");
  await expectMinimumTouchTarget(shoes, "Shoes view");
  await expectMinimumTouchTarget(runs, "Runs view");
  await shoes.click();
  const shoeName = page.getByPlaceholder("Shoe Name");
  const startingDistance = page.getByLabel(/Distance already on this shoe/);
  const addShoe = page.getByRole("button", { name: "Add shoe" });
  await expect(shoeName).toBeVisible();
  await expect(addShoe).toBeVisible();
  await expectMinimumTouchTargets([
    { locator: shoeName, label: `shoe name at ${textSizeLabel}` },
    {
      locator: startingDistance,
      label: `shoe starting distance at ${textSizeLabel}`,
    },
    { locator: addShoe, label: `add shoe at ${textSizeLabel}` },
  ]);
  await shoeName.fill("Daily Trainer");
  await addShoe.click();
  await expect(page.getByText("Total: 0 mi")).toBeVisible();
  const defaultShoe = page.getByRole("combobox", {
    name: "Default shoe for imported runs",
  });
  await expect(defaultShoe).toHaveValue("viewport-shoe-1");
  await expectMinimumTouchTarget(
    defaultShoe,
    `default imported-run shoe at ${textSizeLabel}`,
  );
  await expectNoHorizontalOverflow(
    page,
    "Track",
    `after adding a shoe at ${textSizeLabel}`,
  );
  await expectTrackerCardsToContainControls(page, textSizeLabel);

  await runs.click();
  const runDate = page.getByRole("textbox", { name: "Run date" });
  const runDistance = page.getByRole("spinbutton", { name: "Distance (miles)" });
  const runDuration = page.getByRole("group", { name: "Elapsed time" });
  const runDurationHours = runDuration.getByRole("spinbutton", {
    name: "Elapsed time hours",
  });
  const runDurationMinutes = runDuration.getByRole("spinbutton", {
    name: "Elapsed time minutes",
  });
  const runDurationSeconds = runDuration.getByRole("spinbutton", {
    name: "Elapsed time seconds",
  });
  await expectEvenDurationSegments(
    [runDurationHours, runDurationMinutes, runDurationSeconds],
    textSizeLabel,
  );
  const runningShoes = page.getByRole("combobox", { name: "Running shoes" });
  const plannedWorkout = page.getByRole("combobox", { name: "Planned workout" });
  const perceivedEffort = page.getByRole("combobox", {
    name: "Perceived effort (optional)",
  });
  const unusualPain = page.getByRole("combobox", {
    name: "Did pain or unusual symptoms affect this run?",
  });
  const runNotes = page.getByRole("textbox", { name: "Run notes (optional)" });
  const logRun = page.getByRole("button", { name: "Log Run" });
  await expectMinimumTouchTargets([
    { locator: runDate, label: `run date at ${textSizeLabel}` },
    { locator: runDistance, label: `run distance at ${textSizeLabel}` },
    { locator: runDurationHours, label: `run duration hours at ${textSizeLabel}` },
    {
      locator: runDurationMinutes,
      label: `run duration minutes at ${textSizeLabel}`,
    },
    {
      locator: runDurationSeconds,
      label: `run duration seconds at ${textSizeLabel}`,
    },
    { locator: runningShoes, label: `running shoes at ${textSizeLabel}` },
    { locator: plannedWorkout, label: `planned workout at ${textSizeLabel}` },
    { locator: perceivedEffort, label: `perceived effort at ${textSizeLabel}` },
    { locator: unusualPain, label: `pain or symptom answer at ${textSizeLabel}` },
    { locator: runNotes, label: `run notes at ${textSizeLabel}` },
    { locator: logRun, label: `log run at ${textSizeLabel}` },
  ]);

  await runDistance.fill("5");
  await runDurationMinutes.fill("45");
  await runDurationSeconds.fill("30");
  await runningShoes.selectOption({
    label: "Daily Trainer (0 mi)",
  });
  await unusualPain.selectOption("no");
  await expect(logRun).toBeVisible();
  await logRun.click();

  const runSummary = page.getByRole("region", { name: "Logged Runs" }).getByText("45:30");
  await expect(runSummary).toBeVisible();
  await expectNoHorizontalOverflow(
    page,
    "Track",
    `after logging a run at ${textSizeLabel}`,
  );

  const edit = page.getByRole("button", { name: "Edit" });
  const deleteRun = page.getByRole("button", { name: /Delete run from/ });
  await expectMinimumTouchTargets([
    { locator: edit, label: `edit run at ${textSizeLabel}` },
    { locator: deleteRun, label: `delete run at ${textSizeLabel}` },
  ]);
  await edit.scrollIntoViewIfNeeded();
  await expect(edit).toBeInViewport();
  await edit.click();
  const editForm = page.getByRole("form", { name: /Edit run from/ });
  await expect(editForm).toBeVisible();
  await expectMinimumTouchTargets([
    {
      locator: editForm.getByRole("textbox", { name: "Edit run date" }),
      label: `edit run date at ${textSizeLabel}`,
    },
    {
      locator: editForm.getByRole("spinbutton", {
        name: "Edit distance (miles)",
      }),
      label: `edit miles at ${textSizeLabel}`,
    },
    {
      locator: editForm.getByRole("spinbutton", {
        name: "Edit elapsed time hours",
      }),
      label: `edit elapsed hours at ${textSizeLabel}`,
    },
    {
      locator: editForm.getByRole("spinbutton", {
        name: "Edit elapsed time minutes",
      }),
      label: `edit elapsed minutes at ${textSizeLabel}`,
    },
    {
      locator: editForm.getByRole("spinbutton", {
        name: "Edit elapsed time seconds",
      }),
      label: `edit elapsed seconds at ${textSizeLabel}`,
    },
    {
      locator: editForm.getByRole("combobox", { name: "Edit running shoes" }),
      label: `edit running shoes at ${textSizeLabel}`,
    },
    {
      locator: editForm.getByRole("combobox", {
        name: "Edit perceived effort (optional)",
      }),
      label: `edit perceived effort at ${textSizeLabel}`,
    },
    {
      locator: editForm.getByRole("combobox", {
        name: "Did pain or unusual symptoms affect this run?",
      }),
      label: `edit pain or symptom answer at ${textSizeLabel}`,
    },
    {
      locator: editForm.getByRole("textbox", {
        name: "Edit run notes (optional)",
      }),
      label: `edit run notes at ${textSizeLabel}`,
    },
    {
      locator: editForm.getByRole("button", { name: "Save" }),
      label: `save edited run at ${textSizeLabel}`,
    },
    {
      locator: editForm.getByRole("button", { name: "Cancel" }),
      label: `cancel run editing at ${textSizeLabel}`,
    },
  ]);
  await expectNoHorizontalOverflow(
    page,
    "Track",
    `while editing a run at ${textSizeLabel}`,
  );
  await expectTrackerCardsToContainControls(page, textSizeLabel);
  await page.getByRole("button", { name: "Cancel" }).click();

  await deleteRun.scrollIntoViewIfNeeded();
  await expect(deleteRun).toBeInViewport();
  await deleteRun.click();
  await expect(
    page.getByRole("dialog", { name: "Delete this completed run?" }),
  ).toBeVisible();
  const cancelDeletion = page.getByRole("button", { name: "Cancel" });
  const confirmDeletion = page.getByRole("button", {
    name: /Delete \d{4}-\d{2}-\d{2} run/,
  });
  await expectMinimumTouchTargets([
    { locator: cancelDeletion, label: `cancel deletion at ${textSizeLabel}` },
    { locator: confirmDeletion, label: `confirm deletion at ${textSizeLabel}` },
  ]);
  await cancelDeletion.scrollIntoViewIfNeeded();
  await expect(cancelDeletion).toBeInViewport();
  await confirmDeletion.scrollIntoViewIfNeeded();
  await expect(confirmDeletion).toBeInViewport();
  await expectNoHorizontalOverflow(
    page,
    "Track",
    `with the delete confirmation open at ${textSizeLabel}`,
  );
}

test("keeps the complete Track workflow usable at phone width", async ({ page }) => {
  await page.goto("tests/viewport/track.html");

  await exerciseTrackWorkflow(page, "default text size");
});

test("keeps shoes accessible while run history stays compact and searchable", async ({
  page,
}) => {
  await page.goto("tests/viewport/track.html?history=1");

  const shoeCard = page.locator(".shoe-tracking");
  const historyCard = page.locator(".run-history");
  await expect(shoeCard).toBeHidden();
  await expect(historyCard).toBeVisible();

  await expect(page.getByRole("heading", { name: "2026-10-21", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "2026-10-20", exact: true })).toHaveCount(0);
  const showAll = page.getByRole("button", { name: "Show all 3 runs" });
  await expectMinimumTouchTarget(showAll, "show all run history");
  await showAll.click();
  await expect(page.getByRole("heading", { name: "2026-10-20", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "2026-10-19", exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Show fewer" }).click();
  await expect(page.getByRole("heading", { name: "2026-10-20", exact: true })).toHaveCount(0);

  const dateFilter = page.getByLabel("Find by date");
  await expectMinimumTouchTarget(dateFilter, "run-history date filter");
  await dateFilter.fill("2026-10-19");
  await expect(page.getByRole("heading", { name: "2026-10-19", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "2026-10-21", exact: true })).toHaveCount(0);

  await page.getByRole("button", { name: "Shoes", exact: true }).click();
  await expect(shoeCard).toBeVisible();
  await expect(historyCard).toBeHidden();
  await page.getByRole("button", { name: "Runs", exact: true }).click();
  await expect(dateFilter).toHaveValue("2026-10-19");
  await dateFilter.fill("2026-10-18");
  await expect(page.getByText("No runs logged on 2026-10-18.")).toBeVisible();
  await page.getByRole("button", { name: "Clear date" }).click();
  await expect(page.getByRole("heading", { name: "2026-10-21", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "2026-10-19", exact: true })).toHaveCount(0);

  await expectNoHorizontalOverflow(
    page,
    "Track",
    "with compact searchable run history",
  );
  await expectTrackerCardsToContainControls(
    page,
    "compact searchable run history",
  );
});

test("contains both native iOS date controls within their Track cards", async ({
  page,
}) => {
  await page.goto("tests/viewport/track.html?history=1");

  const runDate = page.getByLabel("Run date");
  const historyDate = page.getByLabel("Find by date");

  await expectContainedIosDateControl(runDate, "run-entry date");
  await expectContainedIosDateControl(historyDate, "run-history date filter");
  await expectNoHorizontalOverflow(
    page,
    "Track",
    "with both iOS date controls rendered",
  );
});

test("keeps the complete Track workflow usable with 200% text", async ({
  page,
}) => {
  await page.goto("tests/viewport/track.html");
  await page.addStyleTag({
    content: ":root { font-size: 200% !important; }",
  });

  await expect
    .poll(() =>
      page.evaluate(() => window.getComputedStyle(document.documentElement).fontSize),
    )
    .toBe("32px");
  await expectNoHorizontalOverflow(page, "Track", "before interaction at 200% text");

  await exerciseTrackWorkflow(page, "200% text");
});

test("grows run-entry controls around dynamically enlarged text", async ({
  page,
}) => {
  await page.goto("tests/viewport/track.html");
  await page.addStyleTag({
    content: `
      .run-entry-form select,
      .run-entry-form textarea {
        font-size: 200% !important;
      }
    `,
  });

  const plannedWorkout = page.getByRole("combobox", { name: "Planned workout" });
  const perceivedEffort = page.getByRole("combobox", {
    name: "Perceived effort (optional)",
  });
  const runNotes = page.getByRole("textbox", { name: "Run notes (optional)" });

  await expectComfortableLargeTextControl(
    plannedWorkout,
    "Planned workout selector",
  );
  await expectComfortableLargeTextControl(
    perceivedEffort,
    "Perceived effort selector",
  );
  await expectComfortableLargeTextControl(runNotes, "Run notes input");

  await runNotes.fill("Comfortable large-text entry");
  await expect(runNotes).toHaveValue("Comfortable large-text entry");
  await expectNoHorizontalOverflow(
    page,
    "Track",
    "with dynamically enlarged run-entry text",
  );
});

test("keeps imported-run details usable at phone width", async ({ page }) => {
  await page.goto("tests/viewport/track.html?imported=1");

  await expect(page.getByText("Imported from Garmin via Apple Health")).toBeInViewport();
  await expect(page.getByText("Average heart rate", { exact: true })).toBeInViewport();
  await page.getByRole("link", { name: "Log a run", exact: true }).click();
  await expect(page.getByLabel("Run date", { exact: true })).toBeFocused();
  await expect(
    page.getByText(
      "No shoe assigned",
    ),
  ).toBeVisible();
  await expect(page.getByText("Maximum heart rate")).toBeVisible();
  await expect(page.getByText("176 bpm")).toBeVisible();
  const openDetails = page.getByRole("button", {
    name: /Add details to run from/,
  });
  await expectMinimumTouchTarget(openDetails, "open imported-run details");
  await openDetails.click();

  const form = page.getByRole("form", { name: /Add details to run from/ });
  await expect(form).toBeVisible();
  await expect(form.getByText("Date")).toBeVisible();
  await expect(form.getByText("Distance")).toBeVisible();
  await expect(form.getByText("Elapsed time")).toBeVisible();
  await expect(form.getByText(/Correct them there/)).toBeVisible();
  await expect(form.getByLabel("Edit run date")).toHaveCount(0);
  await expect(form.getByRole("spinbutton", { name: /Edit distance/ })).toHaveCount(0);
  await expectMinimumTouchTargets([
    {
      locator: form.getByRole("combobox", { name: "Planned workout" }),
      label: "imported-run planned workout",
    },
    {
      locator: form.getByRole("combobox", { name: "Running shoes (optional)" }),
      label: "imported-run shoes",
    },
    {
      locator: form.getByRole("combobox", {
        name: "Edit perceived effort (optional)",
      }),
      label: "imported-run effort",
    },
    {
      locator: form.getByRole("textbox", { name: "Edit run notes (optional)" }),
      label: "imported-run notes",
    },
    {
      locator: form.getByRole("button", { name: "Save" }),
      label: "save imported-run details",
    },
    {
      locator: form.getByRole("button", { name: "Cancel" }),
      label: "cancel imported-run details",
    },
  ]);
  await expectNoHorizontalOverflow(page, "Track", "while enriching an imported run");
  await expectTrackerCardsToContainControls(page, "imported-run details");
});

test("shows an imported run's planned-workout match without overflow", async ({
  page,
}) => {
  await page.goto("tests/viewport/track.html?imported=1&matched=1");

  await expect(
    page.getByText("Matched to 2026-10-21: Long run"),
  ).toBeVisible();
  await expectNoHorizontalOverflow(
    page,
    "Track",
    "with an imported planned-workout match",
  );
});

test("keeps uncertain run recovery clear and usable at phone width", async ({
  page,
}) => {
  await page.goto("tests/viewport/track.html?pending-run-save=1");

  await expect(
    page.getByRole("heading", { name: "Confirm your last run" }),
  ).toBeVisible();
  await expect(
    page.getByText(/couldn't confirm whether this run finished saving/i),
  ).toBeVisible();
  await expect(page.getByText(/command id/i)).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Log Run" })).toBeDisabled();
  const checkStatus = page.getByRole("button", { name: "Check save status" });
  await expectMinimumTouchTarget(checkStatus, "check uncertain run save");

  await checkStatus.click();

  await expect(
    page.getByText(/original run is protected from duplication/i),
  ).toBeVisible();
  await expectNoHorizontalOverflow(page, "Track", "with run-save recovery open");
  await expectTrackerCardsToContainControls(page, "run-save recovery");
});

test("uses the shared visual hierarchy for Track states", async ({ page }) => {
  await page.goto("tests/viewport/track.html?pending-run-save=1");

  await expect(page.locator(".entry")).toHaveCSS(
    "background-color",
    await tokenColor(page, "--app-surface"),
  );
  await expect(page.locator(".run-save-recovery")).toHaveCSS(
    "background-color",
    await tokenColor(page, "--app-warning-surface"),
  );
  await expect(page.locator(".run-save-recovery")).toHaveCSS(
    "color",
    await tokenColor(page, "--app-warning"),
  );

  await page.goto("tests/viewport/track.html?imported=1");
  await page.getByRole("button", { name: /Add details to run from/ }).click();
  await expect(page.locator(".imported-run-facts")).toHaveCSS(
    "background-color",
    await tokenColor(page, "--app-accent-surface"),
  );
  await expect(page.locator(".imported-run-source")).toHaveCSS(
    "color",
    await tokenColor(page, "--app-accent"),
  );
});

test("keeps both drafts and an open editor across phone views and desktop resizing", async ({ page }) => {
  await page.goto("tests/viewport/track.html?history=1");
  const runs = page.getByRole("button", { name: "Runs", exact: true });
  const shoes = page.getByRole("button", { name: "Shoes", exact: true });
  await page.getByRole("button", { name: "Add details to run from 2026-10-21" }).click();
  const notes = page.getByLabel("Edit run notes (optional)", { exact: true });
  await notes.fill("Easy in the rain");
  await shoes.press("Enter");
  await expect(shoes).toHaveAttribute("aria-pressed", "true");
  await expect(notes).toBeHidden();
  const shoe = page.getByPlaceholder("Shoe Name");
  await shoe.fill("Trail pair");
  await runs.press("Space");
  await expect(notes).toHaveValue("Easy in the rain");
  await expect(shoe).toBeHidden();
  await page.setViewportSize({ width: 1280, height: 900 });
  await expect(page.getByRole("group", { name: "Track view" })).toHaveCount(0);
  await expect(page.getByRole("navigation", { name: "Track sections" })).toBeVisible();
  await expect(shoe).toBeVisible();
  await expect(shoe).toHaveValue("Trail pair");
  await expect(notes).toBeVisible();
});
