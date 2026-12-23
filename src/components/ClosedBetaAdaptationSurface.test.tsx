import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  createCompletedRunId,
  createPlannedWorkoutId,
  createTrainingPlanId,
  createUserId,
} from "../domain/training/identifiers";
import {
  createRecommendationId,
  type RecommendationEvidenceV2,
} from "../domain/recommendations";
import type {
  ActivePlanState,
  CompletedRun,
  PlannedWorkout,
} from "../domain/training/types";
import { RecommendationEvidenceContext } from "../recommendations/RecommendationEvidenceContext";
import type { ClosedBetaAdaptationRecommendationClient } from "../services/closedBetaAdaptationRecommendationClient";
import { closedBetaMethodologyManifestFixture } from "../test/closedBetaMethodologyManifest";
import * as registry from "../domain/methodology/closedBetaProvisionalMethodologyRegistry";
import { TrainingDataContext, type TrainingDataContextValue } from "../training/TrainingDataContext";
import ClosedBetaAdaptationSurface from "./ClosedBetaAdaptationSurface";

const submit = vi.hoisted(() => vi.fn());
vi.mock("../services/firebaseRecommendationDecisionClient", () => ({
  firebaseRecommendationDecisionClient: { submit, resolve: vi.fn() },
}));
afterEach(() => vi.restoreAllMocks());

const ownerId = createUserId("closed-beta-runner");
const planId = createTrainingPlanId("closed-beta-plan");
const workoutId = createPlannedWorkoutId("closed-beta-workout");
const activePlanState = {
  userId: ownerId,
  activePlanId: planId,
  activePlanRevision: 3,
} as ActivePlanState;
const workout = {
  id: workoutId,
  userId: ownerId,
  planId,
  scheduledDate: "2026-11-09",
  status: "completed",
  kind: "run",
} as PlannedWorkout;
const run = {
  id: createCompletedRunId("closed-beta-run"),
  userId: ownerId,
  plannedWorkoutPlanId: planId,
  plannedWorkoutId: workoutId,
  startedAt: "2026-11-09T18:00:00.000Z",
} as CompletedRun;

function renderSurface(
  client: ClosedBetaAdaptationRecommendationClient,
  evidence: readonly RecommendationEvidenceV2[] = [],
  pathway?: React.ReactNode,
) {
  return render(
    <RecommendationEvidenceContext.Provider
      value={{
        status: "ready",
        evidence,
        origin: "server",
        hasPendingWrites: false,
        error: null,
        retry: vi.fn(),
      }}
    >
      <ClosedBetaAdaptationSurface
        pathway={pathway}
        manifest={closedBetaMethodologyManifestFixture}
        activePlanState={activePlanState}
        workouts={[workout]}
        runs={[run]}
        client={client}
        createCommandId={() => "closed-beta-adaptation-command-0001"}
      />
    </RecommendationEvidenceContext.Provider>,
  );
}

