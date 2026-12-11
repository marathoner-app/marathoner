import {
  decodeSavedTwoDayFoundation,
  evaluateTwoDayFoundation,
  isTwoDayFoundationAction,
  TWO_DAY_FOUNDATION_VERSION,
} from '../../src/domain/training/twoDayFoundation.js'
import { reviewedWeekHandler } from './reviewedWeek.js'
import { trainingWeekScope, type RehearsalPlanCall } from './rehearsalPlanStore.js'
import { publishTwoDayWeek } from './publishTwoDayWeek.js'

const rules = {
  version: TWO_DAY_FOUNDATION_VERSION,
  decode: decodeSavedTwoDayFoundation,
  evaluate: evaluateTwoDayFoundation,
  isAction: isTwoDayFoundationAction,
}
const practice = reviewedWeekHandler({ ...rules, document: 'twoDayFoundation' })
const trainingWeek = reviewedWeekHandler({ ...rules, document: 'trainingTwoDayWeek', publish: publishTwoDayWeek })

export function executeTwoDayFoundation(call: RehearsalPlanCall) {
  const { training, request } = trainingWeekScope(call)
  return training ? trainingWeek(request) : practice(request)
}
