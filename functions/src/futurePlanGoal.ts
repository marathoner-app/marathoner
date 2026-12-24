import { trackWeeks, weekIssue } from '../../src/domain/training/fourDayHistory.js'
import { HttpsError } from 'firebase-functions/v2/https'
import { decodeGoal, isFuturePlanGoal, type FuturePlanGoal, type SavedGoal } from '../../src/domain/training/futurePlanGoal.js'
import { decodePersonalFourDay } from '../../src/domain/training/fourDayPersonal.js'
import { readFourDayFacts } from './fourDayTraining.js'
import { checkRehearsalSave, readRehearsalRecord, trainingWeekScope, withRehearsalAccount, type RehearsalPlanCall } from './rehearsalPlanStore.js'

export async function executeFuturePlanGoal(call: RehearsalPlanCall) {
  const scope = trainingWeekScope(call)
  if (!scope.training || process.env.GCLOUD_PROJECT !== 'demo-marathoner' ||
      !/^127\.0\.0\.1:\d+$/.test(process.env.FIRESTORE_EMULATOR_HOST ?? '')) {
    throw new HttpsError('permission-denied', 'Future goals require the local demo.')
  }
  return withRehearsalAccount<FuturePlanGoal, { goal: SavedGoal | null }>(
    scope.request, isFuturePlanGoal, async (tx, owner, request) => {
      const records = owner.collection('internalRehearsals')
      const ref = records.doc('futurePlanGoal')
      const { record, receipt } = await readRehearsalRecord(tx, ref, owner.id, 'goal', decodeGoal)
      if (request.action === 'load') return { goal: record }
      const revision = record?.revision ?? 0
      const check = checkRehearsalSave(revision, receipt, request)
      if (check.replay) return { goal: record }
      const comparison = request.mutation.comparison
      if (comparison) {
        const { record: source } = await readRehearsalRecord(tx, records.doc('trainingFourDay'), owner.id, 'plan', decodePersonalFourDay)
        const facts = await readFourDayFacts(tx, owner, source, call.now?.() ?? new Date())
        if (weekIssue(facts, comparison.history, comparison.weeks ?? trackWeeks(facts)) ||
            source?.race || facts.hold || (source?.revision ?? 0) !== comparison.sourceRevision || facts.digest !== comparison.digest) {
          throw new HttpsError('failed-precondition', 'Your training changed. Reopen the comparison.')
        }
      }
      // Clearing keeps a revision so an old tab cannot silently bring a goal back.
      const goal = { ...request.mutation, revision: revision + 1 }
      tx.set(ref, { ownerId: owner.id, goal, lastReceipt: { requestId: request.requestId, digest: check.digest, revision: goal.revision } })
      return { goal }
    })
}
