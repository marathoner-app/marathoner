import { HttpsError } from 'firebase-functions/v2/https'
import { executeTwoDayFoundation } from './twoDayFoundation.js'
import { isTestFlightRunnerAccount, isTwoDayTestFlightAccount } from '../../src/domain/training/testFlightRunnerAccounts.js'
import { CLOSED_BETA_PROJECT_ID } from './closedBetaMethodologyEligibility.js'
import { executeFiveDayAccountWeek } from './fiveDayAccountWeek.js'
import { executeFiveDayNextWeek } from './fiveDayNextWeek.js'
import { executeFiveDayWeekEvidence } from './fiveDayWeekEvidence.js'
import { executeFirstBaseWeek } from './firstBaseWeek.js'
import { executeLearnToRun } from './learnToRun.js'
import type { RehearsalPlanCall } from './rehearsalPlanStore.js'

export const betaIosRegistration = '1:156851031272:ios:8ad247902c872823084d5d'

export async function executeTestFlightRunnerWeek(
  call: RehearsalPlanCall, projectId: string, appId: string | undefined, verifiedEmail: boolean,
  eligible: (capability: 'plan' | 'adaptation') => Promise<boolean>,
) {
  if (projectId !== CLOSED_BETA_PROJECT_ID || appId !== betaIosRegistration || !verifiedEmail ||
      !isTestFlightRunnerAccount(call.ownerId) || !call.appVerified) {
    throw new HttpsError('permission-denied', 'This account cannot open the internal TestFlight training week.')
  }
  const data = call.data
  if (!data || typeof data !== 'object' || !('operation' in data) || !('request' in data) ||
      !data.request || typeof data.request !== 'object' || !('expectedOwnerId' in data.request) ||
      data.request.expectedOwnerId !== call.ownerId || ('trainingWeek' in data.request && (data.operation !== 'base' || data.request.trainingWeek !== true))) {
    throw new HttpsError('invalid-argument', 'Reopen the training week for the signed-in account.')
  }
  if ((data.operation === 'twoDay') !== isTwoDayTestFlightAccount(call.ownerId)) {
    throw new HttpsError('permission-denied', 'This training path is unavailable for this test account.')
  }
  const mutation = 'mutation' in data.request ? data.request.mutation : null
  const twoDayCheck = data.operation === 'twoDay' && mutation && typeof mutation === 'object' && 'action' in mutation
    && mutation.action && typeof mutation.action === 'object' && 'kind' in mutation.action && mutation.action.kind === 'check'
  const capability = twoDayCheck || data.operation === 'weeklyCheck' || data.operation === 'nextWeek' ? 'adaptation' : 'plan'
  if (!await eligible(capability)) throw new HttpsError('permission-denied', 'Check your beta access and methodology consent.')
  const personal = { ...call, data: { ...data.request, trainingWeek: true } }
  switch (data.operation) {
    case 'twoDay': return executeTwoDayFoundation(personal)
    case 'firstRuns': return executeLearnToRun({ ...call, data: data.request })
    case 'base': return executeFirstBaseWeek(personal)
    case 'fiveDay': return executeFiveDayAccountWeek(personal)
    case 'weeklyCheck': return executeFiveDayWeekEvidence(personal)
    case 'nextWeek': return executeFiveDayNextWeek(personal)
    default: throw new HttpsError('invalid-argument', 'Unknown training week.')
  }
}
