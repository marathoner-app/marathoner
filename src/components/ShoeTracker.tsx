import { WorkoutReview } from "./WorkoutReview";
import { isOptionalFiveDayRun } from "../domain/training/developmentWeekIds";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import { flushSync } from "react-dom";
import {
  calculateShoeDistance,
  COMPLETED_RUN_NOTES_MAX_LENGTH,
  createDateOnly,
  createDistanceMeters,
  createPlannedWorkoutId,
  createShoeId,
  createTrainingPlanId,
  createIanaTimeZone,
  createUtcDateTimeForCompletedDate,
  getRunLocalDate,
  kilometersToMeters,
  metersToKilometers,
  metersToMiles,
  milesToMeters,
  type CompletedRun,
  type CompletedRunId,
  type DateOnly,
  type DistanceMeters,
  type DistanceUnit,
  type IanaTimeZone,
  type PlannedWorkout,
  type Shoe,
  type ShoeId,
} from "../domain/training";
import type {
  CreateCompletedRunInput,
  CreateShoeInput,
  UpdateCompletedRunInput,
} from "../persistence/trainingRepositories";
import {
  PendingRunSaveError,
  pendingRunSaveMessage,
  type PendingRunSaveCheckResult,
} from "../training/pendingRunSave";
import ElapsedDurationInput from "./ElapsedDurationInput";
import { readElapsedDuration } from "./elapsedDuration";
import {
  formatPerceivedEffort,
  perceivedEffortOptions,
} from "./perceivedEffort";

type ShoeTrackerProps = {
  readonly distanceUnit: DistanceUnit;
  readonly defaultShoeId?: ShoeId;
  readonly runs: readonly CompletedRun[];
  readonly shoes: readonly Shoe[];
  readonly plannedWorkouts: readonly PlannedWorkout[];
  readonly onCreateShoe: (input: CreateShoeInput) => Promise<Shoe>;
  readonly onSetDefaultShoe: (id: ShoeId) => Promise<unknown>;
  readonly onRetireShoe: (id: ShoeId, retiredOn: DateOnly) => Promise<Shoe>;
  readonly onCreateRun: (input: CreateCompletedRunInput) => Promise<CompletedRun>;
  readonly hasPendingRunSave: boolean;
  readonly onCheckPendingRunSave: () => Promise<PendingRunSaveCheckResult>;
  readonly onUpdateRun: (
    id: CompletedRunId,
    changes: UpdateCompletedRunInput,
  ) => Promise<CompletedRun>;
  readonly onDeleteRun: (id: CompletedRunId) => Promise<void>;
  readonly initialFocusTarget?: ShoeTrackerInitialFocusTarget | null;
};

export type ShoeTrackerInitialFocusTarget =
  | { readonly kind: "history"; readonly date: string;
      readonly outings: readonly { date: string; time: string }[]; readonly index: number }
  | { readonly kind: "log-run" }
  | { readonly kind: "review-run"; readonly runId: CompletedRunId };

type PendingAction =
  | "add-shoe"
  | "check-run-save"
  | "create-run"
  | "update-run"
  | "delete-run"
  | "retire-shoe"
  | "set-default-shoe";

type FeedbackLocation =
  | { readonly kind: "log" | "add-shoe" | "default-shoe" | "shoe-list" | "history" }
  | { readonly kind: "run"; readonly id: CompletedRunId }
  | { readonly kind: "shoe"; readonly id: ShoeId };

type ConfirmationDialogProps = {
  readonly headingId: string;
  readonly descriptionId: string;
  readonly eyebrow: string;
  readonly title: string;
  readonly children: ReactNode;
  readonly pending: boolean;
  readonly confirmLabel: string;
  readonly pendingLabel: string;
  readonly tone: "caution" | "danger";
  readonly fallbackFocusRef: RefObject<HTMLElement>;
  readonly onCancel: () => void;
  readonly onConfirm: () => void;
};

function ConfirmationDialog({
  headingId,
  descriptionId,
  eyebrow,
  title,
  children,
  pending,
  confirmLabel,
  pendingLabel,
  tone,
  fallbackFocusRef,
  onCancel,
  onConfirm,
}: ConfirmationDialogProps) {
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const cancelButtonRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    const trigger =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    const fallbackFocus = fallbackFocusRef.current;
    cancelButtonRef.current?.focus();

    return () => {
      if (trigger?.isConnected) {
        trigger.focus();
      } else {
        fallbackFocus?.focus();
      }
    };
  }, [fallbackFocusRef]);

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape" && !pending) {
      event.preventDefault();
      onCancel();
      return;
    }

    if (event.key !== "Tab") return;

    const buttons = Array.from(
      dialogRef.current?.querySelectorAll<HTMLButtonElement>(
        "button:not([disabled])",
      ) ?? [],
    );
    const firstButton = buttons[0];
    const lastButton = buttons.at(-1);

    if (event.shiftKey && document.activeElement === firstButton) {
      event.preventDefault();
      lastButton?.focus();
    } else if (!event.shiftKey && document.activeElement === lastButton) {
      event.preventDefault();
      firstButton?.focus();
    }
  };

  return (
    <div className="confirmation-backdrop" role="presentation">
      <div
        ref={dialogRef}
        className="confirmation-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={headingId}
        aria-describedby={descriptionId}
        onKeyDown={handleKeyDown}
      >
        <p className="confirmation-eyebrow">{eyebrow}</p>
        <h2 id={headingId}>{title}</h2>
        {children}
        <div className="confirmation-actions">
          <button
            ref={cancelButtonRef}
            type="button"
            className="confirmation-cancel"
            disabled={pending}
            onClick={onCancel}
          >
            Cancel
          </button>
          <button
            type="button"
            className={`confirmation-confirm confirmation-confirm--${tone}`}
            disabled={pending}
            onClick={onConfirm}
          >
            {pending ? pendingLabel : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

function parsePerceivedEffort(value: FormDataEntryValue | null) {
  if (value === null || value === "") return undefined;

  const option = perceivedEffortOptions.find(
    (candidate) => candidate.value === value,
  );
  if (option === undefined) {
    throw new Error("Choose a valid perceived effort, or leave it blank.");
  }

  return option.value;
}

function parseRunNotes(value: FormDataEntryValue | null) {
  const notes = typeof value === "string" ? value.trim() : "";
  if (notes.length === 0) return undefined;
  if (notes.length > COMPLETED_RUN_NOTES_MAX_LENGTH) {
    throw new Error(
      `Keep run notes to ${COMPLETED_RUN_NOTES_MAX_LENGTH} characters or fewer.`,
    );
  }
  return notes;
}

function parseUnusualPain(value: FormDataEntryValue | null): boolean {
  if (value === "yes") return true;
  if (value === "no") return false;
  throw new Error("Record whether pain or unusual symptoms affected this run.");
}

function currentTimeZone() {
  const value = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  return createIanaTimeZone(value);
}

function today(timeZone: IanaTimeZone = currentTimeZone()) {
  const values = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    })
      .formatToParts(new Date())
      .map((part) => [part.type, part.value]),
  );
  return createDateOnly(`${values.year}-${values.month}-${values.day}`);
}

