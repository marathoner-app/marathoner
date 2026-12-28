import { getApps, initializeApp } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { getFirestore } from 'firebase-admin/firestore'
import { logger } from 'firebase-functions'
import {
  defineBoolean,
  defineSecret,
  defineString,
  gcloudProject,
} from 'firebase-functions/params'
import { setGlobalOptions } from 'firebase-functions/v2'
import { onCall, onRequest } from 'firebase-functions/v2/https'
import { onDocumentCreated } from 'firebase-functions/v2/firestore'

import {
  GENERATED_PLAN_SCHEMA_VERSION,
  PLAN_GENERATION_INPUT_SCHEMA_VERSION,
  PLAN_GENERATION_RESULT_SCHEMA_VERSION,
} from '../../src/domain/training/planGeneration.js'
import {
  executeAccountDeletionRequest,
  type AccountDeletionRequestLogEntry,
} from './accountDeletionRequestHandler.js'
import {
  COMPLETED_RUN_COMMANDS_ENABLED_PARAM,
  shouldInstallCompletedRunCommandStores,
} from './completedRunCommandActivation.js'
import { FirebaseAccountAccessManager } from './firebaseAccountAccessManager.js'
import { FirestoreAccountDeletionRequestStore } from './firestoreAccountDeletionRequestStore.js'
import { FirestoreActivityImportStore } from './firestoreActivityImportStore.js'
import { FirestoreGarminActivityPushStore, garminPushDeliveryFromDocument } from './firestoreGarminActivityPushStore.js'
import { FirestoreGarminOAuthStore } from './firestoreGarminOAuthStore.js'
import { FirestoreInternalAdaptationRecommendationStore } from './firestoreInternalAdaptationRecommendationStore.js'
import { FirestoreMaterialCommandStore } from './firestoreMaterialCommandStore.js'
import { FirestoreOperatorActivationControlStore } from './firestoreOperatorActivationControlStore.js'
import { FirestorePlanApprovalStore } from './firestorePlanApprovalStore.js'
import { FirestoreRecommendationDecisionStore } from './firestoreRecommendationDecisionStore.js'
import { FirestoreRecommendationEvidenceStore } from './firestoreRecommendationEvidenceStore.js'
import { FirestoreRunCompletionStore } from './firestoreRunCompletionStore.js'
import { FirestoreRunDeletionStore } from './firestoreRunDeletionStore.js'
import { FirestoreRunUpdateStore } from './firestoreRunUpdateStore.js'
import {
  executeMaterialCommand,
  resolveMaterialCommand as resolveMaterialCommandRequest,
  type MaterialCommandLogEntry,
} from './materialCommandHandler.js'
import {
  selectLivePlanApprovalArtifactPolicy,
  type PlanApprovalArtifactPolicyRecord,
} from './planApprovalArtifactPolicy.js'
import { OperatorActivationGate } from './operatorActivationGate.js'
import {
  completeGarminOAuthCallback,
  disconnectGarmin,
  getGarminConnectionStatus,
  startGarminOAuth,
  type GarminOAuthEnvironment,
  type GarminOAuthLogEntry,
} from './garminOAuthHandler.js'
import { HttpGarminOAuthProvider } from './garminOAuthProvider.js'
import {
  garminPushClientIp,
  processGarminPushDelivery,
  receiveGarminActivityPush,
  type GarminPushLogEntry,
} from './garminActivityPush.js'
import {
  INTERNAL_ADAPTATION_RECOMMENDATIONS_ENABLED_PARAM,
  shouldEnableInternalAdaptationRecommendations,
} from './internalAdaptationRecommendationActivation.js'
import { executeFoundingTraining } from './foundingTraining.js'
import { executeTestFlightRunnerWeek } from './testFlightRunnerWeek.js'
import { accountPlanStorageEnabled, type RehearsalPlanCall } from './rehearsalPlanStore.js'
import { executeTwoDayFoundation } from './twoDayFoundation.js'
import { executeReturnWeek } from './returnWeek.js'
import { executeLearnToRun } from './learnToRun.js'
import { executeFuturePlanGoal } from './futurePlanGoal.js'
import { executeThreeDayCalendar } from './threeDayCalendar.js'
import { executeFirstBaseWeek } from './firstBaseWeek.js'
import { executeFiveDayMarathon } from './fiveDayMarathon.js'
import { executeFiveDayNextWeek } from './fiveDayNextWeek.js'
import { executeFiveDayAccountWeek } from './fiveDayAccountWeek.js'
import { executeFiveDayWednesdayEvidence, executeFiveDayWeekEvidence } from './fiveDayWeekEvidence.js'
import { executeSevenDayMaintenance } from './sevenDayMaintenance.js'
import { executeFourToFive } from './fourToFive.js'
import { executeFourDayTraining } from './fourDayTraining.js'
import { executeFourDayAccountPlan } from './fourDayAccountPlan.js'
import { executeInternalAdaptationRecommendation } from './internalAdaptationRecommendationHandler.js'
import { executeClosedBetaAdaptationRecommendation } from './closedBetaAdaptationRecommendationHandler.js'
import { loadPinnedInternalAdaptationArtifacts } from './pinnedInternalAdaptationArtifacts.js'
import { loadPinnedClosedBetaMethodologyManifest } from './pinnedClosedBetaMethodologyManifest.js'
import {
  acceptClosedBetaMethodologyConsent as executeAcceptClosedBetaMethodologyConsent,
  getClosedBetaMethodologyConsent as executeGetClosedBetaMethodologyConsent,
} from './closedBetaMethodologyConsentHandler.js'
import { FirestoreClosedBetaMethodologyConsentStore } from './firestoreClosedBetaMethodologyConsentStore.js'
import { FirestoreClosedBetaMethodologyEligibilityStore } from './firestoreClosedBetaMethodologyEligibilityStore.js'
import type { ClosedBetaMethodologyEligibilityRequest } from './closedBetaMethodologyEligibility.js'
import {
  dismissClosedBetaGuidance as executeDismissClosedBetaGuidance,
} from './closedBetaGuidanceHandler.js'
import { getClosedBetaHome } from './closedBetaHome.js'
import { FirestoreClosedBetaGuidanceStore } from './firestoreClosedBetaGuidanceStore.js'
import { loadPinnedClosedBetaSafetyArtifact } from './pinnedClosedBetaSafetyArtifact.js'

