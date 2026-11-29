import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import {
  planGenerationContractFixtures,
  type GeneratedPlanResultV1,
} from "../domain/training";
import ProposedPlanSummary from "./ProposedPlanSummary";
import { findBetaBlockingAccessibilityViolations } from "../test/accessibility";

function generatedResult(fixtureId: string): GeneratedPlanResultV1 {
  const fixture = planGenerationContractFixtures.find(
    (candidate) => candidate.id === fixtureId,
  );

  if (fixture?.result.kind !== "generated") {
    throw new Error(`Expected generated fixture ${fixtureId}.`);
  }

  return fixture.result;
}

describe("ProposedPlanSummary", () => {
  it("presents the synthetic proposal as inactive with its dates and provenance", () => {
    render(
      <ProposedPlanSummary
        result={generatedResult("generated-exact-date-distance-target")}
        onReviewInputs={() => undefined}
        onContinueReview={() => undefined}
        showProvenance
      />,
    );

    expect(screen.getByRole("status")).toHaveTextContent(
      "Proposed plan, not active",
    );
    expect(
      screen.getByRole("heading", { name: "Synthetic contract plan" }),
    ).toBeInTheDocument();
    expect(
      within(screen.getByLabelText("Proposed plan dates")).getByText(
        "Jan 7, 2030",
      ),
    ).toBeInTheDocument();
    expect(screen.getByText("fixture-rules@1.0.0")).toBeInTheDocument();
    expect(screen.getByText("fixture-generator@1.0.0")).toBeInTheDocument();
    expect(screen.queryByText(/FIXTURE-/)).not.toBeInTheDocument();
  });

  it("lists phases, weekly distance, and weekday-labeled workouts", () => {
    render(
      <ProposedPlanSummary
        result={generatedResult("generated-exact-date-distance-target")}
        onReviewInputs={() => undefined}
        onContinueReview={() => undefined}
      />,
    );

    expect(
      screen.getByRole("heading", { name: "Week 1: Base building" }),
    ).toBeInTheDocument();
    const week = screen.getByRole("region", {
      name: "Week 1: Base building",
    });
    expect(within(week).getByText("Easy run")).toBeInTheDocument();
    expect(
      within(week).getByText("Scheduled distance:").parentElement,
    ).toHaveTextContent("Scheduled distance: 3.1 mi");
    expect(within(week).getAllByText("3.1 mi")).toHaveLength(2);
    expect(screen.getByText("Tuesday, Jan 8")).toBeInTheDocument();
    expect(screen.getByText("Wednesday, Jan 9")).toBeInTheDocument();
    expect(screen.getByText("Rest")).toBeInTheDocument();
  });

  it("formats duration targets and calls only the supplied review actions", async () => {
    const user = userEvent.setup();
    const onReviewInputs = vi.fn();
    const onContinueReview = vi.fn();

    render(
      <ProposedPlanSummary
        result={generatedResult("generated-target-window-duration-target")}
        onReviewInputs={onReviewInputs}
        onContinueReview={onContinueReview}
      />,
    );

    expect(screen.getByText("30 min")).toBeInTheDocument();
    expect(screen.getByText("35 min")).toBeInTheDocument();
    expect(screen.getAllByText("Timed workouts only")).toHaveLength(2);
    expect(screen.getByText("Walk/run")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Review inputs" }));
    await user.click(screen.getByRole("button", { name: "Continue review" }));

    expect(onReviewInputs).toHaveBeenCalledOnce();
    expect(onContinueReview).toHaveBeenCalledOnce();
  });

  it("omits every review action when rendered read-only", () => {
    render(
      <ProposedPlanSummary
        result={generatedResult("generated-exact-date-distance-target")}
      />,
    );

    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(screen.queryByText("fixture-rules@1.0.0")).not.toBeInTheDocument();
  });

  it("links phases and any named week to the complete schedule without continuing review", async () => {
    const user = userEvent.setup();
    const result = generatedResult("generated-target-window-duration-target");
    const onContinueReview = vi.fn();
    render(<ProposedPlanSummary result={result} onContinueReview={onContinueReview} />);

    const index = screen.getByRole("navigation", { name: "Plan index" });
    const indexHeading = within(index).getByRole("heading", { name: "Plan index" });
    const weekHeadings = screen.getAllByRole("heading", { level: 4 });
    expect(weekHeadings).toHaveLength(result.plan.weeks.length);
    expect(within(index).getAllByRole("option")).toHaveLength(result.plan.weeks.length);
    expect(within(index).getByRole("link", { name: /Base building/ }))
      .toHaveAttribute("href", `#${weekHeadings[0].id}`);

    const lastWeek = result.plan.weeks.at(-1)!;
    const lastHeading = weekHeadings.at(-1)!;
    await user.selectOptions(within(index).getByLabelText("Jump to week"), String(lastWeek.weekNumber));
    expect(within(index).getByRole("link", { name: "Go to week" }))
      .toHaveAttribute("href", `#${lastHeading.id}`);
    expect(lastHeading).toHaveAttribute("tabindex", "-1");
    const lastWeekSection = screen.getByRole("region", { name: lastHeading.textContent! });
    expect(within(lastWeekSection).getAllByRole("listitem")).toHaveLength(lastWeek.workouts.length);
    expect(within(lastWeekSection).getByRole("link", { name: "Back to plan index" }))
      .toHaveAttribute("href", `#${indexHeading.id}`);
    expect(onContinueReview).not.toHaveBeenCalled();

    const continueReview = screen.getByRole("button", { name: "Continue review" });
    expect(lastWeekSection.compareDocumentPosition(continueReview) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(await findBetaBlockingAccessibilityViolations()).toEqual([]);
  });
});
