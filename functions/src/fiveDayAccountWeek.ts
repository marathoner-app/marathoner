import {
  decodeSavedFiveDayAccountWeek,
  isFiveDayAccountMutation,
  nextFiveDayAccountWeek,
} from '../../src/domain/training/fiveDayAccountWeek.js'
import { executeRehearsalPlan, type RehearsalPlanCall } from './rehearsalPlanStore.js'

export function executeFiveDayAccountWeek(call: RehearsalPlanCall) {
  return executeRehearsalPlan(call, {
    document: 'fiveDayWeek',
    decode: decodeSavedFiveDayAccountWeek,
    isMutation: isFiveDayAccountMutation,
    next: nextFiveDayAccountWeek,
  })
}