if (getApps().length === 0) initializeApp()

setGlobalOptions({
  region: 'us-central1',
  memory: '256MiB',
  timeoutSeconds: 15,
  minInstances: 0,
  maxInstances: 1,
})

const database = getFirestore()
const emulatorPlanApprovalScopeId = 'synthetic-consistent-runner@1'
const emulatorPlanApprovalPolicy: readonly PlanApprovalArtifactPolicyRecord[] = [
  {
    supportedScopeId: emulatorPlanApprovalScopeId,
    inputSchemaVersion: PLAN_GENERATION_INPUT_SCHEMA_VERSION,
    generatorVersion: 'fixture-generator@1.0.0',
    rulesetVersion: 'fixture-rules@1.0.0',
    generatedPlanSchemaVersion: GENERATED_PLAN_SCHEMA_VERSION,
    resultSchemaVersion: PLAN_GENERATION_RESULT_SCHEMA_VERSION,
    reviewState: 'approved',
  },
]
const functionsEmulator = process.env.FUNCTIONS_EMULATOR === 'true'
const fourDayAccountPlansEnabled = defineBoolean(
  'MARATHONER_INTERNAL_FOUR_DAY_ACCOUNT_PLANS_ENABLED',
  {
    default: false,
    description: 'Enables account-backed four-day plan rehearsals in the development project.',
  },
)
const fiveDayAccountWeekEnabled = defineBoolean('MARATHONER_INTERNAL_FIVE_DAY_ACCOUNT_WEEK_ENABLED', {
  default: false,
  description: 'Enables the synthetic five-day account rehearsal in the development project.',
})
const threeDayCalendarEnabled = defineBoolean('MARATHONER_INTERNAL_THREE_DAY_CALENDAR_ENABLED', {
  default: false,
  description: 'Enables separate three-day race calendar acceptance in the development rehearsal.',
})
const firstBaseWeekEnabled = defineBoolean('MARATHONER_INTERNAL_FIRST_BASE_WEEK_ENABLED', {
  default: false,
  description: 'Enables account-backed first base weeks in the development rehearsal.',
})
const learnToRunEnabled = defineBoolean('MARATHONER_INTERNAL_LEARN_TO_RUN_ENABLED', {
  default: false,
  description: 'Enables account-backed learn-to-run weeks in the development rehearsal.',
})
const twoDayFoundationEnabled = defineBoolean('MARATHONER_INTERNAL_TWO_DAY_FOUNDATION_ENABLED', {
  default: false,
  description: 'Enables two-day foundation weeks in the development rehearsal.',
})
const returnWeekEnabled = defineBoolean('MARATHONER_INTERNAL_RETURN_WEEK_ENABLED', {
  default: false,
  description: 'Enables return weeks after a travel break in the development rehearsal.',
})
const internalAdaptationRecommendationsEnabled = defineBoolean(
  INTERNAL_ADAPTATION_RECOMMENDATIONS_ENABLED_PARAM,
  {
    default: false,
    description:
      'Enables owner-controlled pending draft adaptation generation only in the development dogfood project.',
  },
)
const useInternalAdaptationRecommendations =
  shouldEnableInternalAdaptationRecommendations({
    activationEnabled: internalAdaptationRecommendationsEnabled.value(),
    functionsEmulator,
    projectId: gcloudProject.value(),
  })
