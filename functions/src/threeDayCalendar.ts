import { HttpsError } from 'firebase-functions/v2/https'
import { returnBaseOpening } from '../../src/domain/training/baseWeekCheck.js'
import { savedBaseBlock } from '../../src/domain/training/baseWeekProgress.js'
import { decodeSavedFirstBaseWeek } from '../../src/domain/training/firstBaseWeekAccount.js'
import { decodeSavedReturnWeek } from '../../src/domain/training/returnWeek.js'
import { isIanaTimeZone, type IanaTimeZone } from '../../src/domain/training/dates.js'
import { THREE_DAY_CALENDAR_VERSION, isThreeDayCalendarInput, type ThreeDayCalendarInput } from '../../src/domain/training/threeDayCalendar.js'
import { acceptThreeDayCalendar, decodeSavedThreeDayCalendar, type ThreeDaySource } from '../../src/domain/training/threeDayCalendarAccount.js'
import { executeRehearsalPlan, type RehearsalPlanCall } from './rehearsalPlanStore.js'

interface Accept {
  version: typeof THREE_DAY_CALENDAR_VERSION
  source: ThreeDaySource
  sourceRevision: number
  input: ThreeDayCalendarInput
  deviceTimeZone: IanaTimeZone
}

function isAcceptance(value: unknown): value is Accept {
  if (!value || typeof value !== 'object' || Object.keys(value).length !== 5) return false
  const m = value as Record<string, unknown>
  return m.version === THREE_DAY_CALENDAR_VERSION && (m.source === 'firstBaseWeek' || m.source === 'returnWeek') &&
    typeof m.sourceRevision === 'number' && Number.isSafeInteger(m.sourceRevision) && m.sourceRevision > 0 &&
    isIanaTimeZone(m.deviceTimeZone) && isThreeDayCalendarInput(m.input)
}

export function executeThreeDayCalendar(call: RehearsalPlanCall) {
  return executeRehearsalPlan(call, {
    document: 'threeDayCalendar', decode: decodeSavedThreeDayCalendar, isMutation: isAcceptance,
    fallbackTimeZone: mutation => mutation.deviceTimeZone,
    async next(current, { input, source, sourceRevision }, today, readSource) {
      if (current) throw new Error('A race calendar is already saved. Reopen it to see the accepted schedule.')
      const base = source === 'firstBaseWeek'
        ? await readSource(source, decodeSavedFirstBaseWeek)
        : await readSource(source, decodeSavedReturnWeek)
      if (!base || base.revision !== sourceRevision) {
        throw new HttpsError('aborted', 'The saved base week changed. Reopen it before accepting the race calendar.')
      }
      const opening = 'input' in base ? base.week : returnBaseOpening(base)
      const block = savedBaseBlock(opening, base)
      if (!block) throw new Error('Confirm your opening rhythm in your saved base weeks first.')
      return acceptThreeDayCalendar(input, source, sourceRevision, block, today)
    },
  })
}
