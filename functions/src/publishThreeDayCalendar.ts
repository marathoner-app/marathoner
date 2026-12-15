import { Timestamp, type DocumentReference, type Transaction } from 'firebase-admin/firestore'
import { HttpsError } from 'firebase-functions/v2/https'
import { createUtcDateTime } from '../../src/domain/training/dates.js'
import { developmentWeekPlanIds, developmentWeekWorkoutId } from '../../src/domain/training/developmentWeekIds.js'
import { createUserId } from '../../src/domain/training/identifiers.js'
import { evaluateThreeDayCalendar } from '../../src/domain/training/threeDayCalendar.js'
import type { SavedThreeDayCalendar } from '../../src/domain/training/threeDayCalendarAccount.js'
import { personalThreeDayOutings } from '../../src/domain/training/threeDayPersonalCalendar.js'
import { TRAINING_SCHEMA_VERSION } from '../../src/persistence/trainingSchema.js'
import { plannedWorkoutAdminDocument, plannedWorkoutFromAdminDocument, trainingPlanFromAdminDocument } from './firestoreCompletedRunDocuments.js'
import { parseActivePlanState, trainingPlanDocument } from './firestorePlanApprovalStore.js'
import { ACTIVE_PLAN_STATE_SCHEMA_VERSION } from './planApprovalPersistenceProjection.js'

const planId = developmentWeekPlanIds.threeDay
function stale(): never {
  throw new HttpsError('failed-precondition', 'Your calendar changed. Reopen Plan before reviewing the schedule.')
}

export async function publishThreeDayCalendar(
  tx: Transaction, owner: DocumentReference, next: SavedThreeDayCalendar, now: Date,
  previous: SavedThreeDayCalendar | null,
) {
  const userId = createUserId(owner.id)
  const baseId = next.source === 'trainingReturnWeek' ? developmentWeekPlanIds.returning : developmentWeekPlanIds.learnToRun
  const expectedId = previous ? planId : baseId
  const plans = owner.collection('plans')
  const plan = plans.doc(planId)
  const workouts = plan.collection('workouts')
  const stateRef = owner.collection('planState').doc('active')
  const [stateDoc, active] = await Promise.all([tx.get(stateRef), tx.get(plans.where('status', '==', 'active'))])
  const state = parseActivePlanState(stateDoc.data(), userId)
  const current = active.docs[0]
  if (!state || state.activePlanId !== expectedId || active.size !== 1 || current.id !== expectedId ||
      current.get('developmentWeekSource') !== expectedId) stale()
  const stored = trainingPlanFromAdminDocument(current.id, current.data())
  if (!stored || stored.userId !== userId || !stored.endDate) stale()
  const timestamp = Timestamp.fromDate(now)
  const updatedAt = createUtcDateTime(now.toISOString())
  if (!previous) {
    const calendar = evaluateThreeDayCalendar(next.input)
    const startDate = calendar.startDate!
    const endDate = calendar.weeks.at(-1)!.workouts.at(-1)!.date
    const [existing, orphan] = await Promise.all([tx.get(plan), tx.get(workouts.limit(1))])
    if (existing.exists || !orphan.empty || stored.endDate >= calendar.weeks[0].workouts[0].date) stale()
    // Archive only the base plan header. Earlier workouts and run links keep their original IDs.
    tx.update(current.ref, { status: 'archived', updatedAt: timestamp })
    tx.create(plan, { ...trainingPlanDocument({
      id: planId, userId, name: 'Three-day marathon', startDate, endDate, targetRaceDate: endDate,
      status: 'active', createdAt: updatedAt, updatedAt,
    }), developmentWeekSource: planId })
    for (const { date, ...outing } of personalThreeDayOutings(next)) {
      const id = developmentWeekWorkoutId(date)
      tx.create(workouts.doc(id), plannedWorkoutAdminDocument({
        ...outing, id, userId, planId, scheduledDate: date, status: 'planned', phase: 'marathon_training',
        createdAt: updatedAt, updatedAt,
      }))
    }
  } else {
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
  }
  const revision = state.activePlanRevision + 1
  if (!Number.isSafeInteger(revision)) stale()
  tx.set(stateRef, { schemaVersion: ACTIVE_PLAN_STATE_SCHEMA_VERSION, trainingSchemaVersion: TRAINING_SCHEMA_VERSION,
    userId, activePlanId: planId, activePlanRevision: revision,
    approvedAt: previous ? stateDoc.get('approvedAt') : timestamp, updatedAt: timestamp })
}