const useEmulatorPlanApprovalPolicy = functionsEmulator
const provisionalPlanDogfoodEnabled = defineBoolean(
  'MARATHONER_PROVISIONAL_PLAN_DOGFOOD_ENABLED',
  {
    default: false,
    description:
      'Allows one pinned provisional plan artifact only in the closed development dogfood project.',
  },
)
const livePlanApprovalPolicy = selectLivePlanApprovalArtifactPolicy({
  projectId: gcloudProject.value(),
  provisionalDogfoodEnabled:
    !functionsEmulator && provisionalPlanDogfoodEnabled.value(),
})
const completedRunCommandsEnabled = defineBoolean(
  COMPLETED_RUN_COMMANDS_ENABLED_PARAM,
  {
    default: false,
    description:
      'Installs completed-run command stores only in a reviewed Firebase project.',
  },
)
const useCompletedRunCommands = shouldInstallCompletedRunCommandStores({
  activationEnabled: completedRunCommandsEnabled.value(),
  functionsEmulator,
  projectId: gcloudProject.value(),
})
const operatorActivationGate = new OperatorActivationGate(
  new FirestoreOperatorActivationControlStore(database),
)
const internalAdaptationArtifacts = loadPinnedInternalAdaptationArtifacts()
const internalAdaptationStore =
  new FirestoreInternalAdaptationRecommendationStore(database)
const closedBetaMethodologyManifest = loadPinnedClosedBetaMethodologyManifest()
const closedBetaMethodologyConsentStore =
  new FirestoreClosedBetaMethodologyConsentStore(database)
const closedBetaMethodologyEligibilityStore =
  new FirestoreClosedBetaMethodologyEligibilityStore(
    database,
    closedBetaMethodologyManifest,
  )
const closedBetaGuidanceStore = new FirestoreClosedBetaGuidanceStore(database)
const closedBetaSafetyArtifact = loadPinnedClosedBetaSafetyArtifact()