function parseCompletedRunDate(date: string, timeZone: IanaTimeZone) {
  let localDate;
  try {
    localDate = createDateOnly(date);
  } catch {
    throw new Error("Choose a valid run date.");
  }

  if (localDate > today(timeZone)) {
    throw new Error("A completed run date cannot be in the future.");
  }

  return createUtcDateTimeForCompletedDate(localDate, timeZone);
}

function formatDuration(totalSeconds: number): string {
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = String(totalSeconds % 60).padStart(2, "0");
  return hours > 0
    ? `${hours}:${String(minutes).padStart(2, "0")}:${seconds}`
    : `${minutes}:${seconds}`;
}

function distanceUnitName(unit: DistanceUnit) {
  return unit === "mile" ? "miles" : "kilometers";
}

function distanceUnitAbbreviation(unit: DistanceUnit) {
  return unit === "mile" ? "mi" : "km";
}

function distanceValue(meters: DistanceMeters, unit: DistanceUnit): number {
  return unit === "mile" ? metersToMiles(meters) : metersToKilometers(meters);
}

function formatDistanceValue(meters: DistanceMeters, unit: DistanceUnit): string {
  return Number(distanceValue(meters, unit).toFixed(2)).toString();
}

function formatDistance(meters: DistanceMeters, unit: DistanceUnit): string {
  return `${formatDistanceValue(meters, unit)} ${distanceUnitAbbreviation(unit)}`;
}

function parseDistance(value: string, unit: DistanceUnit): DistanceMeters {
  const distance = Number(value);
  return unit === "mile" ? milesToMeters(distance) : kilometersToMeters(distance);
}

function parseStartingDistance(value: string, unit: DistanceUnit) {
  const distance = Number(value);
  if (value.trim() === "" || !Number.isFinite(distance) || distance < 0) {
    throw new Error("Enter a starting distance of zero or greater.");
  }

  return parseDistance(value, unit);
}

function workoutName(workout: PlannedWorkout): string {
  if (isOptionalFiveDayRun(workout)) return "Optional easy run";
  if (workout.kind === "walk_run") return "Walk/run";
  if (workout.kind === "rest") return "Rest";
  return `${workout.purpose[0].toUpperCase()}${workout.purpose.slice(1)} run`;
}

function importedRunSource(run: CompletedRun): string | null {
  if (run.importProvider === undefined) return null;
  if (run.importProvider === "garmin_connect") return "Garmin Connect";
  if (run.reportedOrigin === "garmin") return "Garmin via Apple Health";
  return "Apple Health";
}

function workoutAssociationFrom(value: FormDataEntryValue | null) {
  const association = String(value ?? "");
  const [planId, workoutId] = association ? association.split("/") : [];
  return {
    planId: planId ? createTrainingPlanId(planId) : null,
    workoutId: workoutId ? createPlannedWorkoutId(workoutId) : null,
  };
}

