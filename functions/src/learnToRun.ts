import {
  decodeSavedLearnToRun,
  evaluateLearnToRun,
  isLearnToRunAction,
  LEARN_TO_RUN_VERSION,
} from '../../src/domain/training/learnToRun.js'
import { learnToRunCalendar, publishDevelopmentWeek } from './publishDevelopmentWeek.js'
import { reviewedWeekHandler } from './reviewedWeek.js'

export const executeLearnToRun = reviewedWeekHandler({
  document: 'learnToRun',
  version: LEARN_TO_RUN_VERSION,
  decode: decodeSavedLearnToRun,
  evaluate: evaluateLearnToRun,
  publish: (tx, owner, plan, now, _action, _previous, _id, restart) => publishDevelopmentWeek(tx, owner, learnToRunCalendar(plan), now, restart),
  isAction: isLearnToRunAction,
})
