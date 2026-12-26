import {
  decodeSavedReturnWeek,
  evaluateReturnWeek,
  isReturnWeekAction,
  RETURN_WEEK_VERSION,
} from '../../src/domain/training/returnWeek.js'
import { HttpsError } from 'firebase-functions/v2/https'
import { reviewedWeekHandler } from './reviewedWeek.js'
import { trainingWeekScope, personalCalendarEnabled, type RehearsalPlanCall } from './rehearsalPlanStore.js'
import { publishReturnWeek } from './publishReturnWeek.js'

const rules = {
  version: RETURN_WEEK_VERSION,
  decode: decodeSavedReturnWeek,
  evaluate: evaluateReturnWeek,
  isAction: isReturnWeekAction,
}
const practice = reviewedWeekHandler({ ...rules, document: 'returnWeek' })
const calendar = reviewedWeekHandler({ ...rules, document: 'trainingReturnWeek', publish: publishReturnWeek })

export function executeReturnWeek(call: RehearsalPlanCall) {
  const { training, request } = trainingWeekScope(call)
  if (!training) return practice(request)
  if (!personalCalendarEnabled(call)) {
    throw new HttpsError('permission-denied', 'Return calendars are only available in the local emulator.')
  }
  return calendar(request)
}
