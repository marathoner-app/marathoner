import { isDateOnly, isIanaTimeZone, type DateOnly, type IanaTimeZone } from '../../src/domain/training/dates.js'
import {
  decodeSavedLearnToRun,
  evaluateLearnToRun,
  isLearnToRunAction,
  LEARN_TO_RUN_VERSION,
  type LearnToRunAction,
} from '../../src/domain/training/learnToRun.js'
import { executeRehearsalPlan, type RehearsalPlanCall } from './rehearsalPlanStore.js'

interface ReviewedAction {
  version: typeof LEARN_TO_RUN_VERSION
  action: LearnToRunAction
  reviewDate: DateOnly
  deviceTimeZone: IanaTimeZone
}

function isReviewedAction(value: unknown): value is ReviewedAction {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const fields = value as Record<string, unknown>
  return Object.keys(fields).length === 4
    && fields.version === LEARN_TO_RUN_VERSION
    && isLearnToRunAction(fields.action)
    && isDateOnly(fields.reviewDate)
    && isIanaTimeZone(fields.deviceTimeZone)
}

export function executeLearnToRun(call: RehearsalPlanCall) {
  return executeRehearsalPlan(call, {
    document: 'learnToRun',
    decode: decodeSavedLearnToRun,
    isMutation: isReviewedAction,
    fallbackTimeZone: (mutation) => mutation.deviceTimeZone,
    next(current, mutation, today) {
      if (mutation.reviewDate !== today) {
        throw new Error('The local date changed. Preview the workout dates again before saving.')
      }
      const decision = evaluateLearnToRun(current, mutation.action, today)
      if (decision.kind === 'hold') throw new Error(decision.reason)
      return decision.plan
    },
  })
}
