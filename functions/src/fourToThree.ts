import { HttpsError } from 'firebase-functions/v2/https'
import { addDays } from '../../src/domain/training/rehearsalWeekCalendar.js'
import { developmentWeekPlanIds as ids } from '../../src/domain/training/developmentWeekIds.js'
import { decodePersonalFourDay } from '../../src/domain/training/fourDayPersonal.js'
import { compareFourToThree, isFourToThreeStart, type FourToThreeStart } from '../../src/domain/training/fourToThree.js'
import { decodeSavedThreeDayCalendar, type SavedThreeDayCalendar } from '../../src/domain/training/threeDayCalendarAccount.js'
import { personalThreeDayOutings } from '../../src/domain/training/threeDayPersonalCalendar.js'
import { readFourDayFacts } from './fourDayTraining.js'
import { openMarathonPlan } from './marathonPlanStore.js'
import { checkRehearsalSave, readRehearsalRecord, withRehearsalAccount, type RehearsalPlanCall } from './rehearsalPlanStore.js'

// Write the same calendar record the ordinary three-day Training Check reads.
// Retain the earlier training records and links when the runner leaves base.
export function acceptFourToThree(call: RehearsalPlanCall) {
  if (process.env.GCLOUD_PROJECT !== 'demo-marathoner' || !/^127\.0\.0\.1:\d+$/.test(process.env.FIRESTORE_EMULATOR_HOST ?? '')) {
    throw new HttpsError('permission-denied', 'Use the local demo calendar.')
  }
  return withRehearsalAccount<FourToThreeStart, { plan: SavedThreeDayCalendar }>(
    call, isFourToThreeStart, async (tx, owner, request) => {
      if (request.action !== 'save') throw new HttpsError('invalid-argument', 'Review your calendar before accepting.')
      const records = owner.collection('internalRehearsals')
      const ref = records.doc('trainingThreeDayCalendar')
      const { record: prior, receipt } = await readRehearsalRecord(tx, ref, owner.id, 'plan', decodeSavedThreeDayCalendar)
      const check = checkRehearsalSave(prior?.revision ?? 0, receipt, request)
      if (check.replay && prior) return { plan: prior }
      const { record: source } = await readRehearsalRecord(tx, records.doc('trainingFourDay'), owner.id, 'plan', decodePersonalFourDay)
      const now = call.now?.() ?? new Date()
      const facts = await readFourDayFacts(tx, owner, source, now)
      const action = request.mutation
      if (prior || source?.race || action.sourceRevision !== (source?.revision ?? 0) || facts.digest !== action.digest ||
          (source?.base && facts.today < addDays(source.base.start, 6))) {
        throw new HttpsError('failed-precondition', 'Your calendar or recent training changed. Reopen Training Check.')
      }
      const { calendar, plan } = compareFourToThree(facts, action)
      if (!plan || !calendar.startDate) throw new HttpsError('failed-precondition', 'Review your two weeks, recovery and race date.')
      const store = await openMarathonPlan(tx, owner, now, ids.threeDay, source?.base ? ids.fourBase : null)
      await store.start('Three-day marathon', calendar.startDate, personalThreeDayOutings(plan))
      tx.set(ref, { ownerId: owner.id, plan, lastReceipt: { requestId: request.requestId, digest: check.digest, revision: 1 } })
      return { plan }
    })
}