const dependencies = {
  store: new FirestoreMaterialCommandStore(database),
  compatibilityGate: operatorActivationGate,
  planApproval: {
    activationGate: operatorActivationGate,
    allowProvisionalClosedBeta: useEmulatorPlanApprovalPolicy
      ? false
      : livePlanApprovalPolicy.allowProvisionalClosedBeta,
    allowProvisionalDogfood: useEmulatorPlanApprovalPolicy
      ? false
      : livePlanApprovalPolicy.allowProvisionalDogfood,
    policyRecords: useEmulatorPlanApprovalPolicy
      ? emulatorPlanApprovalPolicy
      : livePlanApprovalPolicy.records,
    closedBetaEligibility: {
      projectId: gcloudProject.value(),
      evaluate: (request: ClosedBetaMethodologyEligibilityRequest) =>
        closedBetaMethodologyEligibilityStore.evaluate(request),
    },
    store: new FirestorePlanApprovalStore(database),
    supportedScopeId: useEmulatorPlanApprovalPolicy
      ? emulatorPlanApprovalScopeId
      : livePlanApprovalPolicy.supportedScopeId,
  },
  recommendationDecision: {
    activationGate: operatorActivationGate,
    closedBetaEligibility: {
      projectId: gcloudProject.value(),
      evaluate: (request: ClosedBetaMethodologyEligibilityRequest) =>
        closedBetaMethodologyEligibilityStore.evaluate(request),
    },
    evidence: new FirestoreRecommendationEvidenceStore(database),
    store: new FirestoreRecommendationDecisionStore(database),
  },
  ...(useCompletedRunCommands
    ? {
        activityImport: { store: new FirestoreActivityImportStore(database) },
        runCompletion: { store: new FirestoreRunCompletionStore(database) },
        runDeletion: { store: new FirestoreRunDeletionStore(database) },
        runUpdate: { store: new FirestoreRunUpdateStore(database) },
      }
    : {}),
  log: (entry: MaterialCommandLogEntry) => {
    logger.info('Material command boundary event', entry)
  },
}

const accountDeletionDependencies = {
  accountAccess: new FirebaseAccountAccessManager(getAuth()),
  compatibilityGate: operatorActivationGate,
  store: new FirestoreAccountDeletionRequestStore(database),
  nowEpochSeconds: () => Math.floor(Date.now() / 1_000),
  log: (entry: AccountDeletionRequestLogEntry) => {
    logger.info('Account deletion request boundary event', entry)
  },
}

const garminOAuthEnabled = defineBoolean('GARMIN_OAUTH_ENABLED', {
  default: false,
  description:
    'Enables the trusted Garmin OAuth boundary only in the closed beta project.',
})
const garminActivityPushEnabled = defineBoolean(
  'GARMIN_ACTIVITY_PUSH_ENABLED',
  {
    default: false,
    description:
      'Enables trusted Garmin Activity push receipt only in the closed beta project.',
  },
)
const garminActivityPushSourceCidrs = defineString(
  'GARMIN_ACTIVITY_PUSH_SOURCE_CIDRS',
  {
    default: '',
    description:
      'Private comma-separated provider source ranges for Activity push verification.',
  },
)
const garminOAuthEnvironment = defineString('GARMIN_OAUTH_ENVIRONMENT', {
  default: 'development',
  description: 'Names the isolated Garmin grant environment.',
})
const garminClientId = defineString('GARMIN_CLIENT_ID', { default: '' })
const garminClientSecret = defineSecret('GARMIN_CLIENT_SECRET')
const garminOAuthRedirectUri = defineString('GARMIN_OAUTH_REDIRECT_URI', {
  default: '',
})
const garminAuthorizationUrl = defineString('GARMIN_AUTHORIZATION_URL', {
  default: '',
})
const garminTokenUrl = defineString('GARMIN_TOKEN_URL', { default: '' })
const garminUserIdUrl = defineString('GARMIN_USER_ID_URL', { default: '' })
const garminRegistrationDeletionUrl =
  'https://apis.garmin.com/wellness-api/rest/user/registration'
const garminStore = new FirestoreGarminOAuthStore(database)
const garminPushStore = new FirestoreGarminActivityPushStore(database)

