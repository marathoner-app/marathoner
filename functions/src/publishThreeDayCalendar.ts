import type { DocumentReference, Transaction } from 'firebase-admin/firestore'
import { HttpsError } from 'firebase-functions/v2/https'
import { openMarathonPlan } from './marathonPlanStore.js'
import { plannedWorkoutFromAdminDocument } from './firestoreCompletedRunDocuments.js'
import { developmentWeekPlanIds, developmentWeekWorkoutId } from '../../src/domain/training/developmentWeekIds.js'
import { evaluateThreeDayCalendar } from '../../src/domain/training/threeDayCalendar.js'
import type { SavedThreeDayCalendar } from '../../src/domain/training/threeDayCalendarAccount.js'
import { personalThreeDayOutings } from '../../src/domain/training/threeDayPersonalCalendar.js'

const planId = developmentWeekPlanIds.threeDay
function stale(): never {
  throw new HttpsError('failed-precondition', 'Your calendar changed. Reopen Plan before reviewing the schedule.')
}

export async function publishThreeDayCalendar(
  tx: Transaction, owner: DocumentReference, next: SavedThreeDayCalendar, now: Date,
  previous: SavedThreeDayCalendar | null,
) {
  const userId = owner.id
  const baseId = next.source === 'trainingReturnWeek' ? developmentWeekPlanIds.returning : developmentWeekPlanIds.learnToRun
  const expectedId = previous ? planId : baseId
  const { start, plan, workouts, timestamp, advanceRevision } = await openMarathonPlan(tx, owner, now, planId, expectedId)
  if (!previous) {
    const calendar = evaluateThreeDayCalendar(next.input)
    await start('Three-day marathon', calendar.startDate!, personalThreeDayOutings(next))
    return
  }
  const action = next.trainingChecks!.at(-1)!.action
  // Recording feedback alone must never revise a workout.
  if (action.kind === 'report') return
  const ref = workouts.doc(developmentWeekWorkoutId(action.targetDate))
  const before = personalThreeDayOutings(previous).find(run => run.date === action.targetDate)
  const workout = plannedWorkoutFromAdminDocument(ref.id, (await tx.get(ref)).data())
  if (!before?.targetDuration || !workout || workout.userId !== userId || workout.planId !== planId ||
      workout.scheduledDate !== action.targetDate || workout.status !== 'planned' ||
      workout.phase !== 'marathon_training' || workout.kind !== before.kind ||
      workout.targetDuration !== before.targetDuration || workout.targetDistance !== undefined) stale()
  tx.update(ref, { targetDurationSeconds: Math.round(action.minutes * 60), updatedAt: timestamp })
  tx.update(plan, { updatedAt: timestamp })
  advanceRevision()
}
