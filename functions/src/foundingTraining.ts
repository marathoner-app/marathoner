import { executeUsualWeek } from './usualWeek.js'
import { HttpsError } from 'firebase-functions/v2/https'
import { foundingTrainingVersion, type TrainingOperation } from '../../src/domain/training/foundingTraining.js'
import type { ClosedBetaProvisionalMethodologyManifest } from '../../src/domain/methodology/closedBetaProvisionalMethodology.js'
import { CLOSED_BETA_PROJECT_ID } from './closedBetaMethodologyEligibility.js'
import { FirestoreClosedBetaMethodologyEligibilityStore } from './firestoreClosedBetaMethodologyEligibilityStore.js'
import type { RehearsalPlanCall } from './rehearsalPlanStore.js'
import { betaIosRegistration } from './testFlightRunnerWeek.js'
import { executeLearnToRun } from './learnToRun.js'
import { executeFirstBaseWeek } from './firstBaseWeek.js'
import { executeTwoDayFoundation } from './twoDayFoundation.js'
import { executeReturnWeek } from './returnWeek.js'
import { executeThreeDayCalendar } from './threeDayCalendar.js'
import { executeFourDayTraining } from './fourDayTraining.js'
import { executeFourToFive } from './fourToFive.js'
import { executeFiveDayAccountWeek } from './fiveDayAccountWeek.js'
import { executeFiveDayWeekEvidence } from './fiveDayWeekEvidence.js'
import { executeFiveDayNextWeek } from './fiveDayNextWeek.js'
import { executeFiveDayMarathon } from './fiveDayMarathon.js'
import { executeSevenDayMaintenance } from './sevenDayMaintenance.js'
import { executeFuturePlanGoal } from './futurePlanGoal.js'

export const betaWebRegistration = '1:156851031272:web:a6ab19f6b760fcf5084d5d'

export const foundingTrainingControlPath = 'operatorControls/foundingTraining'

const handlers = {
  firstRuns: executeLearnToRun, base: executeFirstBaseWeek, twoDay: executeTwoDayFoundation,
  return: executeReturnWeek, threeDay: executeThreeDayCalendar, fourDay: executeFourDayTraining,
  fourToFive: executeFourToFive, fiveDay: executeFiveDayAccountWeek, weeklyCheck: executeFiveDayWeekEvidence,
  nextWeek: executeFiveDayNextWeek, fiveMarathon: executeFiveDayMarathon,
  sevenDay: executeSevenDayMaintenance, futureGoal: executeFuturePlanGoal,
} satisfies Record<TrainingOperation, (call: RehearsalPlanCall) => Promise<unknown>>

type Caller = Pick<RehearsalPlanCall, 'database' | 'ownerId' | 'data' | 'now'> & {
  projectId: string
  appId: string | undefined
  verifiedEmail: boolean
  manifest: ClosedBetaProvisionalMethodologyManifest
}

export async function executeFoundingTraining({ database, ownerId, data, now, projectId, appId, verifiedEmail, manifest }: Caller) {
  if (!ownerId) throw new HttpsError('unauthenticated', 'Sign in to review your training.')
  if (projectId !== CLOSED_BETA_PROJECT_ID || !verifiedEmail || ownerId.includes('/') ||
      (appId !== betaIosRegistration && appId !== betaWebRegistration)) {
    throw new HttpsError('permission-denied', 'Check your beta access and sign in again.')
  }
  if (!data || typeof data !== 'object' || Object.keys(data).length !== 3 ||
      !('version' in data) || data.version !== foundingTrainingVersion ||
      !('operation' in data) || typeof data.operation !== 'string' || !Object.hasOwn(handlers, data.operation) ||
      !('request' in data) || !data.request || typeof data.request !== 'object' ||
      'trainingWeek' in data.request || !('expectedOwnerId' in data.request) || data.request.expectedOwnerId !== ownerId) {
    throw new HttpsError('invalid-argument', 'Reopen your training week in the latest version of Marathoner.')
  }
  const operation = data.operation as TrainingOperation
  const eligibility = new FirestoreClosedBetaMethodologyEligibilityStore(database, manifest)
  // The general control pins every artifact. The separate versioned allowlist lets
  // an operator pause a path without disabling unrelated Track and calendar reads.
  const usual = operation === 'base' && 'routine' in data.request && data.request.routine === true
  const handler = usual ? executeUsualWeek : handlers[operation]
  const request = { ...data.request }
  if (usual && 'routine' in request) delete request.routine
  return handler({
    database, ownerId, now, enabled: true, appVerified: true,
    data: operation === 'firstRuns' || usual ? request : { ...request, trainingWeek: true },
    async authorizeTraining(transaction) {
      const control = (await transaction.get(database.doc(foundingTrainingControlPath))).data()
      if (control?.version !== foundingTrainingVersion || !Array.isArray(control.enabledOperations) ||
          !control.enabledOperations.includes(operation) ||
          !control.enabledOperations.every(key => typeof key === 'string' && Object.hasOwn(handlers, key))) {
        throw new HttpsError('permission-denied', 'This training option is paused. Your saved calendar is unchanged.')
      }
      // Eligibility checks every artifact version, including adaptation, in one snapshot.
      const serverArtifactVersion = manifest.artifacts.find(a => a.kind === 'plan')?.version ?? ''
      const decision = await eligibility.evaluate({
        ownerId, projectId, capability: 'plan', serverArtifactVersion, inputDisposition: 'supported',
      }, transaction)
      if (decision.status !== 'allowed') {
        throw new HttpsError('permission-denied', 'Training changes are unavailable. Check beta access and consent.')
      }
    },
  })
}
