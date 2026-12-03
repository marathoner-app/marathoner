import {
  acceptedFirstBaseWeek,
  acceptedFirstBaseWeekCheck,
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
    next(current, mutation, today) {
      const reviewDate = 'acceptance' in mutation ? mutation.acceptance.reviewDate : mutation.reviewDate
      if (reviewDate !== today) {
        throw new Error('The check-in date has changed. Review your recent weeks and preview the dates again.')
      }
      if ('check' in mutation) {
        if (!current) throw new Error('Accept a first base week before reviewing its outings.')
        return acceptedFirstBaseWeekCheck(current, mutation.check, today)
      }
      if (current?.followUp) {
        throw new Error('A follow-up is already saved for this base week. Reopen your saved schedule.')
      }
      return acceptedFirstBaseWeek(mutation.acceptance, (current?.revision ?? 0) + 1)
    },
  })
}
