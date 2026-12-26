import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import {
  createDateOnly,
  createDistanceMeters,
  createDurationSeconds,
  createPlannedWorkoutId,
  createTrainingPlanId,
  createUserId,
  createUtcDateTime,
  type PlannedWorkout,
  type TrainingPlan,
} from "../domain/training";
import { workoutPurpose } from "../domain/guidance/workoutPurpose";
import Calendar from "./Calendar";
import NextWorkoutSummary from "./NextWorkoutSummary";

const userId = createUserId("runner-1");
const planId = createTrainingPlanId("plan-1");
const timestamp = createUtcDateTime("2030-01-01T12:00:00Z");
const plan: TrainingPlan = {
  id: planId,
  userId,
  name: "First Marathon Journey",
  startDate: createDateOnly("2030-01-01"),
  targetRaceDate: createDateOnly("2030-05-05"),
  status: "active",
  createdAt: timestamp,
  updatedAt: timestamp,
};
const run: PlannedWorkout = {
  id: createPlannedWorkoutId("workout-1"),
  userId,
  planId,
  scheduledDate: createDateOnly("2030-01-02"),
  phase: "base_building",
  status: "planned",
  kind: "run",
  purpose: "easy",
  targetDistance: createDistanceMeters(5_000),
  targetDuration: createDurationSeconds(1_800),
  createdAt: timestamp,
  updatedAt: timestamp,
};
const rest: PlannedWorkout = {
  id: createPlannedWorkoutId("workout-2"),
  userId,
  planId,
  scheduledDate: createDateOnly("2030-01-03"),
  phase: "base_building",
  status: "planned",
  kind: "rest",
  createdAt: timestamp,
  updatedAt: timestamp,
};

