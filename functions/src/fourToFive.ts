import { HttpsError } from 'firebase-functions/v2/https'
import { addDays } from '../../src/domain/training/rehearsalWeekCalendar.js'
import { developmentWeekPlanIds as ids } from '../../src/domain/training/developmentWeekIds.js'
import { decodePersonalFourDay } from '../../src/domain/training/fourDayPersonal.js'
import { compareFourToFive } from '../../src/domain/training/fourToFive.js'
import {
  decodeRace, fiveDayRaceOutings, fiveDayVersion, isFourToFiveStart, type FourToFiveStart, type SavedFiveDayRace,
} from '../../src/domain/training/fiveDayPersonalCalendar.js'
import { readFourDayFacts } from './fourDayTraining.js'
import { openMarathonPlan } from './marathonPlanStore.js'
import { checkRehearsalSave, readRehearsalRecord, trainingWeekScope, withRehearsalAccount, type RehearsalPlanCall } from './rehearsalPlanStore.js'

// A split can start with a fresh routine or replace the runner's four-day base.
// All subsequent reports go through the ordinary five-day calendar.
export async function executeFourToFive(call: RehearsalPlanCall) {
  const scope = trainingWeekScope(call)
  if (!scope.training || !/^127\.0\.0\.1:\d+$/.test(process.env.FIRESTORE_EMULATOR_HOST ?? '')) {
    throw new HttpsError('permission-denied', 'Use the local training calendar.')
  }
  return withRehearsalAccount<FourToFiveStart, { plan: SavedFiveDayRace }>(
    scope.request, isFourToFiveStart, async (tx, owner, request) => {
      if (request.action !== 'save') throw new HttpsError('invalid-argument', 'Review the split before accepting.')
      const records = owner.collection('internalRehearsals')
      const ref = records.doc('trainingFiveDayMarathon')
      const { record: prior, receipt } = await readRehearsalRecord(tx, ref, owner.id, 'plan', decodeRace)
      const check = checkRehearsalSave(prior?.revision ?? 0, receipt, request)
      if (check.replay && prior) return { plan: prior }
      const { record: source } = await readRehearsalRecord(tx, records.doc('trainingFourDay'), owner.id, 'plan', decodePersonalFourDay)
      const action = request.mutation
      if (prior || source?.race || action.sourceRevision !== (source?.revision ?? 0)) {
        throw new HttpsError('failed-precondition', 'Your calendar changed. Reopen Training Check.')
      }
      const now = call.now?.() ?? new Date()
      const facts = await readFourDayFacts(tx, owner, source, now)
      if (action.digest !== facts.digest) throw new HttpsError('failed-precondition', 'Your routine or recent runs changed.')
      const { calendar, ready } = compareFourToFive(facts, action)
      if (!ready || !calendar || (source?.base && facts.today < addDays(source.base.start, 6))) {
        throw new HttpsError('failed-precondition', 'Review your week, dates and recovery before adding Wednesday.')
      }
      const store = await openMarathonPlan(tx, owner, now, ids.fiveDayMarathon, source?.base ? ids.fourBase : null)
      const plan: SavedFiveDayRace = { version: fiveDayVersion, revision: 1, accepted: action, reports: [], pickups: null }
      await store.start('Five-day marathon', calendar.startDate, fiveDayRaceOutings(plan))
      tx.set(ref, { ownerId: owner.id, plan, lastReceipt: { requestId: request.requestId, digest: check.digest, revision: 1 } })
      return { plan }
    })
}
