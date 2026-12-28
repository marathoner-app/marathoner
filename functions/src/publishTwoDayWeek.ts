import type { PlanRestart } from './planRestart.js'
import { Timestamp, type DocumentReference, type Transaction } from 'firebase-admin/firestore'
import { HttpsError } from 'firebase-functions/v2/https'
import { developmentWeekPlanIds, developmentWeekWorkoutId } from '../../src/domain/training/developmentWeekIds.js'
import { describeTwoDayRhythm, type SavedTwoDayFoundation, type TwoDayFoundationAction } from '../../src/domain/training/twoDayFoundation.js'
import { createDurationSeconds } from '../../src/domain/training/units.js'
import { plannedWorkoutFromAdminDocument } from './firestoreCompletedRunDocuments.js'
import { publishDevelopmentWeek } from './publishDevelopmentWeek.js'

export async function publishTwoDayWeek(tx: Transaction, owner: DocumentReference, plan: SavedTwoDayFoundation, now: Date, action: TwoDayFoundationAction, _previous: SavedTwoDayFoundation | null, _requestId: string, restart?: PlanRestart) {
  const planId = developmentWeekPlanIds.twoDay
  const { start, rhythm, workouts } = plan.week
  const notes = describeTwoDayRhythm(rhythm)
  const outings = workouts.map(({ date, minutes }) => {
    const targetDuration = createDurationSeconds(minutes * 60)
    return rhythm.kind === 'continuous'
      ? { date, kind: 'run' as const, purpose: 'easy' as const, targetDuration, notes }
      : { date, kind: 'walk_run' as const, targetDuration, notes }
  })

  // Only an explicitly missed outing changes its old calendar status. A linked run takes precedence.
  const missed = action.kind === 'check' ? action.results.filter(result => result.status === 'skipped') : []
  const refs = owner.collection('plans').doc(planId).collection('workouts')
  const pending = await Promise.all(missed.map(async ({ date }) => {
    const ref = refs.doc(developmentWeekWorkoutId(date))
    const workout = plannedWorkoutFromAdminDocument(ref.id, (await tx.get(ref)).data())
    if (!workout || workout.planId !== planId || workout.userId !== owner.id || workout.scheduledDate !== date) {
      throw new HttpsError('failed-precondition', 'Reopen your two-day calendar to check the missed outing.')
    }
    return workout.status === 'planned' ? ref : null
  }))
  await publishDevelopmentWeek(tx, owner, { planId, name: 'Two-day training', phase: 'base_building', start, outings }, now, restart)
  for (const ref of pending) {
    if (ref) tx.update(ref, { status: 'skipped', updatedAt: Timestamp.fromDate(now) })
  }
}