export default function ShoeTracker({
  distanceUnit,
  defaultShoeId,
  runs,
  shoes,
  plannedWorkouts,
  onCreateShoe,
  onSetDefaultShoe,
  onRetireShoe,
  onCreateRun,
  hasPendingRunSave,
  onCheckPendingRunSave,
  onUpdateRun,
  onDeleteRun,
  initialFocusTarget = null,
}: ShoeTrackerProps) {
  const [view, setView] = useState<"runs" | "shoes">("runs");
  const handledTarget = useRef<ShoeTrackerInitialFocusTarget | null>(null);
  const [newShoe, setNewShoe] = useState("");
  const [startingDistance, setStartingDistance] = useState("0");
  const [runDate, setRunDate] = useState<string>(today);
  const [error, setError] = useState<string | null>(null);
  const [actionStatus, setActionStatus] = useState<string | null>(null);
  const [feedbackLocation, setFeedbackLocation] = useState<FeedbackLocation>({
    kind: "log",
  });
  const [runSaveRecoveryMessage, setRunSaveRecoveryMessage] = useState<
    string | null
  >(null);
  const [runSaveConfirmation, setRunSaveConfirmation] = useState<string | null>(
    null,
  );
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(null);
  const pending = pendingAction !== null;
  const [editingRunId, setEditingRunId] = useState<CompletedRunId | null>(null);
  const [chosenShoe, setChosenShoe] = useState<string | null>(null);
  const [heldReview, setHeldReview] = useState<Extract<ShoeTrackerInitialFocusTarget, { kind: "history" }> | null>(null);
  const [hasRunDraft, setHasRunDraft] = useState(false);
  const [runHistoryDate, setRunHistoryDate] = useState("");
  const [showAllRuns, setShowAllRuns] = useState(false);
  const [runToDelete, setRunToDelete] = useState<CompletedRun | null>(null);
  const [shoeToRetire, setShoeToRetire] = useState<Shoe | null>(null);
  const runDateInputRef = useRef<HTMLInputElement | null>(null);
  const shoeNameInputRef = useRef<HTMLInputElement | null>(null);
  const runEntryFormRef = useRef<HTMLFormElement | null>(null);
  const loggedRunsHeadingRef = useRef<HTMLHeadingElement | null>(null);
  const shoeMileageHeadingRef = useRef<HTMLHeadingElement | null>(null);
  const editRunButtonRefs = useRef(
    new Map<CompletedRunId, HTMLButtonElement>(),
  );
  const editRunDateInputRefs = useRef(
    new Map<CompletedRunId, HTMLElement>(),
  );
  const editButtonToRestoreRef = useRef<CompletedRunId | null>(null);
  const activeShoes = shoes.filter((shoe) => shoe.status === "active");
  const shoeChoice = chosenShoe === null
    ? activeShoes.length === 1 ? activeShoes[0].id : ""
    : activeShoes.some(shoe => shoe.id === chosenShoe) ? chosenShoe : "";
  const availableWorkouts = plannedWorkouts.filter(
    (workout) => workout.kind !== "rest" && workout.status === "planned",
  );
  const shoeMileage = useMemo(
    () =>
      new Map(
        shoes.map((shoe) => [shoe.id, calculateShoeDistance(shoe, runs)]),
      ),
    [runs, shoes],
  );
  const sortedRuns = useMemo(
    () => [...runs].sort((left, right) => right.startedAt.localeCompare(left.startedAt)),
    [runs],
  );
  const matchingRuns = useMemo(
    () =>
      runHistoryDate
        ? sortedRuns.filter((run) => getRunLocalDate(run) === runHistoryDate)
        : sortedRuns,
    [runHistoryDate, sortedRuns],
  );
  const visibleRuns = runHistoryDate
    ? matchingRuns
    : showAllRuns
      ? sortedRuns
      : sortedRuns.slice(0, 1);

  useEffect(() => {
    if (feedbackLocation.kind === "log" && (actionStatus || error)) {
      runEntryFormRef.current?.querySelector(".tracker-feedback")?.scrollIntoView?.({ block: "center" });
    }
  }, [feedbackLocation, actionStatus, error]);

  useEffect(() => {
    if (editingRunId !== null) {
      editRunDateInputRefs.current.get(editingRunId)?.focus();
      return;
    }

    const runId = editButtonToRestoreRef.current;
    if (runId === null) return;

    (editRunButtonRefs.current.get(runId) ?? loggedRunsHeadingRef.current)?.focus();
    editButtonToRestoreRef.current = null;
  }, [editingRunId]);

  useEffect(() => {
    if (!initialFocusTarget) {
      handledTarget.current = null;
      return;
    }
    if (handledTarget.current === initialFocusTarget) return;
    // A missing or no-longer-available run must not keep pulling the runner out of Shoes.
    if (initialFocusTarget.kind === "review-run" && !runs.some(run => run.id === initialFocusTarget.runId)) return;
    if (view !== "runs") {
      setView("runs");
      return;
    }
    if (initialFocusTarget.kind === "history") {
      handledTarget.current = initialFocusTarget;
      setHeldReview(initialFocusTarget);
      setRunHistoryDate(initialFocusTarget.date);
      loggedRunsHeadingRef.current?.focus();
      return;
    }
    if (initialFocusTarget.kind === "log-run") {
      handledTarget.current = initialFocusTarget;
      runDateInputRef.current?.focus();
      return;
    }

    if (initialFocusTarget.kind === "review-run") {
      const reviewButton = editRunButtonRefs.current.get(initialFocusTarget.runId);
      if (reviewButton) {
        handledTarget.current = initialFocusTarget;
        reviewButton.focus();
        return;
      }

      const targetRun = runs.find((run) => run.id === initialFocusTarget.runId);
      if (targetRun) setRunHistoryDate(getRunLocalDate(targetRun));
    }
  }, [initialFocusTarget, runHistoryDate, runs, view]);

  const feedbackView = ["log", "history", "run"].includes(feedbackLocation.kind) ? "runs" : "shoes";

  const renderFeedback = (location: FeedbackLocation) => {
    // A date edit can move the result outside the current history filter.
    const visibleLocation = feedbackLocation.kind === "run" &&
      !visibleRuns.some((run) => run.id === feedbackLocation.id)
      ? { kind: "history" as const }
      : feedbackLocation;
    if (location.kind !== visibleLocation.kind) return null;
    if ("id" in location &&
      (!("id" in visibleLocation) || location.id !== visibleLocation.id)) return null;
    if (error) {
      return <p id="track-action-feedback" role="alert" className="training-error tracker-feedback">{error}</p>;
    }
    if (actionStatus) {
      return <p id="track-action-feedback" role="status" className="tracker-feedback tracker-feedback--success">{actionStatus}</p>;
    }
    return null;
  };

  const closeRunEditor = (runId: CompletedRunId) => {
    editButtonToRestoreRef.current = runId;
    setEditingRunId(null);
  };

  const checkRunSaveStatus = async () => {
    setFeedbackLocation({ kind: "log" });
    setError(null);
    setActionStatus(null);
    setRunSaveConfirmation(null);
    setPendingAction("check-run-save");
    try {
      const result = await onCheckPendingRunSave();
      if (result.status === "confirmed") {
        runEntryFormRef.current?.reset();
        setHasRunDraft(false);
        setChosenShoe(null);
        setRunDate(today());
        setRunSaveRecoveryMessage(null);
        setRunSaveConfirmation(
          "Your run was saved. It will appear in Logged Runs when synchronization finishes.",
        );
        return;
      }
      if (result.status === "still_unconfirmed") {
        setRunSaveRecoveryMessage(
          "Marathoner still can't confirm the save. Your original run is protected from duplication; wait a moment and check again.",
        );
        return;
      }
      if (result.status === "failed") {
        setRunSaveRecoveryMessage(null);
        setError(result.message);
        return;
      }
      setRunSaveRecoveryMessage(null);
    } catch (caught) {
      setRunSaveRecoveryMessage(
        caught instanceof Error
          ? `${caught.message} Your original run is still protected.`
          : "Marathoner couldn't check the save yet. Your original run is still protected.",
      );
    } finally {
      setPendingAction(null);
    }
  };

  const closeDeleteConfirmation = () => {
    if (!pending) setRunToDelete(null);
  };

  const confirmRunDeletion = async () => {
    if (runToDelete === null) return;

    const deletedRunDate = getRunLocalDate(runToDelete);
    setFeedbackLocation({ kind: "history" });
    setError(null);
    setActionStatus(null);
    setPendingAction("delete-run");
    try {
      await onDeleteRun(runToDelete.id);
      setRunToDelete(null);
      setActionStatus(`Run from ${deletedRunDate} deleted.`);
    } catch (caught) {
      setFeedbackLocation({ kind: "run", id: runToDelete.id });
      setError(
        caught instanceof Error
          ? caught.message
          : "The run could not be deleted.",
      );
      setRunToDelete(null);
    } finally {
      setPendingAction(null);
    }
  };

  const closeRetirementConfirmation = () => {
    if (!pending) setShoeToRetire(null);
  };

  const confirmShoeRetirement = async () => {
    if (shoeToRetire === null) return;

    const retiredShoeName = shoeToRetire.name;
    setFeedbackLocation({ kind: "shoe", id: shoeToRetire.id });
    setError(null);
    setActionStatus(null);
    setPendingAction("retire-shoe");
    try {
      await onRetireShoe(shoeToRetire.id, today());
      setShoeToRetire(null);
      setFeedbackLocation({ kind: "shoe-list" });
      setActionStatus(`${retiredShoeName} retired.`);
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "The shoe could not be retired.",
      );
      setShoeToRetire(null);
    } finally {
      setPendingAction(null);
    }
  };

  const handleDefaultShoeChange = async (
    event: React.ChangeEvent<HTMLSelectElement>,
  ) => {
    if (event.target.value === "") return;
    setFeedbackLocation({ kind: "default-shoe" });
    const shoeId = createShoeId(event.target.value);
    const shoe = activeShoes.find((candidate) => candidate.id === shoeId);
    setError(null);
    setActionStatus(null);
    setPendingAction("set-default-shoe");
    try {
      await onSetDefaultShoe(shoeId);
      setActionStatus(`${shoe?.name ?? "Running shoe"} is now the default.`);
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "The default shoe could not be changed.",
      );
    } finally {
      setPendingAction(null);
    }
  };

  const handleAddShoe = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFeedbackLocation({ kind: "add-shoe" });
    const name = newShoe.trim();
    setActionStatus(null);
    if (name.length === 0) {
      setError("Enter a name for the shoe.");
      return;
    }

    setError(null);
    setPendingAction("add-shoe");
    try {
      await onCreateShoe({
        name,
        startingDistance: parseStartingDistance(startingDistance, distanceUnit),
      });
      setNewShoe("");
      setStartingDistance("0");
      setActionStatus(`${name} added.`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "The shoe could not be saved.");
    } finally {
      setPendingAction(null);
    }
  };

  const handleRunSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);
    setFeedbackLocation({ kind: "log" });

    setError(null);
    setActionStatus(null);
    setRunSaveConfirmation(null);
    setPendingAction("create-run");
    try {
      const timeZone = currentTimeZone();
      const association = String(formData.get("workout") ?? "");
      const [plannedWorkoutPlanId, plannedWorkoutId] = association
        ? association.split("/")
        : [];
      if (!formData.get("shoe")) {
        setError("Choose running shoes for this run.");
        return;
      }
      await onCreateRun({
        plannedWorkoutPlanId: plannedWorkoutPlanId
          ? createTrainingPlanId(plannedWorkoutPlanId)
          : undefined,
        plannedWorkoutId: plannedWorkoutId
          ? createPlannedWorkoutId(plannedWorkoutId)
          : undefined,
        shoeId: createShoeId(String(formData.get("shoe"))),
        startedAt: parseCompletedRunDate(runDate, timeZone),
        timeZone,
        distance: parseDistance(String(formData.get("distance")), distanceUnit),
        duration: readElapsedDuration(formData, "duration"),
        perceivedEffort: parsePerceivedEffort(formData.get("perceivedEffort")),
        unusualPain: parseUnusualPain(formData.get("unusualPain")),
        notes: parseRunNotes(formData.get("notes")),
      });
      form.reset();
      setHasRunDraft(false);
      setChosenShoe(null);
      setRunDate(today());
      setActionStatus(`Run logged for ${runDate}.`);
    } catch (caught) {
      if (caught instanceof PendingRunSaveError) {
        setRunSaveRecoveryMessage(null);
      } else {
        setError(caught instanceof Error ? caught.message : "The run could not be saved.");
      }
    } finally {
      setPendingAction(null);
    }
  };

  const dateLabel = (date: string) => new Date(date + "T12:00:00").toLocaleDateString("en-US", {
    month: "short", day: "numeric",
  });
  const selectedOuting = heldReview?.date === runHistoryDate ? heldReview.outings[heldReview.index] : null;
  const history = (
      <section
        className="run-history"
        aria-labelledby="logged-runs-heading"
      >
        <div className="run-history-heading">
            <h3
              id="logged-runs-heading"
              ref={loggedRunsHeadingRef}
              className="text-lg font-medium training-card-heading"
              tabIndex={-1}
            >
              Logged Runs
            </h3>
            {runs.length > 0 && <a className="history-log-link" href="#track-log" onClick={event => {
              event.preventDefault();
              runDateInputRef.current?.focus();
              runDateInputRef.current?.scrollIntoView?.({ block: "center" });
            }}>Log a run</a>}
            {runs.length > 0 && (
              <label className="run-history-date-filter">
                Find by date
                <input
                  aria-describedby="run-history-date-help"
                  type="date"
                  value={runHistoryDate}
                  onChange={(event) => {
                    setEditingRunId(null);
                    setShowAllRuns(false);
                    setRunHistoryDate(event.target.value);
                  }}
                />
              </label>
            )}
          </div>
          {heldReview && (
            <div className="held-import-review">
              <strong>Compare Apple Health runs</strong>
              <div role="group" aria-label="Runs held for review">
                {heldReview.outings.map(({ date, time }, index) => (
                  <button key={index} type="button"
                    aria-pressed={Boolean(selectedOuting && heldReview.index === index)}
                    onClick={() => {
                      setHeldReview({ ...heldReview, date, index });
                      setEditingRunId(null);
                      setRunHistoryDate(date);
                    }}>{dateLabel(date)} · {time}</button>
                ))}
              </div>
              {selectedOuting && <p role="status">Held at {selectedOuting.time}. Only log it if it’s a different run.</p>}
            </div>
          )}
          {runHistoryDate && (
            <button type="button" className="log-filtered-run" disabled={hasPendingRunSave || pendingAction === "create-run"}
              onClick={() => {
                setRunDate(runHistoryDate);
                runDateInputRef.current?.focus();
                runDateInputRef.current?.scrollIntoView?.({ block: "center" });
              }}>
              {hasRunDraft ? "Use " + dateLabel(runHistoryDate) + " for this draft" : "Log separately for " + dateLabel(runHistoryDate)}
            </button>
          )}
          {runs.length > 0 && (
            <p id="run-history-date-help" className="training-field-hint">
              Choose a date to find every run logged for that local day.
            </p>
          )}
          {renderFeedback({ kind: "history" })}
          {runs.length === 0 ? (
            <p className="training-empty-state">No runs logged yet.</p>
          ) : matchingRuns.length === 0 ? (
            <div className="run-history-empty">
              <p className="training-empty-state">
                No runs logged on {runHistoryDate}.
              </p>
              <button
                type="button"
                onClick={() => setRunHistoryDate("")}
              >
                Clear date
              </button>
            </div>
          ) : (
            <>
              <ul>
                {visibleRuns.map((run) => {
                const shoe = shoes.find((candidate) => candidate.id === run.shoeId);
                const isEditing = editingRunId === run.id;
                const importSource = importedRunSource(run);
                const isImported = importSource !== null;
                const editableWorkouts = plannedWorkouts.filter(
                  (workout) =>
                    workout.kind !== "rest" &&
                    (workout.status === "planned" ||
                      (workout.planId === run.plannedWorkoutPlanId &&
                        workout.id === run.plannedWorkoutId)),
                );
                const matchedWorkout = plannedWorkouts.find(
                  (workout) =>
                    workout.planId === run.plannedWorkoutPlanId &&
                    workout.id === run.plannedWorkoutId,
                );

                return (
                  <li key={run.id}>
                    {isEditing ? (
                      <form
                        aria-label={
                          isImported
                            ? `Add details to run from ${getRunLocalDate(run)}`
                            : `Edit run from ${getRunLocalDate(run)}`
                        }
                        aria-busy={pendingAction === "update-run"}
                        className="run-edit-form"
                        onSubmit={async (event) => {
                          event.preventDefault();
                          const data = new FormData(event.currentTarget);
                          setFeedbackLocation({ kind: "run", id: run.id });
                          setError(null);
                          setActionStatus(null);
                          setPendingAction("update-run");
                          try {
                            const selectedDate = String(data.get("date"));
                            const association = workoutAssociationFrom(
                              data.get("workout"),
                            );
                            const shoeId = String(data.get("shoe") ?? "");
                            await onUpdateRun(run.id, {
                              plannedWorkoutPlanId: association.planId,
                              plannedWorkoutId: association.workoutId,
                              shoeId: shoeId ? createShoeId(shoeId) : null,
                              ...(isImported
                                ? {}
                                : {
                                    startedAt:
                                      selectedDate === getRunLocalDate(run)
                                        ? undefined
                                        : parseCompletedRunDate(
                                            selectedDate,
                                            run.timeZone,
                                          ),
                                    distance: parseDistance(
                                      String(data.get("distance")),
                                      distanceUnit,
                                    ),
                                    duration: readElapsedDuration(
                                      data,
                                      "duration",
                                    ),
                                  }),
                              perceivedEffort:
                                parsePerceivedEffort(data.get("perceivedEffort")) ?? null,
                              unusualPain: parseUnusualPain(
                                data.get("unusualPain"),
                              ),
                              notes: parseRunNotes(data.get("notes")) ?? null,
                            });
                            setActionStatus(`Run from ${selectedDate} updated.`);
                            closeRunEditor(run.id);
                          } catch (caught) {
                            setError(caught instanceof Error ? caught.message : "The run could not be updated.");
                          } finally {
                            setPendingAction(null);
                          }
                        }}
                      >
                        {isImported ? (
                          <div
                            ref={(element) => {
                              if (element === null) {
                                editRunDateInputRefs.current.delete(run.id);
                              } else {
                                editRunDateInputRefs.current.set(run.id, element);
                              }
                            }}
                            className="imported-run-facts"
                            tabIndex={-1}
                          >
                            <p className="imported-run-source">
                              Imported from {importSource}
                            </p>
                            <dl>
                              <div><dt>Date</dt><dd>{getRunLocalDate(run)}</dd></div>
                              <div><dt>Distance</dt><dd>{formatDistance(run.distance, distanceUnit)}</dd></div>
                              <div><dt>Elapsed time</dt><dd>{formatDuration(run.duration)}</dd></div>
                            </dl>
                            <p className="training-field-hint">
                              These facts come from {importSource}. Correct them there,
                              then check for runs again.
                            </p>
                            <input
                              name="date"
                              type="hidden"
                              value={getRunLocalDate(run)}
                            />
                          </div>
                        ) : (
                          <>
                            <label>
                              Edit run date
                              <input
                                ref={(input) => {
                                  if (input === null) {
                                    editRunDateInputRefs.current.delete(run.id);
                                  } else {
                                    editRunDateInputRefs.current.set(run.id, input);
                                  }
                                }}
                                aria-describedby={`edit-run-date-help-${run.id}`}
                                name="date"
                                type="date"
                                defaultValue={getRunLocalDate(run)}
                                required
                              />
                            </label>
                            <p
                              id={`edit-run-date-help-${run.id}`}
                              className="training-field-hint"
                            >
                              Use the date this run was completed. Future dates are not allowed.
                            </p>
                            <label>
                              Edit distance ({distanceUnitName(distanceUnit)})
                              <input
                                name="distance"
                                type="number"
                                min="0.01"
                                step="0.01"
                                defaultValue={formatDistanceValue(
                                  run.distance,
                                  distanceUnit,
                                )}
                                required
                              />
                            </label>
                            <ElapsedDurationInput
                              legend="Edit elapsed time"
                              name="duration"
                              defaultValue={run.duration}
                            />
                          </>
                        )}
                        <label>
                          Planned workout
                          <select
                            name="workout"
                            defaultValue={
                              run.plannedWorkoutPlanId && run.plannedWorkoutId
                                ? `${run.plannedWorkoutPlanId}/${run.plannedWorkoutId}`
                                : ""
                            }
                          >
                            <option value="">Unplanned run</option>
                            {!matchedWorkout && run.plannedWorkoutPlanId && run.plannedWorkoutId && (
                              <option value={`${run.plannedWorkoutPlanId}/${run.plannedWorkoutId}`}>
                                Previous plan · Keep workout link
                              </option>
                            )}
                            {editableWorkouts.map((workout) => (
                              <option
                                key={workout.id}
                                value={`${workout.planId}/${workout.id}`}
                              >
                                {workout.scheduledDate}: {workoutName(workout)}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label>
                          {isImported
                            ? "Running shoes (optional)"
                            : "Edit running shoes"}
                          <select
                            name="shoe"
                            defaultValue={run.shoeId ?? ""}
                            required={!isImported}
                          >
                            {isImported && <option value="">Add shoes later</option>}
                            {shoes
                              .filter(
                                (candidate) =>
                                  candidate.status === "active" ||
                                  candidate.id === run.shoeId,
                              )
                              .map((candidate) => (
                                <option key={candidate.id} value={candidate.id}>
                                  {candidate.name}
                                </option>
                              ))}
                          </select>
                        </label>
                        <label>
                          Edit perceived effort (optional)
                          <select
                            name="perceivedEffort"
                            defaultValue={run.perceivedEffort ?? ""}
                          >
                            <option value="">Not recorded</option>
                            {perceivedEffortOptions.map((option) => (
                              <option key={option.value} value={option.value}>
                                {option.label}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label>
                          Did pain or unusual symptoms affect this run?
                          <select
                            name="unusualPain"
                            defaultValue={
                              run.unusualPain === undefined
                                ? ""
                                : run.unusualPain
                                  ? "yes"
                                  : "no"
                            }
                            required
                          >
                            <option value="" disabled>
                              Choose yes or no
                            </option>
                            <option value="no">No</option>
                            <option value="yes">Yes</option>
                          </select>
                        </label>
                        <label>
                          Edit run notes (optional)
                          <textarea
                            aria-describedby={`edit-run-notes-help-${run.id}`}
                            name="notes"
                            defaultValue={run.notes ?? ""}
                            maxLength={COMPLETED_RUN_NOTES_MAX_LENGTH}
                            placeholder="Notes (optional)"
                            rows={3}
                          />
                        </label>
                        <p
                          id={`edit-run-notes-help-${run.id}`}
                          className="training-field-hint"
                        >
                          Optional context, up to {COMPLETED_RUN_NOTES_MAX_LENGTH} characters.
                        </p>
                        {renderFeedback({ kind: "run", id: run.id })}
                        <button type="submit" disabled={pending}>
                          {pendingAction === "update-run" ? "Saving…" : "Save"}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setError(null);
                            setActionStatus(null);
                            closeRunEditor(run.id);
                          }}
                        >
                          Cancel
                        </button>
                      </form>
                    ) : (
                      <>
                        {isImported && (
                          <p className="imported-run-source">
                            Imported from {importSource}
                          </p>
                        )}
                        {matchedWorkout && (
                          <p className="imported-run-match">
                            Matched to {matchedWorkout.scheduledDate}: {workoutName(
                              matchedWorkout,
                            )}
                          </p>
                        )}
                        <h4 className="run-history-date">{getRunLocalDate(run)}</h4>
                        {isImported && runHistoryDate && <time dateTime={run.startedAt}>
                          {new Date(run.startedAt).toLocaleTimeString("en-US", {
                            timeZone: run.timeZone, hour: "numeric", minute: "2-digit",
                          })}
                        </time>}
                        <dl className="run-history-metrics">
                          <div><dt>Distance</dt><dd>{formatDistance(run.distance, distanceUnit)}</dd></div>
                          {run.averageHeartRateBpm !== undefined && <div><dt>Average heart rate</dt><dd>{run.averageHeartRateBpm} bpm</dd></div>}
                          <div><dt>Elapsed time</dt><dd>{formatDuration(run.duration)}</dd></div>
                        </dl>
                        <dl className="run-history-details">
                          <div><dt>Shoes</dt><dd>{shoe?.name ?? "No shoe assigned"}</dd></div>
                          <div><dt>Effort</dt><dd>{formatPerceivedEffort(run.perceivedEffort)}</dd></div>
                          {run.maximumHeartRateBpm !== undefined && <div><dt>Maximum heart rate</dt><dd>{run.maximumHeartRateBpm} bpm</dd></div>}
                        </dl>
                        {matchedWorkout && <WorkoutReview key={matchedWorkout.id} workout={matchedWorkout} run={run}
                          unit={distanceUnit} update={onUpdateRun} disabled={pending} />}
                        {renderFeedback({ kind: "run", id: run.id })}
                        {run.notes !== undefined && (
                          <p className="run-notes"><strong>Notes:</strong> {run.notes}</p>
                        )}
                        <button
                          className="run-history-edit"
                          ref={(button) => {
                            if (button === null) {
                              editRunButtonRefs.current.delete(run.id);
                            } else {
                              editRunButtonRefs.current.set(run.id, button);
                            }
                          }}
                          type="button"
                          aria-label={
                            isImported
                              ? `Add details to run from ${getRunLocalDate(run)}`
                              : `Edit run from ${getRunLocalDate(run)}`
                          }
                          onClick={() => {
                            setError(null);
                            setActionStatus(null);
                            setEditingRunId(run.id);
                          }}
                        >
                          {isImported ? "Add run details" : "Edit"}
                        </button>
                        <button
                          className="run-history-delete"
                          type="button"
                          disabled={pending}
                          aria-label={`Delete run from ${getRunLocalDate(run)}`}
                          onClick={() => {
                            setActionStatus(null);
                            setRunToDelete(run);
                          }}
                        >
                          Delete
                        </button>
                      </>
                    )}
                  </li>
                );
                })}
              </ul>
              <div className="run-history-actions">
                {runHistoryDate ? (
                  <button
                    type="button"
                    onClick={() => setRunHistoryDate("")}
                  >
                    Clear date
                  </button>
                ) : sortedRuns.length > 1 ? (
                  <button
                    type="button"
                    aria-expanded={showAllRuns}
                    onClick={() => {
                      setEditingRunId(null);
                      setShowAllRuns((current) => !current);
                    }}
                  >
                    {showAllRuns
                      ? "Show fewer"
                      : `Show all ${sortedRuns.length} runs`}
                  </button>
                ) : null}
              </div>
            </>
          )}
      </section>
  );

  return (
    <div className="track-page training-page">
      <div className="training-page-header">
        <h1>Track</h1>
      </div>
      <nav className="track-section-navigation" aria-label="Track sections">
        <a href="#track-log" onClick={(event) => { event.preventDefault(); runDateInputRef.current?.focus(); }}>Log run</a>
        <a href="#track-shoes" onClick={(event) => { event.preventDefault(); shoeMileageHeadingRef.current?.focus(); }}>Shoes</a>
        <a href="#logged-runs-heading" onClick={(event) => { event.preventDefault(); loggedRunsHeadingRef.current?.focus(); }}>History</a>
      </nav>
      <div className="track-views" role="group" aria-label="Track view">
        <button type="button" aria-pressed={view === "runs"} onClick={() => setView("runs")}>Runs</button>
        <button type="button" aria-pressed={view === "shoes"} onClick={() => setView("shoes")}>Shoes</button>
      </div>
      <div className="track-other-feedback" aria-live="polite">
        {view !== feedbackView && error && (
          <p className="training-error">Check {feedbackView === "runs" ? "Runs" : "Shoes"} for a save error.</p>
        )}
        {view === "shoes" && hasPendingRunSave && <p>Open Runs to confirm your last save.</p>}
      </div>
      <div className="tracker" data-view={view} data-history={runs.length > 0 || !!heldReview}>
      {history}
      <div className="entry training-primary-surface">
        <div className="track-log-heading">
          <h2 id="track-log" className="training-card-heading">Log a completed run</h2>
          <a href="#logged-runs-heading" onClick={(event) => { event.preventDefault(); loggedRunsHeadingRef.current?.focus(); }}>History</a>
        </div>
        {runSaveConfirmation && (
          <p className="run-save-confirmation" role="status">
            {runSaveConfirmation}
          </p>
        )}
        {hasPendingRunSave && (
          <section
            className="run-save-recovery"
            aria-labelledby="run-save-recovery-heading"
          >
            <h3 id="run-save-recovery-heading">Confirm your last run</h3>
            <p aria-live="polite">
              {runSaveRecoveryMessage ?? pendingRunSaveMessage}
            </p>
            <button
              type="button"
              disabled={pending}
              onClick={() => void checkRunSaveStatus()}
            >
              {pendingAction === "check-run-save"
                ? "Checking save status…"
                : "Check save status"}
            </button>
          </section>
        )}
        {activeShoes.length === 0 && (
          <p className="training-empty-state">
            Add your current running shoes before logging a run.{" "}
            <a href="#track-add-shoes" onClick={(event) => {
              event.preventDefault();
              flushSync(() => setView("shoes"));
              shoeNameInputRef.current?.focus();
            }}>Add shoes</a>
          </p>
        )}
        <form
          ref={runEntryFormRef}
          onChange={() => setHasRunDraft(true)}
          aria-label="Log a completed run"
          aria-busy={pendingAction === "create-run"}
          onSubmit={handleRunSubmit}
          className="run-entry-form"
          noValidate
        >
          <label>
            Run date
            <input
              ref={runDateInputRef}
              name="date"
              type="date"
              value={runDate}
              onChange={(event) => setRunDate(event.target.value)}
              required
            />
          </label>
          <label>
            Distance ({distanceUnitName(distanceUnit)})
            <input name="distance" type="number" min="0.01" step="0.01" required />
          </label>
          <div>
            <ElapsedDurationInput legend="Elapsed time" name="duration" />
            <p className="training-field-hint">Include walk breaks and stops.</p>
          </div>
          <label>
            Running shoes
            <select name="shoe" required value={shoeChoice} onChange={event => setChosenShoe(event.target.value)}
              aria-invalid={feedbackLocation.kind === "log" && error === "Choose running shoes for this run." ? true : undefined}
              aria-describedby={feedbackLocation.kind === "log" && error === "Choose running shoes for this run." ? "track-action-feedback" : undefined}
            >
              <option value="">Select Shoes</option>
              {activeShoes.map((shoe) => (
                <option key={shoe.id} value={shoe.id}>
                  {shoe.name} ({formatDistance(
                    shoeMileage.get(shoe.id) ?? shoe.startingDistance,
                    distanceUnit,
                  )})
                </option>
              ))}
            </select>
          </label>
          <label>
            Planned workout
            <select name="workout">
              <option value="">Unplanned run</option>
              {availableWorkouts.map((workout) => (
                <option
                  key={workout.id}
                  value={`${workout.planId}/${workout.id}`}
                >
                  {workout.scheduledDate}: {workoutName(workout)}
                </option>
              ))}
            </select>
          </label>
          <label className="run-field-wide">
            Perceived effort (optional)
            <select name="perceivedEffort">
              <option value="">How did it feel? (optional)</option>
              {perceivedEffortOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          <label className="run-field-wide">
            Did pain or unusual symptoms affect this run?
            <select name="unusualPain" required defaultValue="">
              <option value="" disabled>
                Choose yes or no
              </option>
              <option value="no">No</option>
              <option value="yes">Yes</option>
            </select>
          </label>
          <label className="run-field-wide">
            Run notes (optional)
            <textarea
              aria-describedby="run-notes-help"
              name="notes"
              maxLength={COMPLETED_RUN_NOTES_MAX_LENGTH}
              placeholder="Weather, fueling, discomfort, or route notes"
              rows={3}
            />
          </label>
          <p id="run-notes-help" className="training-field-hint">
            Optional context such as weather, fueling, discomfort, or the route. Up to{" "}
            {COMPLETED_RUN_NOTES_MAX_LENGTH} characters.
          </p>
          {renderFeedback({ kind: "log" })}
          <button
            className="run-submit"
            type="submit"
            disabled={
              pending || hasPendingRunSave || activeShoes.length === 0
            }
          >
            {pendingAction === "create-run" ? "Logging run…" : "Log Run"}
          </button>
        </form>
      </div>

      <div className="shoe-tracking">
        <div className="shoe-mileage-list">
          <h3
            ref={shoeMileageHeadingRef}
            id="track-shoes"
            className="text-lg font-medium training-card-heading"
            tabIndex={-1}
          >
            Shoe Mileage
          </h3>
          {renderFeedback({ kind: "shoe-list" })}
          {shoes.length === 0 ? (
            <p className="training-empty-state">No shoes added yet.</p>
          ) : (
            <ul>
              {shoes.map((shoe) => {
                const totalDistance =
                  shoeMileage.get(shoe.id) ?? shoe.startingDistance;
                const recordedDistance = createDistanceMeters(
                  totalDistance - shoe.startingDistance,
                );

                return (
                  <li key={shoe.id}>
                    <span className="shoe-mileage-heading">
                      <strong>{shoe.name}</strong>
                      <span className="shoe-statuses">
                        <span className={`shoe-status shoe-status--${shoe.status}`}>
                          {shoe.status === "active"
                            ? "Active"
                            : `Retired${shoe.retiredOn ? ` ${shoe.retiredOn}` : ""}`}
                        </span>
                        {shoe.id === defaultShoeId && (
                          <span className="shoe-status shoe-status--default">
                            Default
                          </span>
                        )}
                      </span>
                    </span>
                    <span className="shoe-mileage-total">
                      Total: {formatDistance(totalDistance, distanceUnit)}
                    </span>
                    <span className="shoe-mileage-breakdown">
                      Starting: {formatDistance(shoe.startingDistance, distanceUnit)}
                      {" · "}
                      Recorded by Marathoner: {formatDistance(
                        recordedDistance,
                        distanceUnit,
                      )}
                    </span>
                    {renderFeedback({ kind: "shoe", id: shoe.id })}
                    {shoe.status === "active" && (
                      <button
                        type="button"
                        className="shoe-retire-button"
                        disabled={pending}
                        onClick={() => {
                          setActionStatus(null);
                          setShoeToRetire(shoe);
                        }}
                      >
                        Retire {shoe.name}
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <h3 id="track-add-shoes" className="text-lg font-medium training-card-heading">Add New Shoes</h3>
        <form
          className="shoe-entry-form"
          aria-label="Add new shoes"
          aria-busy={pendingAction === "add-shoe"}
          onSubmit={(event) => void handleAddShoe(event)}
          noValidate
        >
          <label>
            Shoe name
            <input
              ref={shoeNameInputRef}
              type="text"
              aria-invalid={feedbackLocation.kind === "add-shoe" && error === "Enter a name for the shoe." ? true : undefined}
              aria-describedby={feedbackLocation.kind === "add-shoe" && error === "Enter a name for the shoe." ? "track-action-feedback" : undefined}
              value={newShoe}
              onChange={(event) => setNewShoe(event.target.value)}
              placeholder="Shoe Name"
            />
          </label>
          <label>
            Distance already on this shoe ({distanceUnitName(distanceUnit)})
            <input
              aria-describedby="shoe-starting-distance-help"
              type="number"
              min="0"
              step="0.01"
              inputMode="decimal"
              value={startingDistance}
              onChange={(event) => setStartingDistance(event.target.value)}
            />
          </label>
          <p id="shoe-starting-distance-help" className="training-field-hint">
            Use 0 for new shoes. This stays separate from distance Marathoner records.
          </p>
          {renderFeedback({ kind: "add-shoe" })}
          <button type="submit" disabled={pending}>
            {pendingAction === "add-shoe" ? "Adding shoe…" : "Add shoe"}
          </button>
        </form>
        <a className="track-return-link" href="#track-log" onClick={(event) => {
          event.preventDefault();
          flushSync(() => setView("runs"));
          runDateInputRef.current?.focus();
        }}>Return to logging</a>

        {activeShoes.length > 0 && (
          <div className="shoe-default-control">
            <label>
              Default shoe for imported runs
              <select
                aria-describedby="default-shoe-help"
                disabled={pending}
                value={defaultShoeId ?? ""}
                onChange={(event) => void handleDefaultShoeChange(event)}
              >
                <option value="" disabled>
                  Choose a default shoe
                </option>
                {activeShoes.map((shoe) => (
                  <option key={shoe.id} value={shoe.id}>
                    {shoe.name}
                  </option>
                ))}
              </select>
            </label>
            {renderFeedback({ kind: "default-shoe" })}
            <p id="default-shoe-help" className="training-field-hint">
              New Apple Health and Garmin runs use this shoe. Changing it does
              not alter runs already in your history.
            </p>
          </div>
        )}
      </div>


      {runToDelete !== null && (
        <ConfirmationDialog
          headingId="run-delete-heading"
          descriptionId="run-delete-description"
          eyebrow="Training history"
          title="Delete this completed run?"
          pending={pendingAction === "delete-run"}
          confirmLabel={`Delete ${getRunLocalDate(runToDelete)} run`}
          pendingLabel="Deleting…"
          tone="danger"
          fallbackFocusRef={loggedRunsHeadingRef}
          onCancel={closeDeleteConfirmation}
          onConfirm={() => void confirmRunDeletion()}
        >
          <p className="confirmation-summary">
            {getRunLocalDate(runToDelete)} · {formatDistance(
              runToDelete.distance,
              distanceUnit,
            )}
          </p>
          <p id="run-delete-description">
            This permanently removes the run from your training history and
            updates your analytics and shoe mileage. This cannot be undone.
            {runToDelete.importProvider === undefined
              ? ""
              : " Marathoner will not automatically import this activity again."}
          </p>
        </ConfirmationDialog>
      )}

      {shoeToRetire !== null && (
        <ConfirmationDialog
          headingId="shoe-retire-heading"
          descriptionId="shoe-retire-description"
          eyebrow="Shoe rotation"
          title={`Retire ${shoeToRetire.name}?`}
          pending={pendingAction === "retire-shoe"}
          confirmLabel="Retire shoe"
          pendingLabel="Retiring…"
          tone="caution"
          fallbackFocusRef={shoeMileageHeadingRef}
          onCancel={closeRetirementConfirmation}
          onConfirm={() => void confirmShoeRetirement()}
        >
          <p className="confirmation-summary">
            Current total: {formatDistance(
              shoeMileage.get(shoeToRetire.id) ?? shoeToRetire.startingDistance,
              distanceUnit,
            )}
          </p>
          <p id="shoe-retire-description">
            This shoe will stop appearing when you log new runs. Existing run
            history and mileage will stay intact.
            {shoeToRetire.id === defaultShoeId
              ? " Imported runs will have no shoe until you choose another default."
              : ""}
          </p>
        </ConfirmationDialog>
      )}
      </div>
    </div>
  );
}
