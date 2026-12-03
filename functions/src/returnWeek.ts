import {
  decodeSavedReturnWeek,
  evaluateReturnWeek,
  isReturnWeekAction,
  RETURN_WEEK_VERSION,
} from '../../src/domain/training/returnWeek.js'
import { reviewedWeekHandler } from './reviewedWeek.js'

export const executeReturnWeek = reviewedWeekHandler({
  document: 'returnWeek',
  version: RETURN_WEEK_VERSION,
  decode: decodeSavedReturnWeek,
  evaluate: evaluateReturnWeek,
  isAction: isReturnWeekAction,
})
