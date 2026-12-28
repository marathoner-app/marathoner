import { containDialogTab } from "../components/containDialogTab";
import {
  useLayoutEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import type {
  DistanceUnit,
  UserProfile,
  Weekday,
} from "../domain/training";
import type { SaveUserProfileInput } from "../persistence/trainingRepositories";
import {
  changeRunnerProfileDraftUnit,
  createRunnerProfileDraft,
  isRunnerProfileOnboardingComplete,
  runnerProfileDraftToInput,
  validateRunnerProfileDraft,
  type RunnerProfileDraft,
  type RunnerProfileDraftField,
  type RunnerProfileDraftErrors,
} from "./runnerProfileDraft";

interface RunnerOnboardingProps {
  readonly onSetupComplete?: () => void;
  readonly allowTrainingFirst?: boolean;
  readonly profile: UserProfile | null;
  readonly onClose: () => void;
}
type SetupAction = {
  readonly onSave: (input: SaveUserProfileInput) => Promise<UserProfile>;
  readonly restart?: never;
} | {
  readonly onSave?: never;
  readonly restart: { initial: RunnerProfileDraft; preview(draft: RunnerProfileDraft): void };
};

const errorLabels: Record<keyof RunnerProfileDraftErrors, string> = {
  experienceLevel: "recent running", currentWeeklyDistance: "weekly distance",
  currentRunningFrequencyDaysPerWeek: "running frequency", longestRecentRunDistance: "longest run",
  preferredLongRunDay: "long-run day", availableTrainingDays: "available days", targetRace: "race timing",
  recentPerformance: "recent performance", displayName: "name", consistentRunningWeeks: "consistent weeks",
  scheduleConstraints: "schedule", completionGoal: "goal",
};

const weekdayOptions: readonly { value: Weekday; label: string }[] = [
  { value: "monday", label: "Mon" },
  { value: "tuesday", label: "Tue" },
  { value: "wednesday", label: "Wed" },
  { value: "thursday", label: "Thu" },
  { value: "friday", label: "Fri" },
  { value: "saturday", label: "Sat" },
  { value: "sunday", label: "Sun" },
];

const validationFieldByDraftField: Partial<
  Record<keyof RunnerProfileDraft, RunnerProfileDraftField>
> = {
  displayName: "displayName",
  experienceLevel: "experienceLevel",
  consistentRunningWeeks: "consistentRunningWeeks",
  raceTimingMode: "targetRace",
  raceDate: "targetRace",
  raceWindowStartDate: "targetRace",
  raceWindowEndDate: "targetRace",
  currentWeeklyDistance: "currentWeeklyDistance",
  currentRunningFrequencyDaysPerWeek:
    "currentRunningFrequencyDaysPerWeek",
  longestRecentRunDistance: "longestRecentRunDistance",
  recentPerformanceDate: "recentPerformance",
  recentPerformanceDistance: "recentPerformance",
  recentPerformanceDurationMinutes: "recentPerformance",
  preferredLongRunDay: "preferredLongRunDay",
  scheduleConstraints: "scheduleConstraints",
  completionGoalConfirmed: "completionGoal",
};

function currentTimeZone(profile: UserProfile | null): string {
  if (profile !== null) return profile.timeZone;

  const detected = Intl.DateTimeFormat().resolvedOptions().timeZone;
  return detected || "UTC";
}

function distanceLabel(unit: DistanceUnit): string {
  return unit === "mile" ? "miles" : "kilometers";
}

export default function RunnerOnboarding({
  onSetupComplete,
  allowTrainingFirst = false,
  profile,
  restart,
  onSave,
  onClose,
}: RunnerOnboardingProps & SetupAction) {
  const filledZeros = useRef(new Set<keyof RunnerProfileDraft>());
  const [initial] = useState(() => restart?.initial ?? createRunnerProfileDraft(profile));
  const [draft, setDraft] = useState(initial);
  const [leaving, setLeaving] = useState(false);
  const [showRace, setShowRace] = useState(Boolean(initial.raceTimingMode));
  const [showDetails, setShowDetails] = useState(false);
  const [showPerformance, setShowPerformance] = useState(Boolean(initial.recentPerformanceDate));
  const dirty = JSON.stringify(draft) !== JSON.stringify(initial);
  const requestClose = () => {
    if (isSaving) return;
    if (dirty) setLeaving(true);
    else onClose();
  };
  const [errors, setErrors] = useState<RunnerProfileDraftErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const dialogRef = useRef<HTMLElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const errorSummaryRef = useRef<HTMLDivElement>(null);
  const [invalidSubmissions, setInvalidSubmissions] = useState(0);
  const wasComplete = !restart && isRunnerProfileOnboardingComplete(profile, allowTrainingFirst);
  const unitLabel = distanceLabel(draft.preferredDistanceUnit);

  const update = <Key extends keyof RunnerProfileDraft>(
    field: Key,
    value: RunnerProfileDraft[Key],
  ) => {
    const starting = allowTrainingFirst && field === "experienceLevel" && value === "not_running";
    filledZeros.current.delete(field);
    const zeroFields = ["currentWeeklyDistance", "currentRunningFrequencyDaysPerWeek", "longestRecentRunDistance"] as const;
    const reset = field === "experienceLevel" && !starting ? zeroFields.filter(key => filledZeros.current.delete(key)) : [];
    if (starting) for (const key of zeroFields) {
      if (!draft[key]) filledZeros.current.add(key);
    }
    setDraft((current) => {
      const next = { ...current, [field]: value };
      for (const key of reset) next[key] = "";
      if (!starting) return next;
      return {
        ...next,
        currentWeeklyDistance: current.currentWeeklyDistance || "0",
        currentRunningFrequencyDaysPerWeek: current.currentRunningFrequencyDaysPerWeek || "0",
        longestRecentRunDistance: current.longestRecentRunDistance || "0",
      };
    });
    const validationField = validationFieldByDraftField[field];
    if (validationField !== undefined) {
      setErrors((current) => {
        const next = { ...current };
        delete next[validationField];
        if (field === "experienceLevel") delete next.consistentRunningWeeks;
        if (starting) {
          if (!draft.currentWeeklyDistance) delete next.currentWeeklyDistance;
          if (!draft.currentRunningFrequencyDaysPerWeek) delete next.currentRunningFrequencyDaysPerWeek;
          if (!draft.longestRecentRunDistance) delete next.longestRecentRunDistance;
        }
        return next;
      });
    }
    setSubmitError(null);
  };

  const toggleTrainingDay = (day: Weekday) => {
    setDraft((current) => {
      const selected = current.availableTrainingDays.includes(day);
      const availableTrainingDays = selected
        ? current.availableTrainingDays.filter((candidate) => candidate !== day)
        : [...current.availableTrainingDays, day];

      return {
        ...current,
        availableTrainingDays,
        preferredLongRunDay:
          selected && current.preferredLongRunDay === day
            ? ""
            : current.preferredLongRunDay,
      };
    });
    setErrors((current) => ({
      ...current,
      availableTrainingDays: undefined,
      preferredLongRunDay: undefined,
    }));
    setSubmitError(null);
  };

  const save = async (requireComplete: boolean) => {
    const nextErrors = validateRunnerProfileDraft(draft, requireComplete, allowTrainingFirst);
    setLeaving(false);
    if (nextErrors.targetRace) setShowRace(true);
    if (nextErrors.displayName || nextErrors.scheduleConstraints || nextErrors.completionGoal) setShowDetails(true);
    if (nextErrors.recentPerformance) setShowPerformance(true);
    setErrors(nextErrors);
    setSubmitError(null);

    if (Object.keys(nextErrors).length > 0) {
      setInvalidSubmissions(count => count + 1);
      return;
    }

    if (restart) { restart.preview(draft); return; }
    setIsSaving(true);
    try {
      await onSave(runnerProfileDraftToInput(draft, currentTimeZone(profile)));
      if (requireComplete && !wasComplete) onSetupComplete?.();
      onClose();
    } catch (error) {
      setSubmitError(
        error instanceof Error
          ? error.message
          : "Your runner profile could not be saved. Please try again.",
      );
      setInvalidSubmissions(count => count + 1);
    } finally {
      setIsSaving(false);
    }
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void save(true);
  };

  const hasErrors = Object.values(errors).some(Boolean) || submitError !== null;

  useLayoutEffect(() => {
    headingRef.current?.focus();
  }, [leaving]);

  useLayoutEffect(() => {
    if (!invalidSubmissions) return;
    const invalid = dialogRef.current?.querySelector<HTMLElement>('form [aria-invalid="true"]:enabled');
    (invalid ?? errorSummaryRef.current)?.focus();
    invalid?.scrollIntoView?.({ block: "center" });
  }, [invalidSubmissions]);

  const handleDialogKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key === "Escape") {
      event.preventDefault();
      if (leaving) setLeaving(false);
      else requestClose();
    }
    containDialogTab(event);
  };

  return (
    <section
      ref={dialogRef}
      className={`onboarding-panel${
        restart || wasComplete ? " onboarding-panel--editing" : ""
      }`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-title"
      aria-describedby="onboarding-description"
      onKeyDown={handleDialogKeyDown}
      onClick={event => {
        if (event.target === event.currentTarget && !leaving) requestClose();
      }}
    >
      <div className="onboarding-card">
        <header className="onboarding-header">
          <div>
            <p className="onboarding-eyebrow">{restart ? "Start over" : "Runner setup"}</p>
            <h1 ref={headingRef} id="onboarding-title" tabIndex={-1}>
              {leaving ? "Unsaved answers" : wasComplete ? "Review your starting point" : "Tell us where you are starting"}
            </h1>
            <p id="onboarding-description">
              {leaving ? "Your changes have not been saved." : restart
                ? "Choose how you run today. A race is optional. Your current plan and profile stay in place until you confirm a new week."
                : allowTrainingFirst
                ? "Tell us how you run now and which days fit your week. You can add a race when you have one."
                : "These answers give Marathoner the context to evaluate a first-marathon path. They do not create a plan or promise a finish time yet."}
            </p>
          </div>
          <button
            type="button"
            className="onboarding-close"
            aria-label={
              leaving ? "Keep editing runner setup" : restart ? "Cancel restart" : wasComplete
                ? "Close runner setup"
                : "Continue runner setup later"
            }
            onClick={leaving ? () => setLeaving(false) : requestClose}
            disabled={isSaving}
          >
            <span aria-hidden="true">×</span>
          </button>
        </header>

        {leaving && <div className="onboarding-actions">
          <p>Keep editing or discard your changes?</p>
          <div>
            <button type="button" onClick={() => setLeaving(false)}>Keep editing</button>
            {!restart && !wasComplete && <button type="button" onClick={() => void save(false)}>Save progress</button>}
            <button type="button" className="onboarding-secondary-action" onClick={onClose}>Discard changes</button>
          </div>
        </div>}
        {!leaving && hasErrors && (
          <div
            ref={errorSummaryRef}
            className="onboarding-error-summary"
            role="alert"
            tabIndex={-1}
          >
            {submitError ??
              <>A few answers need attention. Your other entries are still here.
                <p>Check {Object.entries(errors).filter(([, message]) => message)
                  .map(([key]) => errorLabels[key as keyof RunnerProfileDraftErrors]).join(", ")}.</p></>}
          </div>
        )}

        <form hidden={leaving} onSubmit={handleSubmit} noValidate aria-busy={isSaving}>
          <div className="onboarding-grid">
            <fieldset className="onboarding-question onboarding-question-wide">
              <legend>Which distance unit feels natural?</legend>
              <p>This keeps every distance question in the unit you already use.</p>
              <div className="onboarding-choice-row">
                {(["mile", "kilometer"] as const).map((unit) => (
                  <label key={unit}>
                    <input
                      type="radio"
                      name="distance-unit"
                      value={unit}
                      checked={draft.preferredDistanceUnit === unit}
                      onChange={() => {
                        setDraft((current) =>
                          changeRunnerProfileDraftUnit(current, unit),
                        );
                        setSubmitError(null);
                      }}
                    />
                    {unit === "mile" ? "Miles" : "Kilometers"}
                  </label>
                ))}
              </div>
            </fieldset>

            <fieldset className="onboarding-question onboarding-question-wide">
              <legend>Which best describes your recent running?</legend>
              <p id="runner-experience-help">
                {draft.experienceLevel === "not_running" && allowTrainingFirst
                  ? "We filled blank running totals with zero. Adjust any that differ."
                  : "Choose the answer that best fits the last few weeks."}
              </p>
              <div className="onboarding-option-grid">
                {[
                  ["consistent", "I run consistently now"],
                  ["inconsistent", "My running has been inconsistent"],
                  ["returning", "I am returning after time away"],
                  ["not_running", "I am not currently running"],
                ].map(([value, label]) => (
                  <label key={value}>
                    <input
                      type="radio"
                      name="experience-level"
                      value={value}
                      aria-invalid={errors.experienceLevel ? true : undefined}
                      checked={draft.experienceLevel === value}
                      aria-describedby={`runner-experience-help${errors.experienceLevel ? " runner-experience-error" : ""}`}
                      onChange={() =>
                        update(
                          "experienceLevel",
                          value as RunnerProfileDraft["experienceLevel"],
                        )
                      }
                    />
                    {label}
                  </label>
                ))}
              </div>
              {errors.experienceLevel && (
                <p id="runner-experience-error" className="onboarding-field-error">
                  {errors.experienceLevel}
                </p>
              )}
              {draft.experienceLevel === "consistent" && (
                <label
                  className="onboarding-inline-field"
                  htmlFor="runner-consistent-weeks"
                >
                  How many consecutive weeks have you been running consistently?
                  <span id="runner-consistent-weeks-help">
                    Count the weeks in your current routine. This records your
                    starting point; it does not decide eligibility on this screen.
                  </span>
                  <input
                    id="runner-consistent-weeks"
                    type="number"
                    min="0"
                    step="1"
                    inputMode="numeric"
                    value={draft.consistentRunningWeeks}
                    aria-describedby={`runner-consistent-weeks-help${errors.consistentRunningWeeks ? " runner-consistent-weeks-error" : ""}`}
                    aria-invalid={
                      errors.consistentRunningWeeks ? "true" : undefined
                    }
                    onChange={(event) =>
                      update("consistentRunningWeeks", event.target.value)
                    }
                  />
                  {errors.consistentRunningWeeks && (
                    <span
                      id="runner-consistent-weeks-error"
                      className="onboarding-field-error"
                    >
                      {errors.consistentRunningWeeks}
                    </span>
                  )}
                </label>
              )}
            </fieldset>

            <div className="onboarding-question">
              <label htmlFor="runner-weekly-distance">
                About how many {unitLabel} do you run in a current week?
              </label>
              <p id="runner-weekly-distance-help">
                A usual recent week gives a more useful starting point than your best week.
              </p>
              <input
                id="runner-weekly-distance"
                type="number"
                min="0"
                step="0.1"
                inputMode="decimal"
                value={draft.currentWeeklyDistance}
                aria-describedby={`runner-weekly-distance-help${errors.currentWeeklyDistance ? " runner-weekly-distance-error" : ""}`}
                aria-invalid={errors.currentWeeklyDistance ? "true" : undefined}
                onChange={(event) =>
                  update("currentWeeklyDistance", event.target.value)
                }
              />
              {errors.currentWeeklyDistance && (
                <p id="runner-weekly-distance-error" className="onboarding-field-error">
                  {errors.currentWeeklyDistance}
                </p>
              )}
            </div>

            <div className="onboarding-question">
              <label htmlFor="runner-frequency">
                How many days per week do you currently run?
              </label>
              <p id="runner-frequency-help">
                Frequency helps distinguish a stable routine from one unusually large week.
              </p>
              <input
                id="runner-frequency"
                type="number"
                min="0"
                max="7"
                step="1"
                inputMode="numeric"
                value={draft.currentRunningFrequencyDaysPerWeek}
                aria-describedby={`runner-frequency-help${errors.currentRunningFrequencyDaysPerWeek ? " runner-frequency-error" : ""}`}
                aria-invalid={errors.currentRunningFrequencyDaysPerWeek ? "true" : undefined}
                onChange={(event) =>
                  update(
                    "currentRunningFrequencyDaysPerWeek",
                    event.target.value,
                  )
                }
              />
              {errors.currentRunningFrequencyDaysPerWeek && (
                <p id="runner-frequency-error" className="onboarding-field-error">
                  {errors.currentRunningFrequencyDaysPerWeek}
                </p>
              )}
            </div>

            <div className="onboarding-question">
              <label htmlFor="runner-longest-run">
                What is your longest recent continuous run in {unitLabel}?
              </label>
              <p id="runner-longest-run-help">
                This helps us avoid treating weekly volume as if it were one long run.
              </p>
              <input
                id="runner-longest-run"
                type="number"
                min="0"
                step="0.1"
                inputMode="decimal"
                value={draft.longestRecentRunDistance}
                aria-describedby={`runner-longest-run-help${errors.longestRecentRunDistance ? " runner-longest-run-error" : ""}`}
                aria-invalid={errors.longestRecentRunDistance ? "true" : undefined}
                onChange={(event) =>
                  update("longestRecentRunDistance", event.target.value)
                }
              />
              {errors.longestRecentRunDistance && (
                <p id="runner-longest-run-error" className="onboarding-field-error">
                  {errors.longestRecentRunDistance}
                </p>
              )}
            </div>

            <fieldset className="onboarding-question onboarding-question-wide">
              <legend>Which days can you usually train?</legend>
              <p id="runner-days-help">
                We use availability to fit training into your life instead of assuming
                a seven-day schedule. Your preferred long-run day anchors the largest
                session in a future plan.
              </p>
              <div className="onboarding-day-grid">
                {weekdayOptions.map(({ value, label }) => (
                  <label key={value}>
                    <input
                      type="checkbox"
                      aria-invalid={errors.availableTrainingDays ? true : undefined}
                      checked={draft.availableTrainingDays.includes(value)}
                      aria-describedby={`runner-days-help${errors.availableTrainingDays ? " runner-days-error" : ""}`}
                      onChange={() => toggleTrainingDay(value)}
                    />
                    {label}
                  </label>
                ))}
              </div>
              {errors.availableTrainingDays && (
                <p id="runner-days-error" className="onboarding-field-error">
                  {errors.availableTrainingDays}
                </p>
              )}
              <label className="onboarding-inline-field" htmlFor="runner-long-run-day">
                Preferred long-run day
                <select
                  id="runner-long-run-day"
                  value={draft.preferredLongRunDay}
                  aria-invalid={errors.preferredLongRunDay ? "true" : undefined}
                  aria-describedby={errors.preferredLongRunDay ? "runner-long-run-day-error" : undefined}
                  onChange={(event) =>
                    update(
                      "preferredLongRunDay",
                      event.target.value as RunnerProfileDraft["preferredLongRunDay"],
                    )
                  }
                >
                  <option value="">Choose a day</option>
                  {weekdayOptions
                    .filter(({ value }) =>
                      draft.availableTrainingDays.includes(value),
                    )
                    .map(({ value, label }) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                </select>
              </label>
              {allowTrainingFirst && !wasComplete && draft.experienceLevel === "consistent" &&
                ["5","6"].includes(draft.currentRunningFrequencyDaysPerWeek) && draft.preferredLongRunDay &&
                draft.preferredLongRunDay !== "sunday" && (
                <div className="onboarding-schedule-note" role="status">
                  <strong>The five-day starting week has a Sunday long run.</strong>
                  <p>It uses Tuesday, Wednesday, Thursday, Saturday and Sunday. You can save your preferred day and compare the schedule in Plan.</p>
                  {draft.availableTrainingDays.includes("sunday") &&
                    <button type="button" onClick={() => update("preferredLongRunDay", "sunday")}>Choose Sunday instead</button>}
                </div>
              )}
              {errors.preferredLongRunDay && (
                <p id="runner-long-run-day-error" className="onboarding-field-error">
                  {errors.preferredLongRunDay}
                </p>
              )}
            </fieldset>

            {allowTrainingFirst && <button type="button" className="onboarding-optional-toggle onboarding-question-wide"
              aria-expanded={showRace} onClick={() => setShowRace(!showRace)}>
              {showRace ? "Hide race details" : "Race date (optional)"}
            </button>}
            {(!allowTrainingFirst || showRace) && (
            <fieldset className="onboarding-question onboarding-question-wide">
              <legend>When are you hoping to run your marathon?</legend>
              <p id="runner-race-help">
                {allowTrainingFirst
                  ? "Start training now, or add a date or window to plan for a race."
                  : "The available preparation time determines whether a responsible plan is possible. A target window is fine if you have not chosen a race."}
              </p>
              <div className="onboarding-choice-row">
                {allowTrainingFirst && (
                  <label>
                    <input
                      type="radio"
                      name="race-timing"
                      checked={draft.raceTimingMode === ""}
                      onChange={() => update("raceTimingMode", "")}
                    />
                    No race date yet
                  </label>
                )}
                <label>
                  <input
                    type="radio"
                    name="race-timing"
                    checked={draft.raceTimingMode === "date"}
                    onChange={() => update("raceTimingMode", "date")}
                  />
                  I have a date
                </label>
                <label>
                  <input
                    type="radio"
                    name="race-timing"
                    checked={draft.raceTimingMode === "window"}
                    onChange={() => update("raceTimingMode", "window")}
                  />
                  I have a target window
                </label>
              </div>
              {draft.raceTimingMode === "date" && (
                <label className="onboarding-inline-field" htmlFor="runner-race-date">
                  Marathon date
                  <input
                    id="runner-race-date"
                    type="date"
                    value={draft.raceDate}
                    aria-describedby={`runner-race-help${errors.targetRace ? " runner-race-error" : ""}`}
                    aria-invalid={errors.targetRace ? "true" : undefined}
                    onChange={(event) => update("raceDate", event.target.value)}
                  />
                </label>
              )}
              {draft.raceTimingMode === "window" && (
                <div className="onboarding-date-row">
                  <label htmlFor="runner-race-window-start">
                    Window begins
                    <input
                    id="runner-race-window-start"
                    type="date"
                    value={draft.raceWindowStartDate}
                    aria-describedby={`runner-race-help${errors.targetRace ? " runner-race-error" : ""}`}
                    aria-invalid={errors.targetRace ? "true" : undefined}
                      onChange={(event) =>
                        update("raceWindowStartDate", event.target.value)
                      }
                    />
                  </label>
                  <label htmlFor="runner-race-window-end">
                    Window ends
                    <input
                      id="runner-race-window-end"
                      type="date"
                      value={draft.raceWindowEndDate}
                      aria-describedby={errors.targetRace ? "runner-race-error" : undefined}
                      aria-invalid={errors.targetRace ? "true" : undefined}
                      onChange={(event) =>
                        update("raceWindowEndDate", event.target.value)
                      }
                    />
                  </label>
                </div>
              )}
              {errors.targetRace && (
                <p id="runner-race-error" className="onboarding-field-error">
                  {errors.targetRace}
                </p>
              )}
            </fieldset>)}

            {allowTrainingFirst && <button type="button" className="onboarding-optional-toggle onboarding-question-wide"
              aria-expanded={showPerformance} onClick={() => setShowPerformance(!showPerformance)}>
              {showPerformance ? "Hide recent effort" : "Recent effort (optional)"}
            </button>}
            {(!allowTrainingFirst || showPerformance) && (
            <fieldset className="onboarding-question onboarding-question-wide">
              <legend>Representative recent effort <span>(optional)</span></legend>
              <p id="runner-performance-help">
                If you have one, a recent race or steady run adds context. You can leave
                all three fields blank; pace is not a finish-time promise.
              </p>
              <div className="onboarding-three-column-row">
                <label htmlFor="runner-performance-date">
                  Date
                  <input
                    id="runner-performance-date"
                    type="date"
                    value={draft.recentPerformanceDate}
                    aria-describedby={`runner-performance-help${errors.recentPerformance ? " runner-performance-error" : ""}`}
                    aria-invalid={errors.recentPerformance ? "true" : undefined}
                    onChange={(event) =>
                      update("recentPerformanceDate", event.target.value)
                    }
                  />
                </label>
                <label htmlFor="runner-performance-distance">
                  Distance ({unitLabel})
                  <input
                    id="runner-performance-distance"
                    type="number"
                    min="0.1"
                    step="0.1"
                    inputMode="decimal"
                    value={draft.recentPerformanceDistance}
                    aria-describedby={`runner-performance-help${errors.recentPerformance ? " runner-performance-error" : ""}`}
                    aria-invalid={errors.recentPerformance ? "true" : undefined}
                    onChange={(event) =>
                      update("recentPerformanceDistance", event.target.value)
                    }
                  />
                </label>
                <label htmlFor="runner-performance-duration">
                  Elapsed minutes
                  <input
                    id="runner-performance-duration"
                    type="number"
                    min="1"
                    step="1"
                    inputMode="decimal"
                    value={draft.recentPerformanceDurationMinutes}
                    aria-describedby={`runner-performance-help${errors.recentPerformance ? " runner-performance-error" : ""}`}
                    aria-invalid={errors.recentPerformance ? "true" : undefined}
                    onChange={(event) =>
                      update(
                        "recentPerformanceDurationMinutes",
                        event.target.value,
                      )
                    }
                  />
                </label>
              </div>
              {errors.recentPerformance && (
                <p id="runner-performance-error" className="onboarding-field-error">
                  {errors.recentPerformance}
                </p>
              )}
            </fieldset>)}

            {allowTrainingFirst && <button type="button" className="onboarding-optional-toggle onboarding-question-wide"
              aria-expanded={showDetails} onClick={() => setShowDetails(!showDetails)}>
              {showDetails ? "Hide personal details" : "Name, schedule and goal (optional)"}
            </button>}
            {(!allowTrainingFirst || showDetails) && <>
            <div className="onboarding-question">
              <label htmlFor="runner-display-name">
                What should we call you? <span>(optional)</span>
              </label>
              <p id="runner-display-name-help">
                This name appears in Marathoner. Your account email stays the same.
              </p>
              <input
                id="runner-display-name"
                type="text"
                autoComplete="name"
                maxLength={121}
                value={draft.displayName}
                aria-describedby={`runner-display-name-help${errors.displayName ? " runner-display-name-error" : ""}`}
                aria-invalid={errors.displayName ? "true" : undefined}
                onChange={(event) => update("displayName", event.target.value)}
              />
              {errors.displayName && (
                <p id="runner-display-name-error" className="onboarding-field-error">
                  {errors.displayName}
                </p>
              )}
            </div>

            <div className="onboarding-question onboarding-question-wide">
              <label htmlFor="runner-constraints">
                What schedule constraints should we respect? <span>(optional)</span>
              </label>
              <p id="runner-constraints-help">
                Examples include travel, shift work, or days that cannot support a long run.
                This keeps future scheduling realistic. Do not include medical details.
              </p>
              <textarea
                id="runner-constraints"
                rows={3}
                maxLength={501}
                value={draft.scheduleConstraints}
                aria-describedby={`runner-constraints-help${errors.scheduleConstraints ? " runner-constraints-error" : ""}`}
                aria-invalid={errors.scheduleConstraints ? "true" : undefined}
                onChange={(event) =>
                  update("scheduleConstraints", event.target.value)
                }
              />
              <p className="onboarding-character-count">
                {draft.scheduleConstraints.length}/500
              </p>
              {errors.scheduleConstraints && (
                <p id="runner-constraints-error" className="onboarding-field-error">
                  {errors.scheduleConstraints}
                </p>
              )}
            </div>

            <fieldset className="onboarding-question onboarding-question-wide">
              <legend>{allowTrainingFirst ? "First marathon goal (optional)" : "What is the goal for this first plan?"}</legend>
              <p id="runner-goal-help">
                {allowTrainingFirst
                  ? "Select this if you are working toward your first marathon."
                  : "The founding beta is completion-focused. Finish-time targeting waits until enough trustworthy training data exists."}
              </p>
              <label className="onboarding-confirmation">
                <input
                  type="checkbox"
                  checked={draft.completionGoalConfirmed}
                  aria-describedby={`runner-goal-help${errors.completionGoal ? " runner-goal-error" : ""}`}
                  onChange={(event) =>
                    update("completionGoalConfirmed", event.target.checked)
                  }
                />
                Complete my first marathon feeling prepared and in control
              </label>
              {errors.completionGoal && (
                <p id="runner-goal-error" className="onboarding-field-error">
                  {errors.completionGoal}
                </p>
              )}
            </fieldset>
            </>}
          </div>

          <footer className="onboarding-actions">
            <p>{restart ? "Your logged runs, imports, shoes and account stay with you." : "Saving progress does not generate or activate a training plan."}</p>
            <div>
              <button
                type="button"
                className="onboarding-secondary-action"
                disabled={isSaving}
                onClick={restart ? requestClose : () => void save(false)}
              >
                {restart ? "Cancel" : isSaving ? "Saving…" : "Save progress"}
              </button>
              <button type="submit" disabled={isSaving}>
                {restart ? "Continue to Training Check" : isSaving
                  ? "Saving…"
                  : wasComplete
                    ? "Save changes"
                    : "Complete setup"}
              </button>
            </div>
          </footer>
        </form>
      </div>
    </section>
  );
}