describe("ClosedBetaAdaptationSurface", () => {
  it("shows the real inputs and an active status while the check is pending", async () => {
    const user = userEvent.setup();
    const client: ClosedBetaAdaptationRecommendationClient = {
      generate: vi.fn(() => new Promise<never>(() => undefined)),
    };
    renderSurface(client);

    expect(
      screen.getByRole("list", { name: "This check considers" }),
    ).toHaveTextContent("Recent runsTraining patternCurrent plan");

    await user.click(
      screen.getByRole("button", { name: "Check recent training" }),
    );

    expect(
      screen.getByRole("dialog", { name: "Checking recent training" }),
    ).toBeInTheDocument();
    const status = screen.getByRole("status");
    expect(status).toHaveTextContent("Checking recent training");
    expect(status).toHaveTextContent(
      "Your plan stays unchanged while this check finishes.",
    );
    expect(
      screen.getByRole("list", { name: "This check considers" }),
    ).toHaveTextContent("Recent runsTraining patternCurrent plan");
  });

  it("sends the exact client manifest and artifact versions before showing no change", async () => {
    const user = userEvent.setup();
    const client: ClosedBetaAdaptationRecommendationClient = {
      generate: vi.fn(async (command) => ({
        status: "no_change" as const,
        commandId: command.commandId,
        reasonCode: "ADAPT-NO-CHANGE",
        explanationKey: "adaptation.no_change",
      })),
    };
    renderSurface(client);

    await user.click(
      screen.getByRole("button", { name: "Check recent training" }),
    );

    expect(client.generate).toHaveBeenCalledWith(
      expect.objectContaining({
        commandId: "closed-beta-adaptation-command-0001",
        manifestVersion: "closed-beta-provisional-methodology@0.2.0",
        adaptationArtifactVersion: "beta-adaptation@0.3.0-draft",
        triggerWorkoutId: workoutId,
        evaluationDate: "2026-11-09",
      }),
    );
    expect(await screen.findByRole("status")).toHaveTextContent(
      "Your schedule hasn’t changed",
    );
    expect(
      screen.getByRole("dialog", { name: "Your schedule hasn’t changed" }),
    ).toBeInTheDocument();
    expect(
      document.querySelector(
        ".closed-beta-adaptation-experience .closed-beta-adaptation-graphic",
      ),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Back to Home" }));

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "View training check" }),
    ).toHaveFocus();
  });

  it.each([
    ["recovery_already_scheduled", "RECOVERY-ALREADY-SCHEDULED", "already makes room for recovery", "no extra run to make up"],
    ["insufficient_pattern", "INSUFFICIENT-PATTERN", "More effort ratings would help", "how each run felt in Track"],
    ["single_hard_effort", "SINGLE-HARD-EFFORT", "One run felt harder", "Only one of your last four"],
    ["wait_for_week_completion", "WAIT-FOR-WEEK-COMPLETION", "week is still in progress", "no make-up runs added"],
    ["do_not_stack", "DO-NOT-STACK", "No make-up run needed", "instead of doubling up"],
    ["on_track", "ON-TRACK", "Your training is on track", "nothing else to do"],
  ])("announces the pinned %s reason and next step without a decision", async (reason, code, title, detail) => {
    const user = userEvent.setup();
    const generate = vi.fn<ClosedBetaAdaptationRecommendationClient["generate"]>(async command => ({
      status: "no_change", commandId: command.commandId,
      reasonCode: "ADAPT-NO-CHANGE-" + code, explanationKey: "adaptation.no_change." + reason,
    }));
    renderSurface({ generate });
    await user.click(screen.getByRole("button", { name: "Check recent training" }));
    const status = screen.getByRole("status");
    expect(status).toHaveAttribute("aria-atomic", "true");
    expect(status).toHaveTextContent(title);
    expect(status).toHaveTextContent(detail);
    expect(status).not.toHaveTextContent(/ADAPT-|adaptation\./);
    expect(screen.getAllByRole("button")).toHaveLength(1);
    await user.click(screen.getByRole("button", { name: "Back to Home" }));
    await user.click(screen.getByRole("button", { name: "View training check" }));
    expect(screen.getByRole("status")).toHaveTextContent(detail);
    expect(generate).toHaveBeenCalledOnce();
  });

  it.each([
    ["refused", "status", "No plan change is recommended"],
    ["stale_version", "alert", "Plan recommendations are unavailable"],
    ["disabled", "alert", "Plan recommendations are unavailable"],
    ["retryable_error", "alert", "temporarily unavailable"],
  ] as const)("keeps %s separate from a completed check", async (status, role, title) => {
    renderSurface({ generate: async command => ({
      status, commandId: command.commandId, code: "unavailable", message: "Check paused.",
    }) });
    await userEvent.click(screen.getByRole("button", { name: "Check recent training" }));
    expect(screen.getByRole(role)).toHaveTextContent(title);
    expect(screen.getByRole(role)).not.toHaveTextContent(/on track|no make-up|reason is unavailable/i);
  });

  it("keeps an ambiguous request idempotent when the user checks again", async () => {
    const user = userEvent.setup();
    const client: ClosedBetaAdaptationRecommendationClient = {
      generate: vi
        .fn()
        .mockRejectedValueOnce(new Error("response lost"))
        .mockResolvedValueOnce({
          status: "no_change",
          commandId: "closed-beta-adaptation-command-0001",
          reasonCode: "ADAPT-NO-CHANGE",
          explanationKey: "adaptation.no_change",
        }),
    };
    renderSurface(client);

    await user.click(
      screen.getByRole("button", { name: "Check recent training" }),
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "The training check needs confirmation",
    );
    await user.click(
      await screen.findByRole("button", {
        name: "Check the same request again",
      }),
    );

    expect(client.generate).toHaveBeenCalledTimes(2);
    expect(vi.mocked(client.generate).mock.calls[0]?.[0]).toEqual(
      vi.mocked(client.generate).mock.calls[1]?.[0],
    );
  });

  it("keeps a server-confirmed recommendation review in the branded full-screen shell", async () => {
    const user = userEvent.setup();
    const client: ClosedBetaAdaptationRecommendationClient = {
      generate: vi.fn(),
    };
    const pendingEvidence = {
      recommendationId: createRecommendationId(
        "closed-beta-recommendation-0001",
      ),
      decision: "pending",
      evaluationInput: { evaluatedPlanRevision: 3 },
    } as unknown as RecommendationEvidenceV2;
    renderSurface(client, [pendingEvidence], <button>Review my week</button>);
    expect(screen.queryByRole("button", { name: "Review my week" })).toBeNull();

    await user.click(
      screen.getByRole("button", { name: "Review recommendation" }),
    );

    expect(
      screen.getByRole("dialog", { name: "Review your plan recommendation" }),
    ).toBeInTheDocument();
    expect(
      document.querySelector(
        ".closed-beta-adaptation-experience .closed-beta-adaptation-graphic",
      ),
    ).toBeInTheDocument();
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Recommendation explanation is not ready",
    );
    expect(client.generate).not.toHaveBeenCalled();
  });
});

