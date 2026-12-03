import {
  acceptedFirstBaseWeek,
  decodeSavedFirstBaseWeek,
  isFirstBaseWeekMutation,
} from '../../src/domain/training/firstBaseWeekAccount.js'
import { executeRehearsalPlan, type RehearsalPlanCall } from './rehearsalPlanStore.js'

export function executeFirstBaseWeek(call: RehearsalPlanCall) {
  return executeRehearsalPlan(call, {
    document: 'firstBaseWeek',
    decode: decodeSavedFirstBaseWeek,
    isMutation: isFirstBaseWeekMutation,
    fallbackTimeZone: (mutation) => mutation.deviceTimeZone,
    next(current, { acceptance }, today) {
      if (acceptance.reviewDate !== today) {
        throw new Error('The check-in date has changed. Review your recent weeks and preview the dates again.')
      }
      return acceptedFirstBaseWeek(acceptance, (current?.revision ?? 0) + 1)
    },
  })
}