function configuredGarminEnvironment(): GarminOAuthEnvironment {
  return garminOAuthEnvironment.value() === 'beta' ? 'beta' : 'development'
}

function garminOAuthDependencies(options: {
  mode: 'authorization' | 'none' | 'server'
}) {
  const environment = configuredGarminEnvironment()
  const enabled =
    garminOAuthEnabled.value() &&
    environment === 'beta' &&
    gcloudProject.value() === 'marathonerapp-beta'
  const disabledProvider = {
    authorizationUrl: () => {
      throw new Error('Garmin OAuth is disabled.')
    },
    exchangeAuthorizationCode: async () => {
      throw new Error('Garmin OAuth is disabled.')
    },
    revoke: async () => {
      throw new Error('Garmin OAuth is disabled.')
    },
  }
  return {
    enabled,
    environment,
    store: garminStore,
    provider: enabled && options.mode !== 'none'
      ? new HttpGarminOAuthProvider({
          authorizationUrl: garminAuthorizationUrl.value(),
          tokenUrl: garminTokenUrl.value(),
          userIdUrl: garminUserIdUrl.value(),
          revocationUrl: garminRegistrationDeletionUrl,
          clientId: garminClientId.value(),
          clientSecret:
            options.mode === 'server' ? garminClientSecret.value() : '',
          redirectUri: garminOAuthRedirectUri.value(),
        })
      : disabledProvider,
    log: (entry: GarminOAuthLogEntry) => {
      logger.info('Garmin OAuth boundary event', entry)
    },
  }
}

function garminCaller(request: {
  app?: unknown
  auth?: { uid: string }
}) {
  return {
    appCheckVerified: request.app !== undefined || functionsEmulator,
    ownerId: request.auth?.uid ?? null,
  }
}

function garminPushEnabled(): boolean {
  return (
    garminActivityPushEnabled.value() &&
    useCompletedRunCommands &&
    configuredGarminEnvironment() === 'beta' &&
    gcloudProject.value() === 'marathonerapp-beta'
  )
}

function logGarminPush(entry: GarminPushLogEntry) {
  logger.info('Garmin Activity push boundary event', entry)
}

// Cloud Run must admit the HTTPS request before Firebase can populate
// request.auth and request.app. The handlers below still enforce Marathoner's
// signed-in account, membership, artifact-policy, and App Check boundaries.
export const submitMaterialCommand = onCall(
  { enforceAppCheck: false, invoker: 'public' },
  (request) =>
    executeMaterialCommand(
      {
        appCheckVerified: request.app !== undefined || functionsEmulator,
        authenticatedUserId: request.auth?.uid ?? null,
        data: request.data,
      },
      dependencies,
    ),
)

export const resolveMaterialCommand = onCall(
  { invoker: 'public' },
  (request) =>
    resolveMaterialCommandRequest(
      {
        authenticatedUserId: request.auth?.uid ?? null,
        data: request.data,
      },
      dependencies,
    ),
)

function rehearsalPlanCallable<Plan>(
  feature: ReturnType<typeof defineBoolean>,
  execute: (call: RehearsalPlanCall) => Promise<Plan>,
) {
  return onCall({ enforceAppCheck: false, invoker: 'public' }, (request) =>
    execute({
      database,
      ownerId: request.auth?.uid ?? null,
      appVerified: request.app !== undefined || functionsEmulator,
      enabled: accountPlanStorageEnabled({
        projectId: gcloudProject.value(),
        functionsEmulator,
        firestoreEmulator: Boolean(process.env.FIRESTORE_EMULATOR_HOST),
        optedIn: feature.value(),
      }),
      data: request.data,
    }),
  )
}

export const foundingTraining = onCall({ enforceAppCheck: true, invoker: 'public' }, request =>
  executeFoundingTraining({
    database, ownerId: request.auth?.uid ?? null, data: request.data, projectId: gcloudProject.value(),
    appId: request.app?.appId, verifiedEmail: request.auth?.token.email_verified === true,
    manifest: closedBetaMethodologyManifest,
  }),
)