describe("confirmed change preview", () => {
  const versions = {
    adaptationArtifactVersion: "beta-adaptation@0.3.0-draft",
    basePlanArtifactVersion: "beta-rules@0.3.0-draft",
  };
  const evidence = {
    recommendationId: createRecommendationId("training-review-0001"),
    decision: "pending",
    evaluatedPlanId: planId,
    evaluationInput: { ...versions, activePlanRevision: 3, evaluatedPlanRevision: 3 },
    evaluationResult: {
      action: "hold_progression",
      reasonCode: "ADAPT-HOLD-REPEATED-HARD-EFFORT",
      explanationKey: "adaptation.hold.repeated_hard_effort",
      provenance: versions,
    },
    planAdjustment: { action: "hold_progression", sourceWeekNumber: 1, targetWeekNumber: 2 },
  } as unknown as RecommendationEvidenceV2;
  const workouts = [9, 11, 13, 15, 16, 18, 20, 22].map((day, i) => ({
    ...workout, id: createPlannedWorkoutId("workout-" + day),
    scheduledDate: "2026-11-" + String(day).padStart(2, "0"),
    status: i < 4 ? "completed" : "planned", phase: "marathon_training", purpose: "easy",
    ...(i % 4 === 1 ? { targetDuration: i === 1 ? 1800 : 2100 } : { targetDistance: i === 4 ? 6000 : 5000 }),
  }));
  function openReview(revision: number, pending = evidence, schedule = workouts) {
    vi.spyOn(registry, "getClosedBetaProvisionalMethodologyManifest")
      .mockReturnValue(closedBetaMethodologyManifestFixture);
    const calendar = {
      status: "current", activePlanState: { ...activePlanState, activePlanRevision: revision },
      plans: [{ id: planId, userId: ownerId, startDate: "2026-11-09", targetRaceDate: "2027-02-14", status: "active" }],
      profile: { preferredDistanceUnit: "kilometer" }, workouts: schedule,
    } as unknown as TrainingDataContextValue;
    render(
      <TrainingDataContext.Provider value={calendar}>
        <RecommendationEvidenceContext.Provider value={{
          status: "ready", origin: "server", hasPendingWrites: false, evidence: [pending], retry: vi.fn(), error: null,
        }}>
          <ClosedBetaAdaptationSurface manifest={closedBetaMethodologyManifestFixture}
            activePlanState={calendar.activePlanState} workouts={calendar.workouts} runs={[]} />
        </RecommendationEvidenceContext.Provider>
      </TrainingDataContext.Provider>,
    );
    return userEvent.click(screen.getByRole("button", { name: "Review recommendation" }));
  }

  it("shows the actual changes before a decision and safely dismisses the preview", async () => {
    const before = JSON.stringify(workouts);
    await openReview(3);
    expect(await screen.findByText(/At least two of the four/)).toBeVisible();
    expect(screen.getByText("Mon, Nov 16 · 6 km to 5 km")).toBeVisible();
    expect(screen.getByText("Wed, Nov 18 · 35 min to 30 min")).toBeVisible();
    expect(screen.queryByText(/Fri, Nov 20/)).toBeNull();
    expect(screen.getByText(/Later weeks and the race date would stay unchanged/)).toBeVisible();
    expect(screen.getByRole("button", { name: "Apply this change" })).toBeEnabled();
    await userEvent.click(screen.getByRole("button", { name: "Back to Home" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(submit).not.toHaveBeenCalled();
    expect(JSON.stringify(workouts)).toEqual(before);
  });

  it("shows both dates and the preserved target for a skipped run", async () => {
    const skipped = workouts.map((item, index) => index === 0 ? { ...item, status: "skipped" } : item);
    await openReview(3, {
      ...evidence,
      evaluationResult: {
        ...evidence.evaluationResult, action: "reschedule",
        reasonCode: "ADAPT-RESCHEDULE-SINGLE-MISS",
        explanationKey: "adaptation.reschedule.single_miss",
      },
      planAdjustment: {
        action: "reschedule", workoutId: skipped[0].id, weekNumber: 1,
        weekStartDate: "2026-11-09", weekEndDate: "2026-11-15", targetDate: "2026-11-10",
      },
    } as unknown as RecommendationEvidenceV2, skipped);
    expect(await screen.findByText("Mon, Nov 9 to Tue, Nov 10 · 5 km unchanged")).toBeVisible();
    expect(screen.getByText(/Every other workout and the race date/)).toBeVisible();
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(submit).not.toHaveBeenCalled();
  });

  it("withholds choices if the active plan revision has moved on", async () => {
    await openReview(4);
    expect(await screen.findByRole("alert")).toHaveTextContent("Recommendation explanation is not ready");
    expect(screen.queryByRole("button", { name: "Apply this change" })).toBeNull();
  });
});
