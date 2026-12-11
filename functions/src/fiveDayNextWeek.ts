import { createHash } from 'node:crypto'
import { HttpsError } from 'firebase-functions/v2/https'
import { canonicalJson } from '../../src/domain/materialCommands/contract.js'
import { dateOnlyInTimeZone, isIanaTimeZone } from '../../src/domain/training/dates.js'
import { elapsedFiveDayFollowup, evaluateFiveDayNextWeek } from '../../src/domain/training/fiveDayNextWeek.js'
import { summarizeFiveDayWeekEvidence } from '../../src/domain/training/fiveDayWeekEvidence.js'
import {
  decodeSavedFiveDayNextWeek, isFiveDayNextWeekApproval, type SavedFiveDayNextWeek,
} from '../../src/services/fiveDayNextWeekDecision.js'
import { fiveDayCalendar, publishDevelopmentWeek } from './publishDevelopmentWeek.js'
import { fiveDayWeekScope } from './fiveDayWeekScope.js'
import { readFiveDayWeekReview } from './fiveDayWeekEvidence.js'
import { checkRehearsalSave, readRehearsalRecord, withRehearsalAccount, type RehearsalPlanCall } from './rehearsalPlanStore.js'

export async function executeFiveDayNextWeek(call: RehearsalPlanCall) {
  const scope = fiveDayWeekScope(call)
  return withRehearsalAccount(scope.request, isFiveDayNextWeekApproval, async (tx, owner, request) => {
    const rehearsals = owner.collection('internalRehearsals')
    const ref = rehearsals.doc(scope.next)
    const { record: saved, receipt } = await readRehearsalRecord(tx, ref, owner.id, 'plan', decodeSavedFiveDayNextWeek)
    if (request.action === 'load') return { plan: saved }

    const { digest, replay } = checkRehearsalSave(saved?.revision ?? 0, receipt, request)
    if (replay) return { plan: saved }
    if (saved) throw new HttpsError('failed-precondition', 'This next week already has an approved schedule.')

    const source = await readFiveDayWeekReview(tx, owner, scope)
    if (!source) throw new HttpsError('failed-precondition', 'Accept the five-day practice week before choosing its next week.')
    const now = call.now?.() ?? new Date()
    if (scope.training) {
      const profile = await tx.get(owner)
      const zone = profile.get('timeZone')
      if (!isIanaTimeZone(zone)) throw new HttpsError('failed-precondition', 'Review your runner profile time zone before choosing the next week.')
      const late = elapsedFiveDayFollowup(source.weekStart, dateOnlyInTimeZone(now, zone))
      if (late) throw new HttpsError('failed-precondition', late)
    }
    const evidence = { ...summarizeFiveDayWeekEvidence(source.plan, source.runs, source.saved?.reports ?? {}),
      revision: source.saved?.revision ?? 0 }
    const { answers, choice, reviewedDigest } = request.mutation
    const week = evaluateFiveDayNextWeek(evidence, answers)[choice]
    if (!week || createHash('sha256').update(canonicalJson([evidence, week])).digest('hex') !== reviewedDigest) {
      throw new HttpsError('aborted', 'The check-in or proposed schedule has changed. Refresh the week and review a new preview.')
    }
    const plan: SavedFiveDayNextWeek = { revision: 1, evidence, answers, choice, week }
    // Preserve the report as approved, independently of subsequent edits and late imports in Track.
    if (scope.training) await publishDevelopmentWeek(tx, owner, fiveDayCalendar(week), now)
    tx.create(ref, { ownerId: owner.id, plan, lastReceipt: { requestId: request.requestId, digest, revision: plan.revision } })
    return { plan }
  })
}
