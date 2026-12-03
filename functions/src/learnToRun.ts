import {
  decodeSavedLearnToRun,
  evaluateLearnToRun,
  isLearnToRunAction,
  LEARN_TO_RUN_VERSION,
} from '../../src/domain/training/learnToRun.js'
import { reviewedWeekHandler } from './reviewedWeek.js'

export const executeLearnToRun = reviewedWeekHandler({
  document: 'learnToRun',
  version: LEARN_TO_RUN_VERSION,
  decode: decodeSavedLearnToRun,
  evaluate: evaluateLearnToRun,
  isAction: isLearnToRunAction,
})