describe("NextWorkoutSummary", () => {
  it("shows the next workout date and preferred-unit targets", () => {
    render(
      <NextWorkoutSummary
        plan={plan}
        workout={run}
        distanceUnit="kilometer"
        onOpenPlan={() => undefined}
      />,
    );

    expect(screen.getByRole("heading", { name: "Easy run" })).toBeInTheDocument();
    expect(screen.getByText("Wednesday, January 2, 2030")).toBeInTheDocument();
    expect(screen.getByText("Target distance").nextElementSibling).toHaveTextContent("5 km");
    expect(screen.getByText("Target duration").nextElementSibling).toHaveTextContent("30 min");
  });

  it("labels the complete compound duration when it is the only target", () => {
    render(
      <NextWorkoutSummary
        plan={plan}
        workout={{ ...run, targetDistance: undefined, targetDuration: createDurationSeconds(5_430) }}
        distanceUnit="mile"
        onOpenPlan={() => undefined}
      />,
    );

    expect(screen.getByText("Target duration").nextElementSibling).toHaveTextContent("1 hr 30 min 30 sec");
    expect(screen.queryByText("Target distance")).not.toBeInTheDocument();
  });

  it("labels a distance-only target in the preferred unit without an empty duration", () => {
    render(
      <NextWorkoutSummary
        plan={plan}
        workout={{ ...run, targetDuration: undefined }}
        distanceUnit="mile"
        onOpenPlan={() => undefined}
      />,
    );

    expect(screen.getByText("Target distance").nextElementSibling).toHaveTextContent("3.1 mi");
    expect(screen.queryByText("Target duration")).not.toBeInTheDocument();
  });

  it("opens the Plan surface only through the supplied action", async () => {
    const user = userEvent.setup();
    const onOpenPlan = vi.fn();
    render(
      <NextWorkoutSummary
        plan={plan}
        workout={rest}
        distanceUnit="mile"
        onOpenPlan={onOpenPlan}
      />,
    );

    expect(screen.getByRole("heading", { name: "Rest day" })).toBeInTheDocument();
    expect(screen.queryByText(/mi|km|min/)).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "View workout" }));
    expect(onOpenPlan).toHaveBeenCalledOnce();
  });

  it("offers a calendar refresh only after a confirmed save and a delay", async () => {
    const user = userEvent.setup();
    const onOpenPlan = vi.fn();
    const refresh = vi.fn();
    const props = { plan: null, workout: null, distanceUnit: "mile", onOpenPlan } as const;
    const { rerender } = render(
      <NextWorkoutSummary {...props} weekUpdate="saving" onRefreshCalendar={refresh} />,
    );
    expect(screen.getByRole("status")).toHaveTextContent("Saving your week");
    expect(screen.queryByRole("button")).toBeNull();
    rerender(<NextWorkoutSummary {...props} weekUpdate="saved" />);
    expect(screen.getByRole("status")).toHaveTextContent("Week saved");
    expect(screen.queryByRole("button")).toBeNull();
    rerender(<NextWorkoutSummary {...props} weekUpdate="saved" onRefreshCalendar={refresh} />);
    await user.click(screen.getByRole("button", { name: "Refresh calendar" }));
    expect(refresh).toHaveBeenCalledOnce();
    expect(onOpenPlan).not.toHaveBeenCalled();
    rerender(<NextWorkoutSummary {...props} plan={plan} workout={run} />);
    expect(screen.queryByRole("status")).toBeNull();
    expect(screen.queryByRole("button", { name: "Refresh calendar" })).toBeNull();
    expect(screen.getByRole("heading", { name: "Easy run" })).toBeVisible();
  });

  it("distinguishes no active plan from no upcoming workout", () => {
    const { rerender } = render(
      <NextWorkoutSummary
        plan={null}
        workout={null}
        distanceUnit="mile"
        onOpenPlan={() => undefined}
      />,
    );

    expect(
      screen.getByRole("heading", { name: "No active plan yet" }),
    ).toBeInTheDocument();

    rerender(
      <NextWorkoutSummary
        plan={plan}
        workout={null}
        distanceUnit="mile"
        onOpenPlan={() => undefined}
      />,
    );

    expect(
      screen.getByRole("heading", { name: "No upcoming planned workouts" }),
    ).toBeInTheDocument();
    expect(screen.getByText(/First Marathon Journey/)).toBeInTheDocument();
  });
});

it("keeps the open Plan detail and Home in sync as the accepted workout changes", async () => {
  const user = userEvent.setup();
  const view = (workout: PlannedWorkout) => {
    const explain = (item: PlannedWorkout) => workoutPurpose(plan, [workout], item);
    return <>
      <NextWorkoutSummary plan={plan} workout={workout} distanceUnit="kilometer"
        explainWorkout={explain} onOpenPlan={() => undefined} />
      <Calendar plan={plan} workouts={[workout]} distanceUnit="kilometer" explainWorkout={explain} />
    </>;
  };
  const { rerender } = render(view(run));
  const trigger = screen.getByRole("button", { name: /Easy run/ });
  trigger.focus();
  await user.keyboard("{Enter}");
  const dialog = screen.getByRole("dialog");
  const easy = "This easy run builds a routine you can repeat from week to week.";
  expect(dialog).toHaveAccessibleDescription(easy);
  expect(screen.getAllByText(easy)).toHaveLength(2);

  rerender(view({ ...run, purpose: "long", targetDistance: createDistanceMeters(8_000) }));
  expect(screen.queryByText(easy)).not.toBeInTheDocument();
  expect(dialog).toHaveAccessibleDescription(/endurance run/);
  expect(screen.getAllByText(/endurance run/)).toHaveLength(2);
  expect(within(dialog).getByText("8 km")).toBeVisible();
  expect(within(screen.getByRole("region", { name: "Long run" })).getByText("Target distance").nextElementSibling).toHaveTextContent("8 km");
  await user.keyboard("{Escape}");
  expect(trigger).toHaveFocus();
  expect(screen.getByText(/endurance run/)).toBeVisible();
});