export const testFlightRunnerWeek = onCall({ enforceAppCheck: true, invoker: 'public' }, async request => {
  const ownerId = request.auth?.uid ?? null
  const projectId = gcloudProject.value()
  return executeTestFlightRunnerWeek({
    database, ownerId, data: request.data, appVerified: request.app !== undefined, enabled: true,
  }, projectId, request.app?.appId, request.auth?.token.email_verified === true, async capability => {
    const serverArtifactVersion = closedBetaMethodologyManifest.artifacts.find(artifact => artifact.kind === capability)?.version ?? ''
    const decision = await closedBetaMethodologyEligibilityStore.evaluate({
      ownerId, projectId, capability, serverArtifactVersion, inputDisposition: 'supported',
    })
    return decision.status === 'allowed'
  })
})

export const internalFuturePlanGoal = rehearsalPlanCallable(threeDayCalendarEnabled, call =>
  executeFuturePlanGoal({ ...call, enabled: call.enabled && functionsEmulator && gcloudProject.value() === 'demo-marathoner' }),
)
export const internalThreeDayCalendar = rehearsalPlanCallable(threeDayCalendarEnabled, executeThreeDayCalendar)
export const internalFiveDayAccountWeek = rehearsalPlanCallable(fiveDayAccountWeekEnabled, executeFiveDayAccountWeek)
export const internalFiveDayMarathon = rehearsalPlanCallable(fiveDayAccountWeekEnabled, executeFiveDayMarathon)
export const internalFiveDayNextWeek = rehearsalPlanCallable(fiveDayAccountWeekEnabled, executeFiveDayNextWeek)
export const internalFiveDayWeekEvidence = rehearsalPlanCallable(fiveDayAccountWeekEnabled, executeFiveDayWeekEvidence)
export const internalFiveDayWednesdayEvidence = rehearsalPlanCallable(fiveDayAccountWeekEnabled, executeFiveDayWednesdayEvidence)
export const internalSevenDayMaintenance = rehearsalPlanCallable(fiveDayAccountWeekEnabled, call =>
  executeSevenDayMaintenance({ ...call, enabled: call.enabled && functionsEmulator && gcloudProject.value() === 'demo-marathoner' }),
)
export const internalFourToFive = rehearsalPlanCallable(fourDayAccountPlansEnabled, call =>
  executeFourToFive({ ...call, enabled: call.enabled && functionsEmulator && gcloudProject.value() === 'demo-marathoner' }),
)
export const internalFourDayTraining = rehearsalPlanCallable(fourDayAccountPlansEnabled, call =>
  executeFourDayTraining({ ...call, enabled: call.enabled && functionsEmulator && gcloudProject.value() === 'demo-marathoner' }),
)
export const internalFourDayAccountPlan = rehearsalPlanCallable(fourDayAccountPlansEnabled, executeFourDayAccountPlan)
export const internalFirstBaseWeek = rehearsalPlanCallable(firstBaseWeekEnabled, executeFirstBaseWeek)
export const internalLearnToRun = rehearsalPlanCallable(learnToRunEnabled, executeLearnToRun)
export const internalTwoDayFoundation = rehearsalPlanCallable(twoDayFoundationEnabled, executeTwoDayFoundation)
export const internalReturnWeek = rehearsalPlanCallable(returnWeekEnabled, executeReturnWeek)

export const generateInternalAdaptationRecommendation = onCall(
  { enforceAppCheck: false, invoker: 'public' },
  (request) =>
    executeInternalAdaptationRecommendation({
      caller: {
        appCheckVerified: request.app !== undefined || functionsEmulator,
        ownerId: request.auth?.uid ?? null,
      },
      data: request.data,
      dependencies: {
        enabled: useInternalAdaptationRecommendations,
        artifacts: internalAdaptationArtifacts,
        store: internalAdaptationStore,
        log: (entry) => {
          logger.info('Internal adaptation recommendation event', entry)
        },
      },
    }),
)

