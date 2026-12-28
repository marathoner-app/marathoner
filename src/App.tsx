import { recordStartupMilestone } from "./services/startupTiming";
import MarathonResultSummary from "./components/MarathonResultSummary";
import { workoutPurpose, workoutPurposeAvailable, type ExplainWorkout } from "./domain/guidance/workoutPurpose";
import type { ClosedBetaGuidanceResult } from "./domain/guidance/closedBetaGuidance";
import { isTestFlightRunnerAccount } from "./domain/training/testFlightRunnerAccounts";
import { useCalendarClock } from "./training/useCalendarClock";
import {
  lazy,
  Suspense,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import Title from "./components/Title";
import { dateOnlyInTimeZone } from "./domain/training/dates";
import type { PlannedWorkout } from "./domain/training";
import Calendar from "./components/Calendar";
import PublicLandingPage from "./components/PublicLandingPage";
import NativeSignedOutEntry from "./components/NativeSignedOutEntry";
import ShoeTracker from "./components/ShoeTracker";
import type { ShoeTrackerInitialFocusTarget } from "./components/ShoeTracker";
import Analyze from "./components/Analyze";
import { useAuth } from "./auth/useAuth";
import TrainingDataProvider from "./training/TrainingDataProvider";
import type { WeekUpdate } from "./training/usePublishedWeek";
import { useTrainingData } from "./training/useTrainingData";
import useDelayedStaleNotice from "./training/useDelayedStaleNotice";
import useDelayedTrainingStartupNotice from "./training/useDelayedTrainingStartupNotice";
import { clearBrowserPendingRunSave } from "./training/pendingRunSave";
import RecommendationEvidenceProvider from "./recommendations/RecommendationEvidenceProvider";
import RunnerOnboarding from "./onboarding/RunnerOnboarding";
import { isRunnerProfileOnboardingComplete } from "./onboarding/runnerProfileDraft";
import {
  AccountDeletionDialog,
  AccountDeletionReceipt,
} from "./components/AccountDeletion";
import type { AccountDeletionRequestAcceptedResult } from "./domain/materialCommands/contract";
import {
  createUserId,
  selectNextPlannedWorkout,
  selectUpcomingOptionalRuns,
  type GeneratedPlanEntityProjection,
  type GeneratedPlanResultV1,
  type UserId,
} from "./domain/training";
import StartingWeekFit from "./components/StartingWeekFit";
import NextWorkoutSummary from "./components/NextWorkoutSummary";
import RecommendationDecisionSurface from "./components/RecommendationDecisionSurface";
import ClosedBetaAdaptationSurface from "./components/ClosedBetaAdaptationSurface";
import TrainingSectionNavigation from "./components/TrainingSectionNavigation";
import SignedInAppHeader from "./components/SignedInAppHeader";
import {
  AnalyzeDashboardDiscardDialog,
  AnalyzeDashboardHeaderControls,
} from "./components/AnalyzeDashboardEditorChrome";
import {
  useAnalyzeDashboardEditor,
  type AnalyzeDashboardEditorController,
} from "./components/useAnalyzeDashboardEditor";
import TrainingStartupStatus from "./components/TrainingStartupStatus";
import SignedInStartupScreen from "./components/SignedInStartupScreen";
import {
  trainingSections,
  type TrainingSection,
} from "./components/trainingSections";
import { runnerReviewPath } from "./components/runnerTrainingCheckRoute";
import { foundingBeta, pairedTestFlight } from "./training/runnerBuild";
import { resolvePlanSurfaceData } from "./training/planSurfaceData";
import {
  createHealthKitAccountScope,
  resumeHealthKitImportMonitoring,
  stopHealthKitImportMonitoring,
} from "./services/healthKitImport";
import { selectedFirebaseEnvironment } from "./selectedFirebaseEnvironment";
import ClosedBetaMethodologyConsentGate from "./components/ClosedBetaMethodologyConsentGate";
import { getClosedBetaProvisionalMethodologyManifest } from "./domain/methodology/closedBetaProvisionalMethodologyRegistry";
import { getSignedOutSurface } from "./services/appRuntime";

const publicSupportEmail = "kevin@marathonerapp.com";
// Keep these guards statically eliminable in the split application bundle.
const internalRehearsal = import.meta.env.MODE === "internal-plan-rehearsal";
const BetaRunCommandRehearsal = import.meta.env.MODE === "ios-development"
  ? lazy(() => import("./components/BetaRunCommandRehearsalLive"))
  : null;
const InternalPlanProposalRehearsal =
  internalRehearsal
    ? lazy(() => import("./components/InternalPlanProposalRehearsalLive"))
    : null;

const RunnerTrainingWeeks =
  foundingBeta || pairedTestFlight || internalRehearsal
    ? lazy(() => import("./components/RunnerTrainingWeeks"))
    : null;
const PlanRestart = foundingBeta ? lazy(() => import("./components/PlanRestart")) : null;
const RunnerHomeTrainingCheck = RunnerTrainingWeeks ? lazy(() => import("./components/RunnerHomeTrainingCheck")) : null;
const RunnerPathwayEntry =
  foundingBeta || internalRehearsal
    ? lazy(() => import("./components/RunnerPathwayEntry"))
    : pairedTestFlight ? lazy(() => import("./components/TestFlightRunnerEntry")) : null;
const InternalSessionPlanNotice =
  internalRehearsal
    ? lazy(() => import("./components/InternalSessionPlanNotice"))
    : null;
const InternalSessionTodayComparison =
  internalRehearsal
    ? lazy(() => import("./components/InternalSessionTodayComparison"))
    : null;
const PlanProposalBuilder =
  (import.meta.env.VITE_FIREBASE_ENVIRONMENT === "development" &&
    import.meta.env.VITE_PROVISIONAL_PLAN_DOGFOOD === "true") ||
  (import.meta.env.VITE_FIREBASE_ENVIRONMENT === "beta" &&
    import.meta.env.VITE_CLOSED_BETA_PROVISIONAL_METHODOLOGY === "true")
    ? lazy(() => import("./components/PlanProposalBuilderLive"))
    : null;
const InternalAdaptationDogfood =
  import.meta.env.VITE_FIREBASE_ENVIRONMENT === "development" &&
  import.meta.env.VITE_PROVISIONAL_PLAN_DOGFOOD === "true"
  ? lazy(() => import("./components/InternalAdaptationDogfoodLive"))
  : null;
const ClosedBetaGuidanceSurface = lazy(
  () => import("./components/ClosedBetaGuidanceSurface"),
);

async function clearInternalPlanRehearsalSession(): Promise<void> {
  if (InternalPlanProposalRehearsal === null) return;

  const rehearsalSession = await import(
    "./components/internalPlanRehearsalSession"
  );
  rehearsalSession.clearInternalPlanRehearsalSession();
}

const sections = trainingSections;

type Section = TrainingSection;

type PendingAnalyzeExit =
  | { readonly destination: "home" }
  | {
      readonly destination: "section";
      readonly section: Section;
      readonly initialFocusTarget: ShoeTrackerInitialFocusTarget | null;
    }
  | { readonly destination: "logout" };

function App() {
  const auth = useAuth();
  useEffect(() => {
    if (auth.status !== "signedIn") return;
    // Fetch only code during the consent round trip. Subscriptions and guidance
    // calls still start behind the consent gate with the current account.
    void Promise.all([
      import("./persistence/firestore"),
      import("./services/firebaseCompletedRunCommandClient"),
      import("./components/ClosedBetaGuidanceSurface"),
    ]).catch(() => undefined);
  }, [auth.status]);
  const signedOutSurface = getSignedOutSurface();
  const logout = auth.logout;
  const signedInUserId = auth.status === "signedIn" ? auth.user.uid : null;
  const healthKitAccountScope = useMemo(
    () =>
      signedInUserId === null
        ? null
        : createHealthKitAccountScope(
            selectedFirebaseEnvironment.config.projectId,
            signedInUserId,
          ),
    [signedInUserId],
  );
  const [activeSection, setActiveSection] = useState<Section | null>(null);
  const analyzeDashboardEditor = useAnalyzeDashboardEditor(signedInUserId);
  const [pendingAnalyzeExit, setPendingAnalyzeExit] =
    useState<PendingAnalyzeExit | null>(null);
  const [trackInitialFocusTarget, setTrackInitialFocusTarget] =
    useState<ShoeTrackerInitialFocusTarget | null>(null);
  const [logoutPending, setLogoutPending] = useState(false);
  const [logoutError, setLogoutError] = useState<string | null>(null);
  const [accountSettingsOpen, setAccountSettingsOpen] = useState(false);
  const [unresolvedDeletionCommandId, setUnresolvedDeletionCommandId] =
    useState<string | null>(null);
  const [deletionReceipt, setDeletionReceipt] =
    useState<AccountDeletionRequestAcceptedResult | null>(null);
  const [deletionSignOutError, setDeletionSignOutError] = useState<string | null>(
    null,
  );
  const [deletionSignOutAttempt, setDeletionSignOutAttempt] = useState(0);
  const homeTriggerRef = useRef<HTMLButtonElement | null>(null);
  const restoreHomeFocus = useRef(false);
  const accountSettingsTriggerRef = useRef<HTMLButtonElement | null>(null);
  const restoreAccountSettingsFocus = useRef(false);
  const lastSignedInUserId = useRef<string | null>(null);
  useEffect(() => {
    if (!activeSection && restoreHomeFocus.current) {
      homeTriggerRef.current?.focus();
      restoreHomeFocus.current = false;
    }
  }, [activeSection]);

  useEffect(() => {
    if (auth.status !== "signedIn") {
      setActiveSection(null);
      setTrackInitialFocusTarget(null);
      setLogoutPending(false);
      setLogoutError(null);
      setAccountSettingsOpen(false);
      setPendingAnalyzeExit(null);
      if (deletionReceipt === null) setUnresolvedDeletionCommandId(null);
    }
  }, [auth.status, deletionReceipt]);

  useEffect(() => {
    if (
      lastSignedInUserId.current !== null &&
      lastSignedInUserId.current !== signedInUserId
    ) {
      void clearInternalPlanRehearsalSession();
      clearBrowserPendingRunSave();
    }
    lastSignedInUserId.current = signedInUserId;
  }, [signedInUserId]);

  useEffect(() => {
    if (healthKitAccountScope === null) return;
    void resumeHealthKitImportMonitoring(healthKitAccountScope).catch(
      () => undefined,
    );
    return () => {
      void stopHealthKitImportMonitoring(healthKitAccountScope);
    };
  }, [healthKitAccountScope]);

  useEffect(() => {
    if (!logoutPending || deletionReceipt !== null) return;

    let attemptIsCurrent = true;

    void logout().catch(() => {
      if (!attemptIsCurrent) return;

      setLogoutPending(false);
      setLogoutError("We couldn't log you out. Please try again.");
    });

    return () => {
      attemptIsCurrent = false;
    };
  }, [deletionReceipt, logout, logoutPending]);

  useEffect(() => {
    if (
      !accountSettingsOpen &&
      restoreAccountSettingsFocus.current &&
      deletionReceipt === null
    ) {
      accountSettingsTriggerRef.current?.focus();
      restoreAccountSettingsFocus.current = false;
    }
  }, [accountSettingsOpen, deletionReceipt]);

  useEffect(() => {
    if (deletionReceipt === null || auth.status !== "signedIn") return;

    let active = true;
    setDeletionSignOutError(null);
    void clearInternalPlanRehearsalSession();
    clearBrowserPendingRunSave();
    void auth.logout().catch(() => {
      if (active) {
        setDeletionSignOutError(
          "Your deletion request was accepted, but this device could not finish signing out. Your training data remains hidden; try signing out again.",
        );
      }
    });

    return () => {
      active = false;
    };
  }, [auth, deletionReceipt, deletionSignOutAttempt]);

  const performOpenSection = (
    section: Section,
    initialFocusTarget: ShoeTrackerInitialFocusTarget | null = null,
  ) => {
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
    setTrackInitialFocusTarget(
      section === "track" ? initialFocusTarget : null,
    );
    setActiveSection(section);
  };

  const closeSection = () => {
    setActiveSection(null);
    setTrackInitialFocusTarget(null);
  };

  const performSelectHome = () => {
    if (activeSection !== null) {
      restoreHomeFocus.current = true;
    }
    closeSection();
  };

  const performLogout = () => {
    setLogoutError(null);
    void clearInternalPlanRehearsalSession();
    clearBrowserPendingRunSave();
    setLogoutPending(true);
  };

  const requestAnalyzeExit = (exit: PendingAnalyzeExit): boolean => {
    if (activeSection !== "analyze" || !analyzeDashboardEditor.isEditing) {
      return false;
    }
    if (analyzeDashboardEditor.isDirty) {
      setPendingAnalyzeExit(exit);
      return true;
    }
    analyzeDashboardEditor.cancelEditing();
    return false;
  };

  const openSection = (
    section: Section,
    initialFocusTarget: ShoeTrackerInitialFocusTarget | null = null,
  ) => {
    if (
      section !== "analyze" &&
      requestAnalyzeExit({
        destination: "section",
        section,
        initialFocusTarget,
      })
    ) {
      return;
    }
    performOpenSection(section, initialFocusTarget);
  };

  const selectHome = () => {
    if (requestAnalyzeExit({ destination: "home" })) return;
    performSelectHome();
  };

  const handleLogout = () => {
    if (requestAnalyzeExit({ destination: "logout" })) return;
    performLogout();
  };

  const discardAnalyzeChangesAndExit = () => {
    const exit = pendingAnalyzeExit;
    setPendingAnalyzeExit(null);
    analyzeDashboardEditor.cancelEditing();
    if (exit === null) return;
    if (exit.destination === "home") {
      performSelectHome();
    } else if (exit.destination === "section") {
      performOpenSection(exit.section, exit.initialFocusTarget);
    } else {
      performLogout();
    }
  };

  const activeSectionDetails = sections.find(({ id }) => id === activeSection);

  const closeAccountSettings = () => {
    restoreAccountSettingsFocus.current = true;
    setAccountSettingsOpen(false);
  };

  const acceptDeletion = (receipt: AccountDeletionRequestAcceptedResult) => {
    restoreAccountSettingsFocus.current = false;
    setAccountSettingsOpen(false);
    setDeletionReceipt(receipt);
  };

  const signedInChrome =
    auth.status === "signedIn" ? (
      <>
        <SignedInAppHeader
          email={auth.user.email}
          accountSettingsTriggerRef={accountSettingsTriggerRef}
          contextualActions={
            activeSection === "analyze" ? (
              <AnalyzeDashboardHeaderControls editor={analyzeDashboardEditor} />
            ) : null
          }
          onOpenAccountSettings={() => setAccountSettingsOpen(true)}
          onLogout={handleLogout}
        />
        {logoutError && (
          <p className="auth-message auth-error session-auth-error" role="alert">
            {logoutError}
          </p>
        )}
        {!activeSection && (
          <div className="training-page-header signed-in-home-heading">
            <h1 className="title">Home</h1>
          </div>
        )}
      </>
    ) : null;

  return (
    <main
      className={`main${auth.status === "signedOut" ? " public-entry" : ""}${
        auth.status === "signedIn" && activeSection === null
          ? " signed-in-home"
          : ""
      }`}
    >
      {deletionReceipt && (
        <AccountDeletionReceipt
          receipt={deletionReceipt}
          supportEmail={publicSupportEmail}
          signedOut={auth.status === "signedOut"}
          signOutError={deletionSignOutError}
          onRetrySignOut={() =>
            setDeletionSignOutAttempt((attempt) => attempt + 1)
          }
          onDone={() => setDeletionReceipt(null)}
        />
      )}

      {!deletionReceipt && auth.status === "loading" && (
        <SignedInStartupScreen />
      )}

      {!deletionReceipt && auth.status === "error" && (
        <>
          <Title />
          <div className="startup-error" role="alert">
            <p>{auth.message}</p>
            <button type="button" onClick={auth.retrySession}>
              Try again
            </button>
          </div>
        </>
      )}

      {!deletionReceipt && logoutPending && (
        <>
          <Title />
          <p className="auth-message" role="status">
            Signing out...
          </p>
        </>
      )}

      {!deletionReceipt &&
        !logoutPending &&
        auth.status === "signedOut" &&
        !activeSection && (
          signedOutSurface === "native-ios" ? (
            <NativeSignedOutEntry
              supportEmail={publicSupportEmail}
              statusNotice={auth.notice}
            />
          ) : (
            <PublicLandingPage
              supportEmail={publicSupportEmail}
              statusNotice={auth.notice}
            />
          )
        )}

      {!deletionReceipt && !logoutPending && auth.status === "signedIn" && (
        <ClosedBetaMethodologyConsentGate
          ownerId={auth.user.uid}
          chrome={signedInChrome}
        >
          <TrainingDataProvider key={auth.user.uid} userId={auth.user.uid}>
            <RecommendationEvidenceProvider
              ownerId={createUserId(auth.user.uid)}
            >
              <AuthenticatedExperience
                ownerId={createUserId(auth.user.uid)}
                activeSection={activeSection}
                activeSectionDetails={activeSectionDetails}
                trackInitialFocusTarget={trackInitialFocusTarget}
                analyzeDashboardEditor={analyzeDashboardEditor}
                chrome={signedInChrome}
                onOpenSection={openSection}
                onSelectHome={selectHome}
                onRegisterHomeTrigger={(element) => {
                  homeTriggerRef.current = element;
                }}
              />
            </RecommendationEvidenceProvider>
          </TrainingDataProvider>
        </ClosedBetaMethodologyConsentGate>
      )}

      {!deletionReceipt &&
        !logoutPending &&
        auth.status === "signedIn" &&
        healthKitAccountScope !== null &&
        accountSettingsOpen && (
          <AccountDeletionDialog
            accountScope={auth.user.uid}
            healthKitAccountScope={healthKitAccountScope}
            email={auth.user.email}
            supportEmail={publicSupportEmail}
            unresolvedCommandId={unresolvedDeletionCommandId}
            onAccepted={acceptDeletion}
            onClose={closeAccountSettings}
            onReviewImport={(outings, index) => {
              const { date } = outings[index];
              setAccountSettingsOpen(false);
              openSection("track", { kind: "history", date, outings, index });
            }}
            onUnresolvedCommandChange={setUnresolvedDeletionCommandId}
          />
        )}

      {pendingAnalyzeExit && (
        <AnalyzeDashboardDiscardDialog
          onKeepEditing={() => setPendingAnalyzeExit(null)}
          onDiscard={discardAnalyzeChangesAndExit}
        />
      )}
    </main>
  );
}

type AuthenticatedExperienceProps = {
  ownerId: UserId;
  activeSection: Section | null;
  activeSectionDetails: (typeof sections)[number] | undefined;
  trackInitialFocusTarget: ShoeTrackerInitialFocusTarget | null;
  analyzeDashboardEditor: AnalyzeDashboardEditorController;
  chrome: ReactNode;
  onOpenSection: (
    section: Section,
    initialFocusTarget?: ShoeTrackerInitialFocusTarget | null,
  ) => void;
  onSelectHome: () => void;
  onRegisterHomeTrigger: (element: HTMLButtonElement | null) => void;
};

function AuthenticatedExperience(props: AuthenticatedExperienceProps) {
  if (!RunnerTrainingWeeks || (pairedTestFlight && !isTestFlightRunnerAccount(props.ownerId))) return <TrainingScreens {...props} />;
  return <Suspense fallback={<SignedInStartupScreen />}>
    <RunnerTrainingWeeks key={props.ownerId} ownerId={props.ownerId} surface={props.activeSection === "plan" ? "plan" : "home"}>
      {(panel, weekUpdate, fiveDayReviewAvailable, receipt) => <TrainingScreens receipt={receipt} fiveDayReviewAvailable={fiveDayReviewAvailable} {...props} fiveDayWeek={panel} weekUpdate={weekUpdate} />}
    </RunnerTrainingWeeks>
  </Suspense>;
}

function TrainingScreens({
  fiveDayWeek,
  fiveDayReviewAvailable,
  receipt,
  weekUpdate = null,
  ownerId,
  activeSection,
  activeSectionDetails,
  trackInitialFocusTarget,
  analyzeDashboardEditor,
  chrome,
  onOpenSection,
  onSelectHome,
  onRegisterHomeTrigger,
}: AuthenticatedExperienceProps & { fiveDayWeek?: ReactNode; fiveDayReviewAvailable?: boolean; weekUpdate?: WeekUpdate; receipt?: string }) {
  const training = useTrainingData();
  const closedBetaMethodologyManifest =
    getClosedBetaProvisionalMethodologyManifest();
  const [isOnboardingOpen, setIsOnboardingOpen] = useState(false);
  const [onboardingDeferred, setOnboardingDeferred] = useState(false);
  const [requestedWorkout, setRequestedWorkout] = useState<PlannedWorkout | null>(null);
  useEffect(() => {
    if (activeSection !== "plan") setRequestedWorkout(null);
  }, [activeSection]);
  const [firstWeekRequested, setFirstWeekRequested] = useState(false);
  const [sessionDraftPlan, setSessionDraftPlan] =
    useState<GeneratedPlanResultV1 | null>(null);
  const [sessionPlanProjection, setSessionPlanProjection] =
    useState<GeneratedPlanEntityProjection | null>(null);
  const [isSessionAdaptationActive, setIsSessionAdaptationActive] =
    useState(false);
  const runnerProfileOpeningTriggerRef = useRef<HTMLElement | null>(null);
  const runnerProfileTriggerRef = useRef<HTMLButtonElement>(null);
  const restoreRunnerProfileFocus = useRef(false);
  const pathwayEnabled = RunnerPathwayEntry !== null && (!pairedTestFlight || isTestFlightRunnerAccount(ownerId));
  const onboardingComplete = isRunnerProfileOnboardingComplete(training.profile, pathwayEnabled);
  const synchronizedActivePlan = useMemo(
    () => training.plans.find((plan) => plan.status === "active") ?? null,
    [training.plans],
  );
  const baseWeekActive = pathwayEnabled && synchronizedActivePlan !== null &&
    training.workouts.some(workout => workout.planId === synchronizedActivePlan.id && workout.phase === "base_building");
  const planSurfaceData = useMemo(
    () =>
      resolvePlanSurfaceData({
        sessionProjection: sessionPlanProjection,
        synchronizedPlan: synchronizedActivePlan,
        synchronizedWorkouts: training.workouts,
      }),
    [sessionPlanProjection, synchronizedActivePlan, training.workouts],
  );
  const calendarNow = useCalendarClock(training.profile?.timeZone);
  const nextWorkout = useMemo(
    () =>
      training.profile === null
        ? null
        : selectNextPlannedWorkout(
            planSurfaceData.activePlan,
            planSurfaceData.workouts,
            training.profile.timeZone, calendarNow,
          ),
    [planSurfaceData, training.profile, calendarNow],
  );
  const unmatchedStart = foundingBeta && onboardingComplete && training.profile && !training.profile.targetRace &&
    !planSurfaceData.activePlan &&
    !runnerReviewPath(training.profile, null, false, false, false, true, true);
  const latestRun = useMemo(
    () =>
      [...training.runs].sort((left, right) =>
        right.startedAt.localeCompare(left.startedAt),
      )[0] ?? null,
    [training.runs],
  );
  const guidanceTriggerCodes = useMemo(() => {
    const triggers: string[] = [];
    if (planSurfaceData.activePlan !== null) {
      triggers.push("PLAN-REVIEWED-LIMITATIONS", "TRAINING-WEEK-STARTED-SLEEP");
    }
    if (nextWorkout?.kind === "run" && nextWorkout.purpose === "easy") {
      triggers.push("EASY-WORKOUT-UPCOMING");
    }
    if (
      nextWorkout !== null &&
      nextWorkout.kind !== "rest" &&
      nextWorkout.targetDistance !== undefined &&
      nextWorkout.targetDistance >= 12_000
    ) {
      triggers.push(
        "LONG-WORKOUT-UPCOMING-FUELING",
        "LONG-WORKOUT-UPCOMING-HYDRATION",
      );
    }
    if (training.shoes.some(({ status }) => status === "active")) {
      triggers.push("SHOE-TRACKING-STARTED");
    }
    if (training.runs.length >= 3) {
      triggers.push("COMPLETED-RUN-PATTERN-RECORDED");
    }
    return triggers;
  }, [nextWorkout, planSurfaceData.activePlan, training.runs.length, training.shoes]);
  const hasReadableTraining =
    training.status === "current" || training.status === "stale";
  const hasSynchronizationError = training.error !== null;
  const pendingSourceKey = training.pendingSources.join(",");
  const startupDelayElapsed = useDelayedTrainingStartupNotice(
    training.pendingSources.length > 0,
    pendingSourceKey,
  );
  const calendarDelayed = useDelayedTrainingStartupNotice(
    weekUpdate === "saved" && hasReadableTraining && !hasSynchronizationError,
    ownerId,
  );
  const runsReady = !training.pendingSources.includes("runs");
  const shoesReady = !training.pendingSources.includes("shoes");
  const secondaryTrainingReady = runsReady && shoesReady;
  const [guidanceResolved, setGuidanceResolved] = useState(
    closedBetaMethodologyManifest === null,
  );
  const [guidanceResult, setGuidanceResult] = useState<ClosedBetaGuidanceResult | null>(null);
  const explainWorkout: ExplainWorkout | undefined =
    training.status === "current" && secondaryTrainingReady && onboardingComplete &&
    !sessionPlanProjection && !weekUpdate && !latestRun?.unusualPain &&
    workoutPurposeAvailable(closedBetaMethodologyManifest, guidanceResult)
      ? workout => workoutPurpose(planSurfaceData.activePlan, planSurfaceData.workouts, workout)
      : undefined;
  const [guidanceRetryToken, setGuidanceRetryToken] = useState(0);
  const [initialStartupComplete, setInitialStartupComplete] = useState(false);
  const initialHomeSnapshotReady =
    hasReadableTraining && training.pendingSources.length === 0;
  const guidanceRequiredForStartup =
    onboardingComplete && closedBetaMethodologyManifest !== null;
  const initialExperienceReady =
    initialHomeSnapshotReady &&
    (!guidanceRequiredForStartup || guidanceResolved);
  const experienceReady = initialStartupComplete || initialExperienceReady;
  const guidanceStartupDelayed = useDelayedTrainingStartupNotice(
    initialHomeSnapshotReady &&
      guidanceRequiredForStartup &&
      !guidanceResolved,
    `${ownerId}:${guidanceTriggerCodes.join(",")}`,
  );
  const hasOtherStaleReason =
    training.status === "stale" &&
    !hasSynchronizationError &&
    training.staleReasons.some(
      (reason) =>
        reason !== "pending_writes" &&
        !(reason === "feature_incomplete" && training.pendingSources.length > 0),
    );
  const showSynchronizationNotice = useDelayedStaleNotice(hasOtherStaleReason);
  const showOnboarding =
    hasReadableTraining &&
    (isOnboardingOpen || (!onboardingComplete && !onboardingDeferred));
  const showExistingHomeBehindOnboarding =
    !showOnboarding || onboardingComplete;
  const navigationPending = !hasReadableTraining;
  const showNavigation = navigationPending || onboardingComplete;

  const closeOnboarding = () => {
    restoreRunnerProfileFocus.current = true;
    setIsOnboardingOpen(false);
    setOnboardingDeferred(true);
  };

  const editRunnerProfile = (trigger?: HTMLElement) => {
    runnerProfileOpeningTriggerRef.current =
      trigger ??
      (document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null);
    setFirstWeekRequested(false);
    setOnboardingDeferred(false);
    setIsOnboardingOpen(true);
  };

  useEffect(() => {
    if (showOnboarding || !restoreRunnerProfileFocus.current) return;

    (
      runnerProfileOpeningTriggerRef.current ?? runnerProfileTriggerRef.current
    )?.focus();
    runnerProfileOpeningTriggerRef.current = null;
    restoreRunnerProfileFocus.current = false;
  }, [showOnboarding]);

  useEffect(() => {
    if (InternalPlanProposalRehearsal === null) return;

    setSessionDraftPlan(null);
    setSessionPlanProjection(null);
    setIsSessionAdaptationActive(false);
  }, [training.profile?.updatedAt]);

  useEffect(() => {
    if (initialExperienceReady && !initialStartupComplete) {
      recordStartupMilestone("experience");
      setInitialStartupComplete(true);
    }
  }, [initialExperienceReady, initialStartupComplete]);

  const normalTrainingCheck = <>
          {runsReady &&
            InternalAdaptationDogfood === null &&
            closedBetaMethodologyManifest === null && (
            <RecommendationDecisionSurface />
          )}
          {runsReady &&
            InternalAdaptationDogfood === null &&
            closedBetaMethodologyManifest !== null && (
              <ClosedBetaAdaptationSurface
                manifest={closedBetaMethodologyManifest}
                review={{ unit: training.profile?.preferredDistanceUnit ?? "mile", update: training.updateRun, disabled: !training.canWrite }}
                activePlanState={training.activePlanState}
                workouts={training.workouts}
                runs={training.runs}
              />
            )}
          {runsReady && InternalAdaptationDogfood && onboardingComplete && (
            <Suspense
              fallback={
                <div className="training-home-status" role="status">
                  <p>Loading the internal training check...</p>
                </div>
              }
            >
              <InternalAdaptationDogfood
                activePlanState={training.activePlanState}
                workouts={training.workouts}
                runs={training.runs}
              />
            </Suspense>
          )}
  </>;
  const runnerProfileEntry = !activeSection && hasReadableTraining && showExistingHomeBehindOnboarding ? (
    <div
      key="runner-profile"
      className={`runner-profile-entry${onboardingComplete ? " runner-profile-entry--complete" : ""}`}
    >
      <h2>Runner profile</h2>
      <p>
        {onboardingComplete
          ? "Your first-marathon starting point is saved."
          : "Your saved progress is safe; finish setup before a plan can be evaluated."}
      </p>
      <button
        ref={runnerProfileTriggerRef}
        type="button"
        disabled={!training.canWrite}
        onClick={(event) => editRunnerProfile(event.currentTarget)}
      >
        {onboardingComplete ? "Edit runner profile" : "Resume runner setup"}
      </button>
    </div>
  ) : null;

  const reviewFirst = foundingBeta && !weekUpdate && planSurfaceData.activePlan !== null && !nextWorkout;
  const overview = !activeSection && (weekUpdate || (hasReadableTraining && showExistingHomeBehindOnboarding)) && (
    <div className="home-training-overview">
    {InternalSessionPlanNotice && sessionPlanProjection && (
      <Suspense fallback={null}>
        <InternalSessionPlanNotice
          surface="home"
          isAdapted={isSessionAdaptationActive}
        />
      </Suspense>
    )}
    {receipt && <p role="status">{receipt}</p>}
    {planSurfaceData.activePlan?.raceOutcome
      ? <MarathonResultSummary plan={planSurfaceData.activePlan} openPlan={() => {
          setRequestedWorkout(null);
          onOpenSection("plan");
        }} />
      : unmatchedStart && !weekUpdate ? <section className="next-workout-summary empty">
      <h2>Your starting point is saved</h2>
      <p>Compare your available days with the starting schedule in Plan.</p>
      <button type="button" onClick={() => onOpenSection("plan")}>Compare schedule</button>
    </section> : <NextWorkoutSummary
      explainWorkout={explainWorkout}
      weekUpdate={weekUpdate}
      onRefreshCalendar={calendarDelayed ? () => void training.reload() : undefined}
      plan={planSurfaceData.activePlan}
      workout={nextWorkout}
      optionalRuns={training.profile ? selectUpcomingOptionalRuns(
        planSurfaceData.activePlan, planSurfaceData.workouts, training.profile.timeZone, calendarNow,
      ) : []}
      distanceUnit={training.profile?.preferredDistanceUnit ?? "mile"}
      onOpenPlan={() => {
        setRequestedWorkout(nextWorkout);
        onOpenSection("plan");
      }}
    />}
    </div>
  );

  return (
    <>
      {!experienceReady && (
        <SignedInStartupScreen
          delayed={startupDelayElapsed || guidanceStartupDelayed}
          onRetry={() => {
            void training.reload();
            setGuidanceRetryToken((token) => token + 1);
          }}
        />
      )}

      <div className="signed-in-experience" hidden={!experienceReady}>
        {chrome}

        {showOnboarding && (
          <RunnerOnboarding
            allowTrainingFirst={pathwayEnabled}
            profile={training.profile}
            onSave={training.saveProfile}
            onClose={closeOnboarding}
            onSetupComplete={() => setFirstWeekRequested(pathwayEnabled && !synchronizedActivePlan)}
          />
        )}

        {!activeSection && training.status === "loading" && (
          <TrainingStartupStatus
            pendingSources={training.pendingSources}
            delayed={startupDelayElapsed}
            hasReadableSnapshot={false}
            onRetry={() => void training.reload()}
          />
        )}

      {!activeSection &&
        hasReadableTraining &&
        training.pendingSources.length > 0 && (
          <TrainingStartupStatus
            pendingSources={training.pendingSources}
            delayed={startupDelayElapsed}
            hasReadableSnapshot
            onRetry={() => void training.reload()}
          />
      )}

        {!activeSection && hasSynchronizationError && (
          <div className="training-home-status training-error" role="alert">
            <p>{training.error}</p>
            <button type="button" onClick={() => void training.reload()}>
              Try again
            </button>
          </div>
        )}

      {!activeSection && showSynchronizationNotice && (
        <div className="training-home-status training-stale" role="status">
          <p>
            Marathoner is reconnecting. You can review your training, and
            editing will resume automatically when the connection returns.
          </p>
        </div>
      )}

        {!onboardingComplete && runnerProfileEntry}

        {!reviewFirst && overview}

        {(initialHomeSnapshotReady || (initialStartupComplete && secondaryTrainingReady)) &&
          onboardingComplete &&
          closedBetaMethodologyManifest !== null && (
            <div
              className="home-training-support"
              hidden={
                activeSection !== null ||
                (showOnboarding && !onboardingComplete)
              }
            >
              <Suspense fallback={null}>
                <ClosedBetaGuidanceSurface
                  key={`${ownerId}:${guidanceRetryToken}`}
                  ownerId={ownerId}
                  activeTriggerCodes={guidanceTriggerCodes}
                  safetyState={
                    latestRun?.unusualPain === true
                      ? "reported"
                      : "none_reported"
                  }
                  otherConcerningOrPersistentSymptoms={
                    latestRun?.unusualPain === true
                  }
                  onResult={setGuidanceResult}
                  onResolvedChange={setGuidanceResolved}
                />
              </Suspense>
            </div>
          )}

        {!activeSection && hasReadableTraining && showExistingHomeBehindOnboarding && (
          <div className="home-training-support">
          {runsReady &&
            InternalSessionTodayComparison &&
            sessionPlanProjection &&
            training.profile && (
              <Suspense fallback={null}>
                <InternalSessionTodayComparison
                  projection={sessionPlanProjection}
                  runs={training.runs}
                  distanceUnit={training.profile.preferredDistanceUnit}
                  timeZone={training.profile.timeZone}
                  onOpenTrack={(runId) =>
                    onOpenSection(
                      "track",
                      runId === null
                        ? { kind: "log-run" }
                        : { kind: "review-run", runId },
                    )
                  }
                />
              </Suspense>
            )}
          {runsReady && weekUpdate !== "saved" && (pathwayEnabled && RunnerHomeTrainingCheck && onboardingComplete && !showOnboarding ? (
            <Suspense fallback={null}>
              <RunnerHomeTrainingCheck key={ownerId + training.activePlanState?.approvedAt} ownerId={ownerId} Entry={RunnerPathwayEntry}
                fiveDayWeek={fiveDayWeek} fiveDayReviewAvailable={Boolean(fiveDayReviewAvailable)} updating={weekUpdate === "saving"} manifest={closedBetaMethodologyManifest}
                startAfterSetup={firstWeekRequested ? () => setFirstWeekRequested(false) : undefined}
                fallback={normalTrainingCheck} />
            </Suspense>
          ) : normalTrainingCheck)}
          </div>
        )}

        {reviewFirst && overview}

        {showNavigation && (
          <TrainingSectionNavigation
            activeSection={activeSection}
            disabled={navigationPending}
            interactionLocked={showOnboarding}
            onSelectHome={onSelectHome}
            onRegisterHomeTrigger={onRegisterHomeTrigger}
            onSelect={onOpenSection}
          />
        )}


      {!activeSection && hasReadableTraining && showExistingHomeBehindOnboarding && (
        <>
          {runsReady && BetaRunCommandRehearsal && (
            <Suspense
              fallback={
                <div className="training-home-status" role="status">
                  <p>Loading the owner command rehearsal...</p>
                </div>
              }
            >
              <BetaRunCommandRehearsal
                completedRunIds={training.runs.map(({ id }) => id)}
              />
            </Suspense>
          )}
        </>
      )}

        {onboardingComplete && runnerProfileEntry}

        {activeSection && activeSectionDetails && (
          <section
            id={`${activeSection}-panel`}
            className={`section-panel section-panel--${activeSection}`}
            aria-label={activeSectionDetails.title}
          >
            <SectionContent
              requestedWorkout={requestedWorkout}
              explainWorkout={explainWorkout}
              fiveDayWeek={fiveDayWeek}
              section={activeSection}
              showSynchronizationNotice={showSynchronizationNotice}
              sessionPlanProjection={sessionPlanProjection}
              isSessionAdaptationActive={isSessionAdaptationActive}
              trackInitialFocusTarget={trackInitialFocusTarget}
              analyzeDashboardEditor={analyzeDashboardEditor}
              startupDelayElapsed={startupDelayElapsed}
              onStartWeek={foundingBeta && training.profile && onboardingComplete &&
                runnerReviewPath(training.profile, null, false, false, false, true, true)
                ? () => { setFirstWeekRequested(true); onSelectHome(); } : undefined}
              onEditRunnerProfile={editRunnerProfile}
            />
          {activeSection === "plan" && runsReady && InternalPlanProposalRehearsal && (
            <details><summary>Development plan rehearsals</summary>
            {RunnerHomeTrainingCheck && RunnerPathwayEntry && <Suspense fallback={null}>
              <RunnerPathwayEntry
                ownerId={ownerId}
                entryPoint="setup"
                profile={training.profile}
                activePlanId={synchronizedActivePlan?.id ?? null}
                baseWeekActive={baseWeekActive}
                timeZone={training.profile?.timeZone}
              />
              <RunnerHomeTrainingCheck practiceOnly ownerId={ownerId} Entry={RunnerPathwayEntry}
                fiveDayWeek={null} fiveDayReviewAvailable={false} updating={false} manifest={null} fallback={null} />
            </Suspense>}
            <Suspense
              fallback={
                <div className="training-home-status" role="status">
                  <p>Loading the internal plan rehearsal...</p>
                </div>
              }
            >
              <InternalPlanProposalRehearsal
                key={training.profile?.updatedAt ?? "no-profile"}
                ownerId={ownerId}
                profile={training.profile}
                activePlanState={training.activePlanState}
                plans={training.plans}
                workouts={training.workouts}
                runs={training.runs}
                sessionDraftPlan={sessionDraftPlan}
                onSessionDraftPlanChange={setSessionDraftPlan}
                onSessionPlanProjectionChange={setSessionPlanProjection}
                onSessionAdaptationStateChange={
                  setIsSessionAdaptationActive
                }
              />
            </Suspense>
            </details>
          )}
          </section>
        )}
      </div>
    </>
  );
}

type SectionContentProps = {
  requestedWorkout: PlannedWorkout | null;
  explainWorkout?: ExplainWorkout;
  fiveDayWeek?: ReactNode;
  section: Section;
  showSynchronizationNotice: boolean;
  sessionPlanProjection: GeneratedPlanEntityProjection | null;
  isSessionAdaptationActive: boolean;
  trackInitialFocusTarget: ShoeTrackerInitialFocusTarget | null;
  analyzeDashboardEditor: AnalyzeDashboardEditorController;
  startupDelayElapsed: boolean;
  onStartWeek?: () => void;
  onEditRunnerProfile: () => void;
};

function SectionContent({
  requestedWorkout,
  explainWorkout,
  fiveDayWeek,
  section,
  showSynchronizationNotice,
  sessionPlanProjection,
  isSessionAdaptationActive,
  trackInitialFocusTarget,
  analyzeDashboardEditor,
  startupDelayElapsed,
  onEditRunnerProfile,
  onStartWeek,
}: SectionContentProps) {
  const training = useTrainingData();
  const hasReadableTraining =
    training.status === "current" || training.status === "stale";
  const hasSynchronizationError = training.error !== null;
  const runsReady = !training.pendingSources.includes("runs");
  const shoesReady = !training.pendingSources.includes("shoes");
  const sectionSourcesReady =
    section === "plan" || (runsReady && shoesReady);
  const synchronizedActivePlan =
    training.plans.find((plan) => plan.status === "active") ??
    training.plans.find((plan) => plan.status === "draft") ??
    training.plans.find((plan) => plan.status !== "archived") ??
    null;
  const planSurfaceData = resolvePlanSurfaceData({
    sessionProjection: sessionPlanProjection,
    synchronizedPlan: synchronizedActivePlan,
    synchronizedWorkouts: training.workouts,
  });
  const nextPlanWorkout =
    training.profile === null
      ? null
      : selectNextPlannedWorkout(
          planSurfaceData.activePlan,
          planSurfaceData.workouts,
          training.profile.timeZone,
        );
  return (
    <div
      className={`section-panel-content section-panel-content--${section}`}
    >
      {training.status === "loading" && (
        <TrainingStartupStatus
          className="training-status"
          pendingSources={training.pendingSources}
          delayed={startupDelayElapsed}
          hasReadableSnapshot={false}
          onRetry={() => void training.reload()}
        />
      )}
      {hasReadableTraining && !sectionSourcesReady && (
        <TrainingStartupStatus
          className="training-status"
          pendingSources={training.pendingSources}
          delayed={startupDelayElapsed}
          hasReadableSnapshot
          onRetry={() => void training.reload()}
        />
      )}
      {hasSynchronizationError && (
        <div className="training-error" role="alert">
          <p>{training.error}</p>
          <button type="button" onClick={() => void training.reload()}>
            Try again
          </button>
        </div>
      )}
      {showSynchronizationNotice && (
        <div className="training-stale" role="status">
          <p>
            Marathoner is reconnecting. You can review your training, and
            editing will resume automatically when the connection returns.
          </p>
        </div>
      )}
      {hasReadableTraining && section === "plan" && (
        <>
          {!foundingBeta && fiveDayWeek}
          {InternalSessionPlanNotice && sessionPlanProjection && (
            <Suspense fallback={null}>
              <InternalSessionPlanNotice
                surface="plan"
                isAdapted={isSessionAdaptationActive}
              />
            </Suspense>
          )}
          {planSurfaceData.activePlan === null && onStartWeek ? (
            <section className="first-base-week" aria-label="Your first training week">
              <h2>Your first training week</h2>
              <p>See how your recent running and available days fit together. You can review the dates before saving.</p>
              <button type="button" className="first-base-primary" onClick={onStartWeek} disabled={!training.canWrite}>
                Review my starting week
              </button>
            </section>
          ) : planSurfaceData.activePlan === null && foundingBeta && training.profile &&
              isRunnerProfileOnboardingComplete(training.profile, true) && !training.profile.targetRace ? (
            <StartingWeekFit profile={training.profile} onEdit={onEditRunnerProfile} />
          ) : planSurfaceData.activePlan === null && PlanProposalBuilder ? (
            <Suspense
              fallback={
                <p className="training-status" role="status">
                  Loading plan builder...
                </p>
              }
            >
              <PlanProposalBuilder
                key={training.profile?.updatedAt ?? "no-profile"}
                profile={training.profile}
                onEditProfile={onEditRunnerProfile}
                expectedActivePlanRevision={
                  training.activePlanState?.activePlanRevision ?? null
                }
                reloadTrainingData={training.reload}
                onApproved={() => undefined}
              />
            </Suspense>
          ) : (
            <>
            {planSurfaceData.activePlan?.raceOutcome && <MarathonResultSummary plan={planSurfaceData.activePlan} />}
            <Calendar
              planAction={PlanRestart && <Suspense fallback={null}><PlanRestart key={training.profile?.id} /></Suspense>}
              explainWorkout={explainWorkout}
              plan={planSurfaceData.activePlan}
              runs={training.runs}
              workouts={planSurfaceData.workouts}
              distanceUnit={training.profile?.preferredDistanceUnit ?? "mile"}
              today={training.profile ? dateOnlyInTimeZone(new Date(), training.profile.timeZone) : undefined}
              initialWorkout={requestedWorkout}
              initialDate={requestedWorkout?.scheduledDate ?? nextPlanWorkout?.scheduledDate ??
                (planSurfaceData.activePlan?.raceOutcome ? planSurfaceData.activePlan.targetRaceDate : undefined)}
            />
            </>
          )}
        </>
      )}
      {hasReadableTraining && sectionSourcesReady && section === "track" && (
        <fieldset className="training-read-only" disabled={!training.canWrite}>
          <ShoeTracker
            distanceUnit={training.profile?.preferredDistanceUnit ?? "mile"}
            defaultShoeId={training.profile?.defaultShoeId}
            runs={training.runs}
            shoes={training.shoes}
            plannedWorkouts={training.workouts.filter(
              (workout) => workout.planId === synchronizedActivePlan?.id,
            )}
            onCreateShoe={training.createShoe}
            onSetDefaultShoe={training.setDefaultShoe}
            onRetireShoe={training.retireShoe}
            onCreateRun={training.createRun}
            hasPendingRunSave={training.hasPendingRunSave}
            onCheckPendingRunSave={training.checkPendingRunSave}
            onUpdateRun={training.updateRun}
            onDeleteRun={training.deleteRun}
            initialFocusTarget={trackInitialFocusTarget}
          />
        </fieldset>
      )}
      {hasReadableTraining && sectionSourcesReady && section === "analyze" && (
        <Analyze
          plan={synchronizedActivePlan}
          workouts={training.workouts}
          runs={training.runs}
          shoes={training.shoes}
          distanceUnit={training.profile?.preferredDistanceUnit ?? "mile"}
          timeZone={training.profile?.timeZone}
          dashboardEditor={analyzeDashboardEditor}
        />
      )}
    </div>
  );
}

export default App;
