import {
  decodeSavedTwoDayFoundation,
  evaluateTwoDayFoundation,
  isTwoDayFoundationAction,
  TWO_DAY_FOUNDATION_VERSION,
} from '../../src/domain/training/twoDayFoundation.js'
import { reviewedWeekHandler } from './reviewedWeek.js'

export const executeTwoDayFoundation = reviewedWeekHandler({
  document: 'twoDayFoundation',
  version: TWO_DAY_FOUNDATION_VERSION,
  decode: decodeSavedTwoDayFoundation,
  evaluate: evaluateTwoDayFoundation,
  isAction: isTwoDayFoundationAction,
})
