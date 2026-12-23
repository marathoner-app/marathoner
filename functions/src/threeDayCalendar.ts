import { acceptFourToThree } from './fourToThree.js'
import { HttpsError } from 'firebase-functions/v2/https'
import { returnBaseOpening } from '../../src/domain/training/baseWeekCheck.js'
import { savedBaseBlock } from '../../src/domain/training/baseWeekProgress.js'
import { decodeSavedFirstBaseWeek } from '../../src/domain/training/firstBaseWeekAccount.js'
import { decodeSavedReturnWeek } from '../../src/domain/training/returnWeek.js'
import { isIanaTimeZone, type IanaTimeZone } from '../../src/domain/training/dates.js'
import { THREE_DAY_CALENDAR_VERSION, isThreeDayCalendarInput, type ThreeDayCalendarInput } from '../../src/domain/training/threeDayCalendar.js'
import { isThreeDayTrainingVersion, isThreeDayTrainingAction, type ThreeDayTrainingAction, type ThreeDayTrainingReview } from '../../src/domain/training/threeDayTrainingCheck.js'
import { acceptThreeDayCalendar, applyThreeDayCalendarCheck, decodeSavedThreeDayCalendar, isThreeDaySource, type ThreeDaySource } from '../../src/domain/training/threeDayCalendarAccount.js'
import { personalCalendarHold } from '../../src/domain/training/threeDayPersonalCalendar.js'
import { publishThreeDayCalendar } from './publishThreeDayCalendar.js'
import { executeRehearsalPlan, trainingWeekScope, type RehearsalPlanCall } from './rehearsalPlanStore.js'

interface Accept {
  version: typeof THREE_DAY_CALENDAR_VERSION
  source: ThreeDaySource
  sourceRevision: number
  input: ThreeDayCalendarInput
  deviceTimeZone: IanaTimeZone
}

interface Check {
  version: ThreeDayTrainingReview['version']
  action: ThreeDayTrainingAction
  deviceTimeZone: IanaTimeZone
}

function isMutation(value: unknown): value is Accept | Check {
  if (value && typeof value === 'object' && Object.keys(value).length === 3 && 'version' in value &&
      isThreeDayTrainingVersion(value.version) && 'deviceTimeZone' in value && isIanaTimeZone(value.deviceTimeZone) &&
      'action' in value && isThreeDayTrainingAction(value.action)) return true
  if (!value || typeof value !== 'object' || Object.keys(value).length !== 5) return false
  const m = value as Record<string, unknown>
  return m.version === THREE_DAY_CALENDAR_VERSION && isThreeDaySource(m.source) &&
    typeof m.sourceRevision === 'number' && Number.isSafeInteger(m.sourceRevision) && m.sourceRevision > 0 &&
    isIanaTimeZone(m.deviceTimeZone) && isThreeDayCalendarInput(m.input)
}

export function executeThreeDayCalendar(call: RehearsalPlanCall) {
  const { training, request } = trainingWeekScope(call)
  if (training && !/^127\.0\.0\.1:\d+$/.test(process.env.FIRESTORE_EMULATOR_HOST ?? '')) {
    throw new HttpsError('permission-denied', 'Personal marathon calendars require the local emulator.')
  }
  const data = request.data
  if (training && data && typeof data === 'object' && 'mutation' in data && data.mutation &&
      typeof data.mutation === 'object' && 'kind' in data.mutation && data.mutation.kind === 'finish') {
    return acceptFourToThree(request)
  }
  return executeRehearsalPlan(request, {
    document: training ? 'trainingThreeDayCalendar' : 'threeDayCalendar',
    decode: decodeSavedThreeDayCalendar, isMutation,
    publish: training ? (tx, owner, next, now, _mutation, previous) => publishThreeDayCalendar(tx, owner, next, now, previous) : undefined,
    fallbackTimeZone: mutation => mutation.deviceTimeZone,
    async next(current, mutation, today, readSource) {
      if ('action' in mutation) {
        if (mutation.action.kind === 'date' && !training) throw new Error('Choose your active personal calendar.')
        if (!current) throw new Error('Accept a race calendar before recording a training check-in.')
        return applyThreeDayCalendarCheck(current, mutation.action, today)
      }
      const { input, source, sourceRevision } = mutation
      if (current) throw new Error('A race calendar is already saved. Reopen it to see the accepted schedule.')
      if (training ? source !== 'trainingReturnWeek' && source !== 'trainingFirstBaseWeek' : source === 'trainingReturnWeek') {
        throw new HttpsError('invalid-argument', 'Reopen your own base calendar before accepting.')
      }
      const base = source === 'returnWeek' || source === 'trainingReturnWeek'
        ? await readSource(source, decodeSavedReturnWeek)
        : await readSource(source, decodeSavedFirstBaseWeek)
      if (!base || base.revision !== sourceRevision) {
        throw new HttpsError('aborted', 'The saved base week changed. Reopen it before accepting the race calendar.')
      }
      const opening = 'input' in base ? base.week : returnBaseOpening(base)
      const block = savedBaseBlock(opening, base)
      if (!block) throw new Error('Confirm your opening rhythm in your saved base weeks first.')
      const plan = acceptThreeDayCalendar(input, source, sourceRevision, block, today)
      if (training) {
        if ('input' in base && !base.source) throw new Error('Use your personal base training to start this calendar.')
        const hold = personalCalendarHold(block, input, today)
        if (hold) throw new Error(hold)
      }
      return plan
    },
  })
}
