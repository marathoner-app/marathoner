import { useState } from "react";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import {
  createCompletedRunId,
  COMPLETED_RUN_NOTES_MAX_LENGTH,
  createDateOnly,
  createDistanceMeters,
  createDurationSeconds,
  createHeartRateBpm,
  createIanaTimeZone,
  createPlannedWorkoutId,
  createShoeId,
  createTrainingPlanId,
  createUserId,
  createUtcDateTime,
  type CompletedRun,
  type DateOnly,
  type DistanceUnit,
  type PlannedWorkout,
  type Shoe,
  type ShoeId,
} from "../domain/training";
import type {
  CreateCompletedRunInput,
  CreateShoeInput,
  UpdateCompletedRunInput,
} from "../persistence/trainingRepositories";
import ShoeTracker, {
  type ShoeTrackerInitialFocusTarget,
} from "./ShoeTracker";
import type { PendingRunSaveCheckResult } from "../training/pendingRunSave";

const userId = createUserId("runner-1");
const timestamp = createUtcDateTime("2026-08-05T14:00:00Z");

function history() {
  return within(screen.getByRole("region", { name: "Logged Runs" }));
}

function deferredRequest() {
  let resolveRequest!: () => void;
  const request = new Promise<void>((resolve) => {
    resolveRequest = resolve;
  });
  return { request, resolve: resolveRequest };
}