export const generateClosedBetaAdaptationRecommendation = onCall(
  { enforceAppCheck: false, invoker: 'public' },
  (request) =>
    executeClosedBetaAdaptationRecommendation({
      caller: {
        appCheckVerified: request.app !== undefined || functionsEmulator,
        ownerId: request.auth?.uid ?? null,
      },
      data: request.data,
      dependencies: {
        projectId: gcloudProject.value(),
        manifest: closedBetaMethodologyManifest,
        artifacts: internalAdaptationArtifacts,
        eligibility: closedBetaMethodologyEligibilityStore,
        store: internalAdaptationStore,
        log: (entry) => {
          logger.info('Closed-beta adaptation recommendation event', entry)
        },
      },
    }),
)

function closedBetaMethodologyConsentCaller(request: {
  app?: unknown
  auth?: { uid: string }
}) {
  return {
    appCheckVerified: request.app !== undefined || functionsEmulator,
    ownerId: request.auth?.uid ?? null,
  }
}

const closedBetaMethodologyConsentDependencies = {
  projectId: gcloudProject.value(),
  manifest: closedBetaMethodologyManifest,
  store: closedBetaMethodologyConsentStore,
}

export const getClosedBetaMethodologyConsent = onCall(
  { enforceAppCheck: false, invoker: 'public' },
  (request) =>
    executeGetClosedBetaMethodologyConsent(
      closedBetaMethodologyConsentCaller(request),
      closedBetaMethodologyConsentDependencies,
    ),
)

export const acceptClosedBetaMethodologyConsent = onCall(
  { enforceAppCheck: false, invoker: 'public' },
  (request) =>
    executeAcceptClosedBetaMethodologyConsent(
      closedBetaMethodologyConsentCaller(request),
      request.data,
      closedBetaMethodologyConsentDependencies,
    ),
)

const closedBetaGuidanceDependencies = {
  projectId: gcloudProject.value(),
  guidanceArtifactVersion:
    closedBetaMethodologyManifest.artifacts.find(
      ({ kind }) => kind === 'guidance',
    )?.version ?? '',
  safetyArtifact: closedBetaSafetyArtifact,
  eligibility: closedBetaMethodologyEligibilityStore,
  store: closedBetaGuidanceStore,
  now: () => new Date(),
}

export const getClosedBetaGuidance = onCall(
  { enforceAppCheck: false, invoker: 'public' },
  (request) =>
    getClosedBetaHome(
      closedBetaMethodologyConsentCaller(request),
      request.data,
      closedBetaMethodologyConsentDependencies,
      closedBetaGuidanceDependencies,
    ),
)

export const dismissClosedBetaGuidance = onCall(
  { enforceAppCheck: false, invoker: 'public' },
  (request) =>
    executeDismissClosedBetaGuidance(
      closedBetaMethodologyConsentCaller(request),
      request.data,
      closedBetaGuidanceDependencies,
    ),
)

// The verified request.app value is enforced inside the handler so unsupported
// clients receive a typed result. Invalid or missing tokens cannot populate it.
// Live deployment and the observation window remain owned by #205. The exact
// beta-project guard is prepared but does not authorize or perform a deploy.
export const requestAccountDeletion = onCall(
  { enforceAppCheck: false, consumeAppCheckToken: true },
  (request) =>
    executeAccountDeletionRequest(
      {
        authenticatedUser: request.auth
          ? {
              uid: request.auth.uid,
              emailVerified: request.auth.token.email_verified === true,
              authTimeSeconds:
                typeof request.auth.token.auth_time === 'number'
                  ? request.auth.token.auth_time
                  : null,
            }
          : null,
        appCheckVerified: request.app !== undefined,
        appCheckAlreadyConsumed: request.app?.alreadyConsumed === true,
        data: request.data,
      },
      accountDeletionDependencies,
    ),
)

