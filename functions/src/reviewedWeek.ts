import type { PlanRestart } from './planRestart.js'
import type { Transaction, DocumentReference } from 'firebase-admin/firestore'
import { isDateOnly, isIanaTimeZone, type DateOnly, type IanaTimeZone } from '../../src/domain/training/dates.js'
import { executeRehearsalPlan, type RehearsalPlanCall } from './rehearsalPlanStore.js'

interface ReviewedAction<Action> {
  version: string
  action: Action
  reviewDate: DateOnly
  deviceTimeZone: IanaTimeZone
}

export function reviewedWeekHandler<Action, Plan extends { revision: number }>(rules: {
  document: 'learnToRun' | 'twoDayFoundation' | 'trainingTwoDayWeek' | 'returnWeek' | 'trainingReturnWeek'
  version: string
  isAction(value: unknown): value is Action
  publish?(tx: Transaction, owner: DocumentReference, next: Plan, now: Date, action: Action, previous: Plan | null, requestId: string, restart?: PlanRestart): Promise<void>
  decode(value: unknown): Plan
  evaluate(current: Plan | null, action: Action, today: DateOnly):
    | { kind: 'preview'; plan: Plan }
    | { kind: 'hold'; reason: string }
}) {
  function isReviewedAction(value: unknown): value is ReviewedAction<Action> {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return false
    const fields = value as Record<string, unknown>
    return Object.keys(fields).length === 4
      && fields.version === rules.version
      && rules.isAction(fields.action)
      && isDateOnly(fields.reviewDate)
      && isIanaTimeZone(fields.deviceTimeZone)
  }

  return (call: RehearsalPlanCall) => executeRehearsalPlan(call, {
    document: rules.document,
    decode: rules.decode,
    async publish(tx, owner, plan, now, mutation, previous, requestId, restart) {
      await rules.publish?.(tx, owner, plan, now, mutation.action, previous, requestId, restart)
    },
    isMutation: isReviewedAction,
    fallbackTimeZone: (mutation) => mutation.deviceTimeZone,
    next(current, mutation, today) {
      if (mutation.reviewDate !== today) {
        throw new Error('The local date changed. Preview the workout dates again before saving.')
      }
      const decision = rules.evaluate(current, mutation.action, today)
      if (decision.kind === 'hold') throw new Error(decision.reason)
      return decision.plan
    },
  })
}