function Harness({
  initialShoes = [],
  initialRuns = [],
  initialPlannedWorkouts = [],
  initialDefaultShoeId,
  distanceUnit = "mile",
  onCreateShoeCall = () => undefined,
  onCreateRunCall = () => undefined,
  hasPendingRunSave = false,
  onCheckPendingRunSave = async () => ({ status: "none" }),
  onUpdateRunCall = () => undefined,
  onDeleteRunCall = () => undefined,
  onRetireShoeCall = () => undefined,
  onSetDefaultShoeCall = () => undefined,
  initialFocusTarget = null,
}: {
  initialShoes?: Shoe[];
  initialRuns?: CompletedRun[];
  initialPlannedWorkouts?: PlannedWorkout[];
  initialDefaultShoeId?: ShoeId;
  distanceUnit?: DistanceUnit;
  onCreateShoeCall?: (input: CreateShoeInput) => void | Promise<void>;
  onCreateRunCall?: (input: CreateCompletedRunInput) => void | Promise<void>;
  hasPendingRunSave?: boolean;
  onCheckPendingRunSave?: () => Promise<PendingRunSaveCheckResult>;
  onUpdateRunCall?: (
    id: CompletedRun["id"],
    changes: UpdateCompletedRunInput,
  ) => void | Promise<void>;
  onDeleteRunCall?: (id: CompletedRun["id"]) => void;
  onRetireShoeCall?: (id: ShoeId, retiredOn: DateOnly) => void;
  onSetDefaultShoeCall?: (id: ShoeId) => void | Promise<void>;
  initialFocusTarget?: ShoeTrackerInitialFocusTarget | null;
}) {
  const [shoes, setShoes] = useState(initialShoes);
  const [defaultShoeId, setDefaultShoeId] = useState(initialDefaultShoeId);
  const [runs, setRuns] = useState<CompletedRun[]>(
    initialRuns.map((run) => ({ unusualPain: false, ...run })),
  );
  const [pendingRunSave, setPendingRunSave] = useState(hasPendingRunSave);

  const createShoe = async (input: CreateShoeInput) => {
    await onCreateShoeCall(input);
    const shoe: Shoe = {
      id: createShoeId(`shoe-${shoes.length + 1}`),
      userId,
      name: input.name,
      startingDistance: input.startingDistance ?? createDistanceMeters(0),
      status: "active",
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    setShoes((current) => [...current, shoe]);
    if (
      defaultShoeId === undefined &&
      shoes.every((existing) => existing.status !== "active")
    ) {
      setDefaultShoeId(shoe.id);
    }
    return shoe;
  };

  const createRun = async (input: CreateCompletedRunInput) => {
    await onCreateRunCall(input);
    const run: CompletedRun = {
      ...input,
      id: createCompletedRunId(`run-${runs.length + 1}`),
      userId,
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    setRuns((current) => [run, ...current]);
    return run;
  };

  const updateRun = async (
    id: CompletedRun["id"],
    changes: UpdateCompletedRunInput,
  ) => {
    await onUpdateRunCall(id, changes);
    const existing = runs.find((run) => run.id === id);
    if (existing === undefined) throw new Error("Run not found");
    const updated = {
      ...existing,
      startedAt: changes.startedAt ?? existing.startedAt,
      timeZone: changes.timeZone ?? existing.timeZone,
      distance: changes.distance ?? existing.distance,
      duration: changes.duration ?? existing.duration,
      shoeId:
        changes.shoeId === null ? undefined : changes.shoeId ?? existing.shoeId,
      plannedWorkoutPlanId:
        changes.plannedWorkoutPlanId === null
          ? undefined
          : changes.plannedWorkoutPlanId ?? existing.plannedWorkoutPlanId,
      plannedWorkoutId:
        changes.plannedWorkoutId === null
          ? undefined
          : changes.plannedWorkoutId ?? existing.plannedWorkoutId,
      perceivedEffort:
        changes.perceivedEffort === null
          ? undefined
          : changes.perceivedEffort ?? existing.perceivedEffort,
      unusualPain: changes.unusualPain ?? existing.unusualPain,
      notes:
        changes.notes === null ? undefined : changes.notes ?? existing.notes,
    };
    setRuns((current) =>
      current.map((run) => (run.id === updated.id ? updated : run)),
    );
    return updated;
  };

  const deleteRun = async (id: CompletedRun["id"]) => {
    onDeleteRunCall(id);
    setRuns((current) => current.filter((run) => run.id !== id));
  };

  const checkPendingRunSave = async () => {
    const result = await onCheckPendingRunSave();
    if (result.status === "confirmed" || result.status === "failed") {
      setPendingRunSave(false);
    }
    return result;
  };

  const retireShoe = async (id: ShoeId, retiredOn: DateOnly) => {
    const existing = shoes.find((shoe) => shoe.id === id);
    if (existing === undefined) throw new Error("Shoe not found");
    const retiredShoe: Shoe = {
      ...existing,
      status: "retired",
      retiredOn,
      updatedAt: timestamp,
    };
    onRetireShoeCall(id, retiredOn);
    setShoes((current) =>
      current.map((shoe) => (shoe.id === id ? retiredShoe : shoe)),
    );
    if (defaultShoeId === id) setDefaultShoeId(undefined);
    return retiredShoe;
  };

  const setDefaultShoe = async (id: ShoeId) => {
    await onSetDefaultShoeCall(id);
    setDefaultShoeId(id);
  };

  return (
    <ShoeTracker
      distanceUnit={distanceUnit}
      defaultShoeId={defaultShoeId}
      runs={runs}
      shoes={shoes}
      plannedWorkouts={initialPlannedWorkouts}
      onCreateShoe={createShoe}
      onRetireShoe={retireShoe}
      onSetDefaultShoe={setDefaultShoe}
      onCreateRun={createRun}
      hasPendingRunSave={pendingRunSave}
      onCheckPendingRunSave={checkPendingRunSave}
      onUpdateRun={updateRun}
      onDeleteRun={deleteRun}
      initialFocusTarget={initialFocusTarget}
    />
  );
}

async function addShoe(name: string) {
  const user = userEvent.setup();
  await user.type(screen.getByPlaceholderText("Shoe Name"), name);
  await user.click(screen.getByRole("button", { name: "Add shoe" }));
  return user;
}

async function enterElapsedDuration(
  user: ReturnType<typeof userEvent.setup>,
  {
    hours,
    minutes,
    seconds,
    legend = "Elapsed time",
  }: {
    hours?: number;
    minutes?: number;
    seconds?: number;
    legend?: string;
  },
) {
  const painQuestion = screen.queryByRole("combobox", {
    name: "Did pain or unusual symptoms affect this run?",
  });
  if (painQuestion instanceof HTMLSelectElement && painQuestion.value === "") {
    await user.selectOptions(painQuestion, "no");
  }
  const group = screen.getByRole("group", { name: legend });
  const entries = { hours, minutes, seconds };

  for (const [segment, value] of Object.entries(entries)) {
    if (value === undefined) continue;
    const input = within(group).getByRole("spinbutton", {
      name: `${legend} ${segment}`,
    });
    await user.clear(input);
    await user.type(input, String(value));
  }
}

describe("ShoeTracker", () => {
  it("keeps a run draft while navigating to shoe setup and back", async () => {
    render(<Harness />);
    const user = userEvent.setup();
    const distance = screen.getByRole("spinbutton", { name: "Distance (miles)" });
    await user.type(distance, "6.25");
    await user.click(screen.getByRole("link", { name: "Add shoes" }));
    expect(screen.getByRole("textbox", { name: "Shoe name" })).toHaveFocus();
    await addShoe("Daily Trainer");
    expect(within(screen.getByRole("form", { name: "Add new shoes" })).getByRole("status"))
      .toHaveTextContent("Daily Trainer added.");
    await user.click(screen.getByRole("link", { name: "Return to logging" }));
    expect(screen.getByLabelText("Run date")).toHaveFocus();
    expect(distance).toHaveValue(6.25);
    expect(screen.getByRole("combobox", { name: "Running shoes" })).toHaveValue("shoe-1");
  });

  it("shows validation beside its form and does not mislabel a storage error", async () => {
    const onCreateRunCall = vi.fn().mockRejectedValue(
      new Error("Shoe identifier must be non-empty and cannot contain slashes."),
    );
    render(<Harness onCreateRunCall={onCreateRunCall} />);
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Add shoe" }));
    const shoeForm = screen.getByRole("form", { name: "Add new shoes" });
    expect(within(shoeForm).getByRole("alert")).toHaveTextContent("Enter a name for the shoe.");
    expect(screen.getByRole("textbox", { name: "Shoe name" })).toHaveAccessibleDescription("Enter a name for the shoe.");
    await addShoe("Daily Trainer");
    const runForm = screen.getByRole("form", { name: "Log a completed run" });
    await user.selectOptions(within(runForm).getByLabelText("Running shoes"), "");
    await user.click(within(runForm).getByRole("button", { name: "Log Run" }));
    expect(within(runForm).getByRole("alert")).toHaveTextContent("Choose running shoes for this run.");
    expect(within(runForm).getByRole("combobox", { name: "Running shoes" })).toHaveAccessibleDescription("Choose running shoes for this run.");
    expect(onCreateRunCall).not.toHaveBeenCalled();
    await user.type(within(runForm).getByRole("spinbutton", { name: "Distance (miles)" }), "5");
    await enterElapsedDuration(user, { minutes: 45 });
    await user.selectOptions(within(runForm).getByRole("combobox", { name: "Running shoes" }), "shoe-1");
    await user.click(within(runForm).getByRole("button", { name: "Log Run" }));
    expect(onCreateRunCall).toHaveBeenCalledOnce();
    expect(within(runForm).getByRole("alert")).toHaveTextContent("Shoe identifier must be non-empty and cannot contain slashes.");
    expect(screen.getAllByRole("alert")).toHaveLength(1);
    expect(within(shoeForm).queryByRole("alert")).not.toBeInTheDocument();
    expect(within(runForm).getByRole("spinbutton", { name: "Distance (miles)" })).toHaveValue(5);
  });

  it("focuses the run date for a targeted log-run entry", async () => {
    render(<Harness initialFocusTarget={{ kind: "log-run" }} />);

    await waitFor(() => expect(screen.getByLabelText("Run date")).toHaveFocus());
  });

  it("focuses the matching run action for a targeted review entry", async () => {
    const shoe: Shoe = {
      id: createShoeId("shoe-1"),
      userId,
      name: "Daily Trainer",
      startingDistance: createDistanceMeters(0),
      status: "active",
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    const run: CompletedRun = {
      id: createCompletedRunId("run-1"),
      userId,
      shoeId: shoe.id,
      startedAt: timestamp,
      timeZone: createIanaTimeZone("America/Los_Angeles"),
      distance: createDistanceMeters(5_000),
      duration: createDurationSeconds(1_800),
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    const newerRun: CompletedRun = {
      ...run,
      id: createCompletedRunId("run-2"),
      startedAt: createUtcDateTime("2026-08-06T14:00:00Z"),
    };

    render(
      <Harness
        initialShoes={[shoe]}
        initialRuns={[newerRun, run]}
        initialFocusTarget={{ kind: "review-run", runId: run.id }}
      />,
    );

    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Edit run from 2026-08-05" }),
      ).toHaveFocus(),
    );
  });

  it("gives every run-entry control a persistent visible label", () => {
    render(<Harness />);

    expect(screen.queryByRole("heading", { name: "Run" })).not.toBeInTheDocument();
    expect(screen.getByRole("form", { name: "Log a completed run" })).toBeInTheDocument();
    expect(screen.getByLabelText("Run date")).toBeInTheDocument();
    expect(screen.getByRole("spinbutton", { name: "Distance (miles)" })).toBeInTheDocument();
    const elapsedTime = screen.getByRole("group", { name: "Elapsed time" });
    expect(elapsedTime).toBeInTheDocument();
    expect(
      within(elapsedTime).getByRole("spinbutton", {
        name: "Elapsed time hours",
      }),
    ).toBeInTheDocument();
    expect(
      within(elapsedTime).getByRole("spinbutton", {
        name: "Elapsed time minutes",
      }),
    ).toBeInTheDocument();
    expect(
      within(elapsedTime).getByRole("spinbutton", {
        name: "Elapsed time seconds",
      }),
    ).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Running shoes" })).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Planned workout" })).toBeInTheDocument();
    expect(
      screen.getByRole("combobox", { name: "Perceived effort (optional)" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("combobox", {
        name: "Did pain or unusual symptoms affect this run?",
      }),
    ).toBeRequired();
    expect(
      screen.getByRole("textbox", { name: "Run notes (optional)" }),
    ).toBeInTheDocument();
  });

  it("shows the newest run first and supports expanding or filtering history", async () => {
    const olderRun: CompletedRun = {
      id: createCompletedRunId("older-run"),
      userId,
      startedAt: createUtcDateTime("2026-08-03T14:00:00Z"),
      timeZone: createIanaTimeZone("America/Los_Angeles"),
      distance: createDistanceMeters(10_000),
      duration: createDurationSeconds(3_600),
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    const newestRun: CompletedRun = {
      id: createCompletedRunId("newest-run"),
      userId,
      startedAt: timestamp,
      timeZone: createIanaTimeZone("America/Los_Angeles"),
      distance: createDistanceMeters(5_000),
      duration: createDurationSeconds(1_800),
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    const user = userEvent.setup();

    render(<Harness initialRuns={[olderRun, newestRun]} />);

    expect(history().getByText("2026-08-05")).toBeVisible();
    expect(history().queryByText("2026-08-03")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Show all 2 runs" }));
    expect(history().getByText("2026-08-03")).toBeVisible();

    await user.click(screen.getByRole("button", { name: "Show fewer" }));
    expect(history().queryByText("2026-08-03")).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Find by date"), {
      target: { value: "2026-08-03" },
    });
    expect(history().getByText("2026-08-03")).toBeVisible();
    expect(history().queryByText("2026-08-05")).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Find by date"), {
      target: { value: "2026-08-04" },
    });
    expect(screen.getByText("No runs logged on 2026-08-04.")).toBeVisible();

    await user.click(screen.getByRole("button", { name: "Clear date" }));
    expect(history().getByText("2026-08-05")).toBeVisible();
    expect(history().queryByText("2026-08-03")).not.toBeInTheDocument();
  });

  it("keeps an uncertain run protected behind a plain-language status check", async () => {
    const onCheckPendingRunSave = vi
      .fn<() => Promise<PendingRunSaveCheckResult>>()
      .mockResolvedValue({ status: "still_unconfirmed" });
    const user = userEvent.setup();
    render(
      <Harness
        hasPendingRunSave
        onCheckPendingRunSave={onCheckPendingRunSave}
      />,
    );

    expect(
      screen.getByRole("heading", { name: "Confirm your last run" }),
    ).toBeInTheDocument();
    expect(screen.getByText(/couldn't confirm whether this run finished saving/i))
      .toBeInTheDocument();
    expect(screen.queryByText(/command id/i)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Log Run" })).toBeDisabled();

    await user.click(screen.getByRole("button", { name: "Check save status" }));

    expect(onCheckPendingRunSave).toHaveBeenCalledOnce();
    expect(
      await screen.findByText(/original run is protected from duplication/i),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Log Run" })).toBeDisabled();
  });

  it("clears the recovery state after the original run is confirmed", async () => {
    const onCheckPendingRunSave = vi
      .fn<() => Promise<PendingRunSaveCheckResult>>()
      .mockResolvedValue({ status: "confirmed" });
    const user = userEvent.setup();
    render(
      <Harness
        hasPendingRunSave
        onCheckPendingRunSave={onCheckPendingRunSave}
      />,
    );

    await user.click(screen.getByRole("button", { name: "Check save status" }));

    expect(
      await screen.findByText(/your run was saved/i),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: "Confirm your last run" }),
    ).not.toBeInTheDocument();
    expect(screen.queryByText(/command id/i)).not.toBeInTheDocument();
  });

  it("gives every run-editor control a persistent visible label", async () => {
    const shoe: Shoe = {
      id: createShoeId("shoe-1"),
      userId,
      name: "Daily Trainer",
      startingDistance: createDistanceMeters(0),
      status: "active",
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    const run: CompletedRun = {
      id: createCompletedRunId("run-1"),
      userId,
      shoeId: shoe.id,
      startedAt: timestamp,
      timeZone: createIanaTimeZone("America/Los_Angeles"),
      distance: createDistanceMeters(5_000),
      duration: createDurationSeconds(1_800),
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    const user = userEvent.setup();
    render(<Harness initialShoes={[shoe]} initialRuns={[run]} />);

    await user.click(
      screen.getByRole("button", { name: "Edit run from 2026-08-05" }),
    );

    const editForm = screen.getByRole("form", {
      name: "Edit run from 2026-08-05",
    });
    const editDate = within(editForm).getByLabelText("Edit run date");
    await waitFor(() => expect(editDate).toHaveFocus());
    expect(
      within(editForm).getByRole("spinbutton", {
        name: "Edit distance (miles)",
      }),
    ).toBeInTheDocument();
    const elapsedTime = within(editForm).getByRole("group", {
      name: "Edit elapsed time",
    });
    expect(
      within(elapsedTime).getByRole("spinbutton", {
        name: "Edit elapsed time hours",
      }),
    ).toHaveValue(0);
    expect(
      within(elapsedTime).getByRole("spinbutton", {
        name: "Edit elapsed time minutes",
      }),
    ).toHaveValue(30);
    expect(
      within(elapsedTime).getByRole("spinbutton", {
        name: "Edit elapsed time seconds",
      }),
    ).toHaveValue(0);
    expect(
      within(editForm).getByRole("combobox", { name: "Edit running shoes" }),
    ).toBeInTheDocument();
    expect(
      within(editForm).getByRole("combobox", {
        name: "Edit perceived effort (optional)",
      }),
    ).toBeInTheDocument();
    expect(
      within(editForm).getByRole("textbox", {
        name: "Edit run notes (optional)",
      }),
    ).toBeInTheDocument();
  });

  it("exposes operation-specific pending states while Track forms save", async () => {
    const shoeRequest = deferredRequest();
    const runRequest = deferredRequest();
    const updateRequest = deferredRequest();
    const user = userEvent.setup();
    render(
      <Harness
        onCreateShoeCall={() => shoeRequest.request}
        onCreateRunCall={() => runRequest.request}
        onUpdateRunCall={() => updateRequest.request}
      />,
    );

    await user.type(screen.getByPlaceholderText("Shoe Name"), "Daily Trainer");
    await user.click(screen.getByRole("button", { name: "Add shoe" }));

    const addingShoe = screen.getByRole("button", { name: "Adding shoe…" });
    expect(addingShoe).toBeDisabled();
    expect(addingShoe.closest("form")).toHaveAttribute("aria-busy", "true");

    shoeRequest.resolve();
    expect(await screen.findByRole("button", { name: "Add shoe" })).toBeEnabled();
    expect(screen.getByRole("status")).toHaveTextContent("Daily Trainer added.");

    const runForm = screen.getByRole("form", { name: "Log a completed run" });
    await user.type(
      within(runForm).getByRole("spinbutton", { name: "Distance (miles)" }),
      "5",
    );
    await enterElapsedDuration(user, { minutes: 45, seconds: 30 });
    await user.selectOptions(
      within(runForm).getByRole("combobox", { name: "Running shoes" }),
      "shoe-1",
    );
    await user.click(within(runForm).getByRole("button", { name: "Log Run" }));

    expect(
      within(runForm).getByRole("button", { name: "Logging run…" }),
    ).toBeDisabled();
    expect(runForm).toHaveAttribute("aria-busy", "true");

    runRequest.resolve();
    expect(
      await history().findByText("45:30"),
    ).toBeInTheDocument();
    expect(within(runForm).getByRole("button", { name: "Log Run" })).toBeEnabled();
    expect(runForm).toHaveAttribute("aria-busy", "false");

    await user.click(screen.getByRole("button", { name: /Edit run from/ }));
    const editForm = screen.getByRole("form", { name: /Edit run from/ });
    await user.click(within(editForm).getByRole("button", { name: "Save" }));

    expect(
      within(editForm).getByRole("button", { name: "Saving…" }),
    ).toBeDisabled();
    expect(editForm).toHaveAttribute("aria-busy", "true");

    updateRequest.resolve();
    expect(
      await screen.findByRole("button", { name: /Edit run from/ }),
    ).toHaveFocus();
    expect(screen.getByRole("status")).toHaveTextContent(/updated\.$/);
  });

  it("adds a persisted shoe with zero starting mileage", async () => {
    render(<Harness />);

    await addShoe("Daily Trainer");

    expect(await screen.findByRole("status")).toHaveTextContent(
      "Daily Trainer added.",
    );
    expect(await screen.findByText("Total: 0 mi")).toBeInTheDocument();
    expect(screen.getByText(/Starting: 0 mi/)).toBeInTheDocument();
    expect(screen.getByText(/Recorded by Marathoner: 0 mi/)).toBeInTheDocument();
    expect(screen.getByPlaceholderText("Shoe Name")).toHaveValue("");
    expect(
      screen.getByRole("spinbutton", {
        name: "Distance already on this shoe (miles)",
      }),
    ).toHaveValue(0);
  });

  it("shows and changes the default shoe used for new imported runs", async () => {
    const dailyTrainer: Shoe = {
      id: createShoeId("shoe-1"),
      userId,
      name: "Daily Trainer",
      startingDistance: createDistanceMeters(0),
      status: "active",
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    const tempoShoe: Shoe = {
      ...dailyTrainer,
      id: createShoeId("shoe-2"),
      name: "Tempo Shoe",
    };
    const onSetDefaultShoeCall = vi.fn();
    const user = userEvent.setup();
    render(
      <Harness
        initialShoes={[dailyTrainer, tempoShoe]}
        initialDefaultShoeId={dailyTrainer.id}
        onSetDefaultShoeCall={onSetDefaultShoeCall}
      />,
    );

    const selector = screen.getByRole("combobox", {
      name: "Default shoe for imported runs",
    });
    expect(selector).toHaveValue(dailyTrainer.id);
    expect(
      screen.getByText(/New Apple Health and Garmin runs use this shoe/),
    ).toBeInTheDocument();

    await user.selectOptions(selector, tempoShoe.id);

    expect(onSetDefaultShoeCall).toHaveBeenCalledWith(tempoShoe.id);
    expect(await screen.findByRole("status")).toHaveTextContent(
      "Tempo Shoe is now the default.",
    );
    expect(selector).toHaveValue(tempoShoe.id);
  });

  it("adds nonzero starting distance in the runner's preferred unit", async () => {
    render(<Harness distanceUnit="kilometer" />);
    const user = userEvent.setup();
    const startingDistance = screen.getByRole("spinbutton", {
      name: "Distance already on this shoe (kilometers)",
    });

    await user.type(screen.getByPlaceholderText("Shoe Name"), "Daily Trainer");
    await user.clear(startingDistance);
    await user.type(startingDistance, "12.5");
    await user.click(screen.getByRole("button", { name: "Add shoe" }));

    expect(await screen.findByText("Total: 12.5 km")).toBeInTheDocument();
    expect(screen.getByText(/Starting: 12.5 km/)).toBeInTheDocument();
    expect(screen.getByText(/Recorded by Marathoner: 0 km/)).toBeInTheDocument();
  });

  it("calmly rejects negative starting distance without clearing the form", async () => {
    render(<Harness />);
    const user = userEvent.setup();
    const startingDistance = screen.getByRole("spinbutton", {
      name: "Distance already on this shoe (miles)",
    });

    await user.type(screen.getByPlaceholderText("Shoe Name"), "Daily Trainer");
    await user.clear(startingDistance);
    await user.type(startingDistance, "-1");
    await user.click(screen.getByRole("button", { name: "Add shoe" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Enter a starting distance of zero or greater.",
    );
    expect(screen.getByPlaceholderText("Shoe Name")).toHaveValue("Daily Trainer");
    expect(startingDistance).toHaveValue(-1);
    expect(screen.getByText("No shoes added yet.")).toBeInTheDocument();
  });

  it("logs a run and derives mileage for the selected shoe", async () => {
    render(<Harness />);
    const user = await addShoe("Daily Trainer");

    await user.type(screen.getByRole("spinbutton", { name: "Distance (miles)" }), "5");
    await enterElapsedDuration(user, { minutes: 45, seconds: 30 });
    await user.selectOptions(
      screen.getByRole("combobox", { name: "Running shoes" }),
      "shoe-1",
    );
    await user.click(screen.getByRole("button", { name: "Log Run" }));

    expect(await screen.findByRole("status")).toHaveTextContent(
      /^Run logged for \d{4}-\d{2}-\d{2}\.$/,
    );
    expect(await history().findByText("45:30")).toBeInTheDocument();
    expect(history().getByText("Not recorded")).toBeInTheDocument();
    expect(screen.queryByText(/^Notes:/)).not.toBeInTheDocument();
    expect(screen.getByText("Total: 5 mi")).toBeInTheDocument();
    expect(screen.getByText(/Starting: 0 mi/)).toBeInTheDocument();
    expect(screen.getByText(/Recorded by Marathoner: 5 mi/)).toBeInTheDocument();
  });

  it("never submits today's run with a future timestamp", async () => {
    vi.useFakeTimers();
    const now = new Date("2026-11-07T11:21:00.000Z");
    vi.setSystemTime(now);
    try {
      const shoe: Shoe = {
        id: createShoeId("shoe-1"),
        userId,
        name: "Daily Trainer",
        startingDistance: createDistanceMeters(0),
        status: "active",
        createdAt: timestamp,
        updatedAt: timestamp,
      };
      const onCreateRunCall = vi.fn();
      render(
        <Harness
          initialShoes={[shoe]}
          onCreateRunCall={onCreateRunCall}
        />,
      );
      const form = screen.getByRole("form", { name: "Log a completed run" });

      fireEvent.change(
        within(form).getByRole("spinbutton", { name: "Distance (miles)" }),
        { target: { value: "1" } },
      );
      fireEvent.change(
        within(form).getByRole("spinbutton", { name: "Elapsed time minutes" }),
        { target: { value: "10" } },
      );
      fireEvent.change(
        within(form).getByRole("combobox", { name: "Running shoes" }),
        { target: { value: "shoe-1" } },
      );
      fireEvent.change(
        within(form).getByRole("combobox", {
          name: "Did pain or unusual symptoms affect this run?",
        }),
        { target: { value: "no" } },
      );
      await act(async () => {
        fireEvent.submit(form);
      });

      expect(onCreateRunCall).toHaveBeenCalledOnce();
      const [submittedRun] = onCreateRunCall.mock.calls[0];
      expect(Date.parse(submittedRun.startedAt)).toBeLessThanOrEqual(now.getTime());
    } finally {
      vi.useRealTimers();
    }
  });

  it("rejects an empty elapsed duration before creating a run", async () => {
    const onCreateRunCall = vi.fn();
    render(<Harness onCreateRunCall={onCreateRunCall} />);
    const user = await addShoe("Daily Trainer");

    await user.type(
      screen.getByRole("spinbutton", { name: "Distance (miles)" }),
      "5",
    );
    await user.selectOptions(
      screen.getByRole("combobox", { name: "Running shoes" }),
      "shoe-1",
    );
    await user.click(screen.getByRole("button", { name: "Log Run" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Elapsed time must be greater than zero.",
    );
    expect(onCreateRunCall).not.toHaveBeenCalled();
    expect(screen.getByText("No runs logged yet.")).toBeInTheDocument();
  });

  it("uses kilometers throughout run entry, editing, history, and deletion", async () => {
    const onCreateRunCall = vi.fn();
    const onUpdateRunCall = vi.fn();
    render(
      <Harness
        distanceUnit="kilometer"
        onCreateRunCall={onCreateRunCall}
        onUpdateRunCall={onUpdateRunCall}
      />,
    );
    const user = await addShoe("Daily Trainer");

    await user.type(
      screen.getByRole("spinbutton", { name: "Distance (kilometers)" }),
      "5",
    );
    await enterElapsedDuration(user, { minutes: 30 });
    await user.selectOptions(
      screen.getByRole("combobox", { name: "Running shoes" }),
      "shoe-1",
    );
    await user.click(screen.getByRole("button", { name: "Log Run" }));

    expect(onCreateRunCall).toHaveBeenCalledWith(
      expect.objectContaining({
        distance: createDistanceMeters(5_000),
        duration: createDurationSeconds(1_800),
      }),
    );
    expect(
      await history().findByText("30:00"),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Edit run from/ }));
    const editDistance = screen.getByRole("spinbutton", {
      name: "Edit distance (kilometers)",
    });
    expect(editDistance).toHaveValue(5);
    await user.clear(editDistance);
    await user.type(editDistance, "6.25");
    await user.click(screen.getByRole("button", { name: "Save" }));

    expect(onUpdateRunCall).toHaveBeenCalledWith(
      createCompletedRunId("run-1"),
      expect.objectContaining({ distance: createDistanceMeters(6_250) }),
    );
    expect(await history().findByText("6.25 km")).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: /^Delete run from / }),
    );
    expect(screen.getByText(/· 6.25 km$/)).toBeInTheDocument();
  });

  it("retires a shoe after confirmation while preserving its history and total", async () => {
    const shoe: Shoe = {
      id: createShoeId("shoe-1"),
      userId,
      name: "Daily Trainer",
      startingDistance: createDistanceMeters(0),
      status: "active",
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    const run: CompletedRun = {
      id: createCompletedRunId("run-1"),
      userId,
      shoeId: shoe.id,
      startedAt: timestamp,
      timeZone: createIanaTimeZone("America/Los_Angeles"),
      distance: createDistanceMeters(8_047),
      duration: createDurationSeconds(2_400),
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    const onRetireShoeCall = vi.fn();
    const user = userEvent.setup();
    render(
      <Harness
        initialShoes={[shoe]}
        initialDefaultShoeId={shoe.id}
        initialRuns={[run]}
        onRetireShoeCall={onRetireShoeCall}
      />,
    );

    expect(
      screen.getByRole("option", { name: "Daily Trainer (5 mi)" }),
    ).toBeInTheDocument();
    const retireButton = screen.getByRole("button", {
      name: "Retire Daily Trainer",
    });
    await user.click(retireButton);

    expect(
      screen.getByRole("dialog", { name: "Retire Daily Trainer?" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Existing run history and mileage will stay intact/),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Imported runs will have no shoe until you choose another default/),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Cancel" })).toHaveFocus();
    await user.keyboard("{Escape}");

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(onRetireShoeCall).not.toHaveBeenCalled();
    expect(retireButton).toHaveFocus();

    await user.click(retireButton);
    await user.tab();
    expect(screen.getByRole("button", { name: "Retire shoe" })).toHaveFocus();
    await user.keyboard("{Enter}");

    expect(
      await screen.findByText(/^Retired \d{4}-\d{2}-\d{2}$/),
    ).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent(
      "Daily Trainer retired.",
    );
    expect(onRetireShoeCall).toHaveBeenCalledTimes(1);
    expect(onRetireShoeCall).toHaveBeenCalledWith(
      shoe.id,
      expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
    );
    expect(screen.getByText("Total: 5 mi")).toBeInTheDocument();
    expect(
      history().getByText("40:00"),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("option", { name: "Daily Trainer (5 mi)" }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Shoe Mileage" })).toHaveFocus();

    await user.click(screen.getByRole("button", { name: /Edit run from/ }));
    expect(
      screen.getByRole("option", { name: "Daily Trainer" }),
    ).toBeInTheDocument();
  });

  it("records and displays optional run notes", async () => {
    render(<Harness />);
    const user = await addShoe("Daily Trainer");

    await user.type(screen.getByRole("spinbutton", { name: "Distance (miles)" }), "5");
    await enterElapsedDuration(user, { minutes: 45, seconds: 30 });
    await user.selectOptions(
      screen.getByRole("combobox", { name: "Running shoes" }),
      "shoe-1",
    );
    await user.type(
      screen.getByRole("textbox", { name: "Run notes (optional)" }),
      "  Warm afternoon; carried water.  ",
    );
    await user.click(screen.getByRole("button", { name: "Log Run" }));

    expect(
      await screen.findByText("Warm afternoon; carried water."),
    ).toBeInTheDocument();
  });

  it("shows the planned workout matched to an imported run", () => {
    const workout: PlannedWorkout = {
      id: createPlannedWorkoutId("workout-1"),
      userId,
      planId: createTrainingPlanId("plan-1"),
      scheduledDate: createDateOnly("2026-08-05"),
      phase: "marathon_training",
      status: "completed",
      kind: "run",
      purpose: "long",
      targetDistance: createDistanceMeters(14_484),
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    const run: CompletedRun = {
      id: createCompletedRunId("run-1"),
      userId,
      plannedWorkoutPlanId: workout.planId,
      plannedWorkoutId: workout.id,
      startedAt: timestamp,
      timeZone: createIanaTimeZone("America/Los_Angeles"),
      distance: createDistanceMeters(15_000),
      duration: createDurationSeconds(5_400),
      importProvider: "garmin_connect",
      reportedOrigin: "garmin",
      createdAt: timestamp,
      updatedAt: timestamp,
    };

    render(
      <Harness
        initialRuns={[run]}
        initialPlannedWorkouts={[workout]}
      />,
    );

    expect(
      screen.getByText("Matched to 2026-08-05: Long run"),
    ).toBeVisible();
  });

  it("enriches an imported run without asking the runner to re-enter source facts", async () => {
    const shoe: Shoe = {
      id: createShoeId("shoe-1"),
      userId,
      name: "Daily Trainer",
      startingDistance: createDistanceMeters(0),
      status: "active",
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    const workout: PlannedWorkout = {
      id: createPlannedWorkoutId("workout-1"),
      userId,
      planId: createTrainingPlanId("plan-1"),
      scheduledDate: createDateOnly("2026-08-05"),
      phase: "marathon_training",
      status: "planned",
      kind: "run",
      purpose: "easy",
      targetDistance: createDistanceMeters(5_000),
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    const run: CompletedRun = {
      id: createCompletedRunId("run-1"),
      userId,
      startedAt: timestamp,
      timeZone: createIanaTimeZone("America/Los_Angeles"),
      distance: createDistanceMeters(5_000),
      duration: createDurationSeconds(1_800),
      importProvider: "apple_health",
      reportedOrigin: "garmin",
      averageHeartRateBpm: createHeartRateBpm(151),
      maximumHeartRateBpm: createHeartRateBpm(176),
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    const onUpdateRunCall = vi.fn();
    const user = userEvent.setup();
    render(
      <Harness
        initialShoes={[shoe]}
        initialRuns={[run]}
        initialPlannedWorkouts={[workout]}
        onUpdateRunCall={onUpdateRunCall}
      />,
    );

    expect(screen.getByText("Imported from Garmin via Apple Health")).toBeVisible();
    expect(
      screen.getByText(
        "No shoe assigned",
      ),
    ).toBeVisible();
    expect(
      screen.getByText("176 bpm"),
    ).toBeVisible();
    expect(history().getByText("Maximum heart rate")).toBeVisible();
    for (const value of ["2026-08-05", "3.11 mi", "30:00", "151 bpm", "Not recorded"]) {
      expect(history().getByText(value)).toBeVisible();
    }
    expect(screen.queryByText(/provider/i)).not.toBeInTheDocument();
    await user.click(
      screen.getByRole("button", {
        name: "Add details to run from 2026-08-05",
      }),
    );

    const form = screen.getByRole("form", {
      name: "Add details to run from 2026-08-05",
    });
    expect(within(form).getByText("Date")).toBeVisible();
    expect(within(form).getByText("Distance")).toBeVisible();
    expect(within(form).getByText("Elapsed time")).toBeVisible();
    expect(
      within(form).queryByRole("spinbutton", { name: /Edit distance/ }),
    ).not.toBeInTheDocument();
    expect(within(form).queryByLabelText("Edit run date")).not.toBeInTheDocument();
    expect(within(form).getByText(/Correct them there/)).toBeVisible();

    await user.click(within(form).getByRole("button", { name: "Cancel" }));
    expect(onUpdateRunCall).not.toHaveBeenCalled();
    await user.click(
      screen.getByRole("button", {
        name: "Add details to run from 2026-08-05",
      }),
    );
    const reopenedForm = screen.getByRole("form", {
      name: "Add details to run from 2026-08-05",
    });

    await user.selectOptions(
      within(reopenedForm).getByRole("combobox", { name: "Planned workout" }),
      "plan-1/workout-1",
    );
    await user.selectOptions(
      within(reopenedForm).getByRole("combobox", {
        name: "Running shoes (optional)",
      }),
      "shoe-1",
    );
    await user.selectOptions(
      within(reopenedForm).getByRole("combobox", {
        name: "Edit perceived effort (optional)",
      }),
      "about_right",
    );
    await user.type(
      within(reopenedForm).getByRole("textbox", {
        name: "Edit run notes (optional)",
      }),
      "Felt relaxed after the first mile.",
    );
    await user.click(within(reopenedForm).getByRole("button", { name: "Save" }));

    expect(onUpdateRunCall).toHaveBeenCalledWith(run.id, {
      plannedWorkoutPlanId: workout.planId,
      plannedWorkoutId: workout.id,
      shoeId: shoe.id,
      perceivedEffort: "about_right",
      unusualPain: false,
      notes: "Felt relaxed after the first mile.",
    });
    expect(history().getByText("About as expected")).toBeVisible();
    expect(screen.getByText("Felt relaxed after the first mile.")).toBeVisible();
    expect(history().getByText("Daily Trainer")).toBeVisible();
  });

  it("keeps the run summary coherent when heart rate is unavailable", () => {
    const run: CompletedRun = {
      id: createCompletedRunId("run-1"),
      userId,
      startedAt: timestamp,
      timeZone: createIanaTimeZone("America/Los_Angeles"),
      distance: createDistanceMeters(5_000),
      duration: createDurationSeconds(1_800),
      importProvider: "garmin_connect",
      reportedOrigin: "garmin",
      createdAt: timestamp,
      updatedAt: timestamp,
    };

    render(<Harness initialRuns={[run]} />);

    expect(
      screen.getByText(
        "No shoe assigned",
      ),
    ).toBeVisible();
    expect(screen.queryByText(/bpm/i)).not.toBeInTheDocument();
  });

  it("compares held times with local starts and keeps a draft until a dated action", async () => {
    const run: CompletedRun = {
      id: createCompletedRunId("run-1"),
      userId,
      startedAt: timestamp,
      timeZone: createIanaTimeZone("America/Los_Angeles"),
      distance: createDistanceMeters(5_000),
      duration: createDurationSeconds(1_800),
      importProvider: "garmin_connect",
      reportedOrigin: "garmin",
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    const user = userEvent.setup();
    render(<Harness initialRuns={[run]} initialFocusTarget={{
      kind: "history", date: "2026-08-05", index: 0,
      outings: [{ date: "2026-08-05", time: "7:05 AM" }, { date: "2026-08-04", time: "4:30 PM" }],
    }} />);
    expect(await screen.findByText("7:00 AM")).toBeVisible();
    expect(screen.getByText(/Held at 7:05 AM/)).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Log separately for Aug 5" }));
    const input = screen.getByLabelText("Run date");
    expect(input).toHaveValue("2026-08-05");
    fireEvent.change(input, { target: { value: "2026-08-01" } });
    await user.click(screen.getByRole("button", { name: /Aug 4 · 4:30 PM/ }));
    expect(input).toHaveValue("2026-08-01");
    await user.click(screen.getByRole("button", { name: "Use Aug 4 for this draft" }));
    expect(input).toHaveValue("2026-08-04");
  });

  it("names the exact imported run and explains import suppression before deletion", async () => {
    const run: CompletedRun = {
      id: createCompletedRunId("run-1"),
      userId,
      startedAt: timestamp,
      timeZone: createIanaTimeZone("America/Los_Angeles"),
      distance: createDistanceMeters(5_000),
      duration: createDurationSeconds(1_800),
      importProvider: "garmin_connect",
      reportedOrigin: "garmin",
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    const user = userEvent.setup();
    render(<Harness initialRuns={[run]} />);

    await user.click(
      screen.getByRole("button", { name: "Delete run from 2026-08-05" }),
    );

    expect(
      screen.getByRole("button", { name: "Delete 2026-08-05 run" }),
    ).toBeVisible();
    expect(screen.getByText(/will not automatically import this activity again/)).toBeVisible();
  });

  it("keeps imported-run enrichment open when saving fails", async () => {
    const run: CompletedRun = {
      id: createCompletedRunId("run-1"),
      userId,
      startedAt: timestamp,
      timeZone: createIanaTimeZone("America/Los_Angeles"),
      distance: createDistanceMeters(5_000),
      duration: createDurationSeconds(1_800),
      importProvider: "garmin_connect",
      reportedOrigin: "garmin",
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    const user = userEvent.setup();
    render(
      <Harness
        initialRuns={[run]}
        onUpdateRunCall={() =>
          Promise.reject(new Error("Run details could not be saved. Try again."))
        }
      />,
    );

    await user.click(
      screen.getByRole("button", {
        name: "Add details to run from 2026-08-05",
      }),
    );
    await user.type(
      screen.getByRole("textbox", { name: "Edit run notes (optional)" }),
      "Keep this draft.",
    );
    await user.click(screen.getByRole("button", { name: "Save" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Run details could not be saved. Try again.",
    );
    expect(
      screen.getByRole("textbox", { name: "Edit run notes (optional)" }),
    ).toHaveValue("Keep this draft.");
    expect(screen.getByRole("button", { name: "Save" })).toBeEnabled();
  });

  it("accepts notes at the maximum length", async () => {
    render(<Harness />);
    const user = await addShoe("Daily Trainer");
    const maximumNotes = "n".repeat(COMPLETED_RUN_NOTES_MAX_LENGTH);
    const notes = screen.getByRole("textbox", { name: "Run notes (optional)" });

    expect(notes).toHaveAttribute(
      "maxlength",
      String(COMPLETED_RUN_NOTES_MAX_LENGTH),
    );
    await user.type(screen.getByRole("spinbutton", { name: "Distance (miles)" }), "5");
    await enterElapsedDuration(user, { minutes: 45, seconds: 30 });
    await user.selectOptions(
      screen.getByRole("combobox", { name: "Running shoes" }),
      "shoe-1",
    );
    await user.type(notes, maximumNotes);
    await user.click(screen.getByRole("button", { name: "Log Run" }));

    expect(
      await screen.findByText(maximumNotes),
    ).toBeInTheDocument();
  });

  it("adds, changes, and clears run notes while editing", async () => {
    const shoe: Shoe = {
      id: createShoeId("shoe-1"),
      userId,
      name: "Daily Trainer",
      startingDistance: createDistanceMeters(0),
      status: "active",
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    const run: CompletedRun = {
      id: createCompletedRunId("run-1"),
      userId,
      shoeId: shoe.id,
      startedAt: timestamp,
      timeZone: createIanaTimeZone("America/Los_Angeles"),
      distance: createDistanceMeters(5_000),
      duration: createDurationSeconds(1_800),
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    const user = userEvent.setup();
    render(<Harness initialShoes={[shoe]} initialRuns={[run]} />);

    await user.click(screen.getByRole("button", { name: /Edit run from/ }));
    await user.type(
      screen.getByRole("textbox", { name: "Edit run notes (optional)" }),
      "Light rain.",
    );
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText("Light rain.")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Edit run from/ }));
    const editNotes = screen.getByRole("textbox", {
      name: "Edit run notes (optional)",
    });
    await user.clear(editNotes);
    await user.type(editNotes, "Tried a new route.");
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText("Tried a new route.")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Edit run from/ }));
    await user.clear(
      screen.getByRole("textbox", { name: "Edit run notes (optional)" }),
    );
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(screen.queryByText(/^Notes:/)).not.toBeInTheDocument();
  });

  it("moves a run across a week boundary and cancel leaves the date unchanged", async () => {
    const shoe: Shoe = {
      id: createShoeId("shoe-1"),
      userId,
      name: "Daily Trainer",
      startingDistance: createDistanceMeters(0),
      status: "active",
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    const run: CompletedRun = {
      id: createCompletedRunId("run-1"),
      userId,
      shoeId: shoe.id,
      startedAt: createUtcDateTime("2026-08-09T14:00:00Z"),
      timeZone: createIanaTimeZone("America/Los_Angeles"),
      distance: createDistanceMeters(5_000),
      duration: createDurationSeconds(1_800),
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    const user = userEvent.setup();
    render(<Harness initialShoes={[shoe]} initialRuns={[run]} />);

    await user.click(screen.getByRole("button", { name: /Edit run from/ }));
    const editDate = screen.getByLabelText("Edit run date");
    expect(editDate).toHaveValue("2026-08-09");
    await user.clear(editDate);
    await user.type(editDate, "2026-08-10");
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(await history().findByText("2026-08-10")).toBeInTheDocument();
    const restoredEditButton = screen.getByRole("button", {
      name: /Edit run from/,
    });
    expect(restoredEditButton).toHaveFocus();
    expect(screen.getByRole("status")).toHaveTextContent(
      "Run from 2026-08-10 updated.",
    );

    await user.click(restoredEditButton);
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    const changedDate = screen.getByLabelText("Edit run date");
    await user.clear(changedDate);
    await user.type(changedDate, "2026-08-11");
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(history().getByText("2026-08-10")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Edit run from/ }),
    ).toHaveFocus();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Find by date"), { target: { value: "2026-08-10" } });
    await user.click(screen.getByRole("button", { name: /Edit run from/ }));
    fireEvent.change(screen.getByLabelText("Edit run date"), { target: { value: "2026-08-11" } });
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(screen.getByText("No runs logged on 2026-08-10.")).toBeVisible();
    expect(screen.getByRole("heading", { name: "Logged Runs" })).toHaveFocus();
    expect(history().getByRole("status")).toHaveTextContent("Run from 2026-08-11 updated.");

  });

  it("rejects a future completed-run date", async () => {
    const shoe: Shoe = {
      id: createShoeId("shoe-1"),
      userId,
      name: "Daily Trainer",
      startingDistance: createDistanceMeters(0),
      status: "active",
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    const run: CompletedRun = {
      id: createCompletedRunId("run-1"),
      userId,
      shoeId: shoe.id,
      startedAt: timestamp,
      timeZone: createIanaTimeZone("America/Los_Angeles"),
      distance: createDistanceMeters(5_000),
      duration: createDurationSeconds(1_800),
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    const user = userEvent.setup();
    render(<Harness initialShoes={[shoe]} initialRuns={[run]} />);

    await user.click(screen.getByRole("button", { name: /Edit run from/ }));
    const editDate = screen.getByLabelText("Edit run date");
    await user.clear(editDate);
    await user.type(editDate, "2999-01-01");
    await user.click(screen.getByRole("button", { name: "Save" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "A completed run date cannot be in the future.",
    );
    expect(editDate).toHaveValue("2999-01-01");
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(history().getByText("2026-08-05")).toBeInTheDocument();
  });

  it("records and displays optional perceived effort", async () => {
    render(<Harness />);
    const user = await addShoe("Daily Trainer");

    await user.type(screen.getByRole("spinbutton", { name: "Distance (miles)" }), "5");
    await enterElapsedDuration(user, { minutes: 45, seconds: 30 });
    await user.selectOptions(
      screen.getByRole("combobox", { name: "Running shoes" }),
      "shoe-1",
    );
    await user.selectOptions(
      screen.getByRole("combobox", { name: "Perceived effort (optional)" }),
      "harder_than_expected",
    );
    await user.click(screen.getByRole("button", { name: "Log Run" }));

    expect(await history().findByText("Harder than expected")).toBeInTheDocument();
  });

  it("adds, changes, and clears perceived effort while editing a run", async () => {
    const shoe: Shoe = {
      id: createShoeId("shoe-1"),
      userId,
      name: "Daily Trainer",
      startingDistance: createDistanceMeters(0),
      status: "active",
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    const run: CompletedRun = {
      id: createCompletedRunId("run-1"),
      userId,
      shoeId: shoe.id,
      startedAt: timestamp,
      timeZone: createIanaTimeZone("America/Los_Angeles"),
      distance: createDistanceMeters(5_000),
      duration: createDurationSeconds(1_800),
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    const user = userEvent.setup();
    render(<Harness initialShoes={[shoe]} initialRuns={[run]} />);

    await user.click(screen.getByRole("button", { name: /Edit run from/ }));
    await user.selectOptions(
      screen.getByRole("combobox", {
        name: "Edit perceived effort (optional)",
      }),
      "about_right",
    );
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(await history().findByText("About as expected")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Edit run from/ }));
    await user.selectOptions(
      screen.getByRole("combobox", {
        name: "Edit perceived effort (optional)",
      }),
      "much_easier_than_expected",
    );
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(await history().findByText("Much easier than expected")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Edit run from/ }));
    await user.selectOptions(
      screen.getByRole("combobox", {
        name: "Edit perceived effort (optional)",
      }),
      "",
    );
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(await history().findByText("Not recorded")).toBeInTheDocument();
  });

  it("rejects an unsupported perceived-effort value", async () => {
    render(<Harness />);
    const user = await addShoe("Daily Trainer");
    const effort = screen.getByRole("combobox", {
      name: "Perceived effort (optional)",
    });
    const invalidOption = document.createElement("option");
    invalidOption.value = "impossibly_easy";
    invalidOption.text = "Invalid effort";
    effort.append(invalidOption);

    await user.type(screen.getByRole("spinbutton", { name: "Distance (miles)" }), "5");
    await enterElapsedDuration(user, { minutes: 45, seconds: 30 });
    await user.selectOptions(
      screen.getByRole("combobox", { name: "Running shoes" }),
      "shoe-1",
    );
    await user.selectOptions(effort, "impossibly_easy");
    await user.click(screen.getByRole("button", { name: "Log Run" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Choose a valid perceived effort, or leave it blank.",
    );
    expect(screen.getByText("No runs logged yet.")).toBeInTheDocument();
  });

  it("cancels deletion without changing the run and restores trigger focus", async () => {
    const shoe: Shoe = {
      id: createShoeId("shoe-1"),
      userId,
      name: "Daily Trainer",
      startingDistance: createDistanceMeters(0),
      status: "active",
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    const run: CompletedRun = {
      id: createCompletedRunId("run-1"),
      userId,
      shoeId: shoe.id,
      startedAt: timestamp,
      timeZone: createIanaTimeZone("America/Los_Angeles"),
      distance: createDistanceMeters(8_047),
      duration: createDurationSeconds(2_400),
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    const onDeleteRunCall = vi.fn();
    const user = userEvent.setup();
    render(
      <Harness
        initialShoes={[shoe]}
        initialRuns={[run]}
        onDeleteRunCall={onDeleteRunCall}
      />,
    );

    const deleteButton = screen.getByRole("button", {
      name: "Delete run from 2026-08-05",
    });
    deleteButton.focus();
    await user.keyboard("{Enter}");

    expect(
      screen.getByRole("dialog", { name: "Delete this completed run?" }),
    ).toBeInTheDocument();
    expect(screen.getByText("2026-08-05 · 5 mi")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Cancel" })).toHaveFocus();
    expect(screen.getByText("Total: 5 mi")).toBeInTheDocument();

    await user.keyboard("{Escape}");

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(onDeleteRunCall).not.toHaveBeenCalled();
    expect(screen.getByText("Total: 5 mi")).toBeInTheDocument();
    expect(deleteButton).toHaveFocus();
  });

  it("edits and confirms deletion once without allowing shoe mileage to drift", async () => {
    const shoe: Shoe = {
      id: createShoeId("shoe-1"),
      userId,
      name: "Daily Trainer",
      startingDistance: createDistanceMeters(0),
      status: "active",
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    const run: CompletedRun = {
      id: createCompletedRunId("run-1"),
      userId,
      shoeId: shoe.id,
      startedAt: timestamp,
      timeZone: createIanaTimeZone("America/Los_Angeles"),
      distance: createDistanceMeters(8_047),
      duration: createDurationSeconds(2_400),
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    const onDeleteRunCall = vi.fn();
    const user = userEvent.setup();
    render(
      <Harness
        initialShoes={[shoe]}
        initialRuns={[run]}
        onDeleteRunCall={onDeleteRunCall}
      />,
    );

    await user.click(screen.getByRole("button", { name: /Edit run from/ }));
    await user.clear(
      screen.getByRole("spinbutton", { name: "Edit distance (miles)" }),
    );
    await user.type(
      screen.getByRole("spinbutton", { name: "Edit distance (miles)" }),
      "3",
    );
    await user.click(screen.getByRole("button", { name: "Save" }));

    expect(await screen.findByText("Total: 3 mi")).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: "Delete run from 2026-08-05" }),
    );
    expect(screen.getByText("Total: 3 mi")).toBeInTheDocument();

    await user.tab();
    expect(
      screen.getByRole("button", { name: "Delete 2026-08-05 run" }),
    ).toHaveFocus();
    await user.keyboard("{Enter}");

    expect(await screen.findByText("No runs logged yet.")).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent(
      "Run from 2026-08-05 deleted.",
    );
    expect(onDeleteRunCall).toHaveBeenCalledTimes(1);
    expect(onDeleteRunCall).toHaveBeenCalledWith(run.id);
    expect(screen.getByText("Total: 0 mi")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Logged Runs" })).toHaveFocus();
  });
});
