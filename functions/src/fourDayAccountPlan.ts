import {
  decodeSavedFourDayPlan,
  isFourDayMutation,
  nextFourDayPlan,
} from '../../src/domain/training/fourDayAccountPlan.js'
import { executeRehearsalPlan, type RehearsalPlanCall } from './rehearsalPlanStore.js'

export function executeFourDayAccountPlan(call: RehearsalPlanCall) {
  return executeRehearsalPlan(call, {
    document: 'fourDay',
    decode: decodeSavedFourDayPlan,
    isMutation: isFourDayMutation,
    next: nextFourDayPlan,
  })
}
