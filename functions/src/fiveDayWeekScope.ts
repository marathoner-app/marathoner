import { HttpsError } from 'firebase-functions/v2/https'
import { decodeSavedFiveDayAccountWeek } from '../../src/domain/training/fiveDayAccountWeek.js'
import { trainingWeekScope, personalCalendarEnabled, type RehearsalPlanCall } from './rehearsalPlanStore.js'

export function requireOptionalRunAccess(call: RehearsalPlanCall, training: boolean) {
  if (!training || !personalCalendarEnabled(call, true)) {
    throw new HttpsError('permission-denied', 'Optional outings require the local demo.')
  }
}

// An omitted selector preserves the historical exercise and its receipts. Live callers
// cannot read or approve a synthetic week's evidence through the training calendar.
export function fiveDayWeekScope(call: RehearsalPlanCall) {
  const { training, request } = trainingWeekScope(call)
  function decodePlan(value: unknown) {
    const plan = decodeSavedFiveDayAccountWeek(value)
    if ((plan.accepted?.kind === 'startTraining') !== training) {
      throw new Error('The saved week belongs to a different training calendar.')
    }
    return plan
  }
  return { request, training, decodePlan, plan: training ? 'trainingFiveDayWeek' as const : 'fiveDayWeek' as const,
    feedback: training ? 'trainingFiveDayWeekFeedback' : 'fiveDayWednesdayEvidence',
    next: training ? 'trainingFiveDayNextWeek' : 'fiveDayNextWeek' }
}