export const startGarminConnection = onCall(
  {
    enforceAppCheck: false,
    invoker: 'public',
  },
  (request) =>
    startGarminOAuth(
      garminCaller(request),
      garminOAuthDependencies({ mode: 'authorization' }),
    ),
)

export const getGarminConnection = onCall(
  {
    enforceAppCheck: false,
    invoker: 'public',
  },
  (request) =>
    getGarminConnectionStatus(
      garminCaller(request),
      garminOAuthDependencies({ mode: 'none' }),
    ),
)

export const disconnectGarminConnection = onCall(
  {
    enforceAppCheck: false,
    invoker: 'public',
    secrets: [garminClientSecret],
  },
  (request) =>
    disconnectGarmin(
      garminCaller(request),
      garminOAuthDependencies({ mode: 'server' }),
    ),
)

export const garminOAuthCallback = onRequest(
  {
    invoker: 'public',
    secrets: [garminClientSecret],
  },
  async (request, response) => {
    response.set('Cache-Control', 'no-store')
    response.set('Referrer-Policy', 'no-referrer')
    response.set('X-Content-Type-Options', 'nosniff')
    if (request.method !== 'GET') {
      response.status(405).type('text/plain').send('Method not allowed.')
      return
    }
    const code = typeof request.query.code === 'string' ? request.query.code : ''
    const state =
      typeof request.query.state === 'string' ? request.query.state : ''
    const result = await completeGarminOAuthCallback(
      { code, state },
      garminOAuthDependencies({ mode: 'server' }),
    )
    if (result.status === 'connected') {
      response
        .status(200)
        .type('text/plain')
        .send('Garmin is connected. You can return to Marathoner.')
      return
    }
    if (result.status === 'pending') {
      response
        .status(202)
        .type('text/plain')
        .send('Garmin connection is still being confirmed. Return to Marathoner shortly.')
      return
    }
    response
      .status(result.status === 'unavailable' ? 503 : 400)
      .type('text/plain')
      .send('Marathoner could not complete the Garmin connection. Return to Marathoner and try again.')
  },
)

export const garminActivityPush = onRequest(
  { invoker: 'public' },
  async (request, response) => {
    response.set('Cache-Control', 'no-store')
    response.set('X-Content-Type-Options', 'nosniff')
    const result = await receiveGarminActivityPush(
      {
        body: request.body,
        bodyBytes: request.rawBody.length,
        clientId: request.get('garmin-client-id') ?? '',
        clientIp: garminPushClientIp({
          directIp: request.ip ?? '',
          forwardedFor: request.get('x-forwarded-for') ?? '',
        }),
        contentType: request.get('content-type') ?? '',
        method: request.method,
      },
      {
        clientId: garminClientId.value(),
        enabled: garminPushEnabled(),
        log: logGarminPush,
        store: garminPushStore,
        trustedCidrs: garminActivityPushSourceCidrs
          .value()
          .split(',')
          .map((value) => value.trim())
          .filter((value) => value.length > 0),
      },
    )
    response.status(result.httpStatus).type('text/plain').send('')
  },
)

export const processGarminActivityPush = onDocumentCreated(
  {
    document: 'garminPushDeliveries/{deliveryId}',
    retry: true,
  },
  async (event) => {
    if (!garminPushEnabled()) {
      logGarminPush({
        event: 'garmin-activity-processing',
        status: 'configuration_error',
      })
      return
    }
    const deliveryId = event.params.deliveryId
    const delivery = garminPushDeliveryFromDocument(
      deliveryId,
      event.data?.data(),
    )
    if (delivery === null) {
      logGarminPush({
        event: 'garmin-activity-processing',
        status: 'invalid_request',
      })
      return
    }
    await processGarminPushDelivery(delivery, {
      environment: configuredGarminEnvironment(),
      log: logGarminPush,
      store: garminPushStore,
      submitImport: (ownerId, command) =>
        executeMaterialCommand(
          {
            appCheckVerified: true,
            authenticatedUserId: ownerId,
            data: command,
          },
          dependencies,
        ),
    })
  },
)
