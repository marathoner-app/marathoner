import { isMarathonOutcome } from '../../src/domain/training/marathonResult.js'
import { Timestamp, type DocumentReference, type Transaction } from 'firebase-admin/firestore'
import { HttpsError } from 'firebase-functions/v2/https'
import { createUtcDateTime, type DateOnly } from '../../src/domain/training/dates.js'
import { developmentWeekWorkoutId } from '../../src/domain/training/developmentWeekIds.js'
import { createUserId, type TrainingPlanId } from '../../src/domain/training/identifiers.js'
import { TRAINING_SCHEMA_VERSION } from '../../src/persistence/trainingSchema.js'
import { plannedWorkoutAdminDocument, plannedWorkoutFromAdminDocument, trainingPlanFromAdminDocument } from './firestoreCompletedRunDocuments.js'
import { parseActivePlanState, trainingPlanDocument } from './firestorePlanApprovalStore.js'
import { ACTIVE_PLAN_STATE_SCHEMA_VERSION } from './planApprovalPersistenceProjection.js'

import type { RunWorkout, WalkRunWorkout } from '../../src/domain/training/types.js'

type Outing = { date: DateOnly } & (Pick<RunWorkout, 'kind' | 'purpose' | 'targetDistance' | 'targetDuration' | 'notes'> |
  Pick<WalkRunWorkout, 'kind' | 'targetDuration' | 'notes'>)

function stale(): never {
  throw new HttpsError('failed-precondition', 'Your calendar changed. Reopen Plan before reviewing the schedule.')
}

export async function openMarathonPlan(
  tx: Transaction, owner: DocumentReference, now: Date, planId: TrainingPlanId, expectedId: TrainingPlanId | null,
) {
  const userId = createUserId(owner.id)
  const plans = owner.collection('plans')
  const plan = plans.doc(planId)
  const workouts = plan.collection('workouts')
  const stateRef = owner.collection('planState').doc('active')
  const [stateDoc, active] = await Promise.all([tx.get(stateRef), tx.get(plans.where('status', '==', 'active'))])
  const state = parseActivePlanState(stateDoc.data(), userId)
  const current = active.docs[0]
  if (expectedId === null) {
    if (stateDoc.exists || !active.empty) stale()
  } else if (!state || state.activePlanId !== expectedId || active.size !== 1 || current.id !== expectedId ||
      current.get('developmentWeekSource') !== expectedId) stale()
  const stored = current && trainingPlanFromAdminDocument(current.id, current.data())
  if (current && (!stored || stored.userId !== userId || !stored.endDate)) stale()
  const priorEnd = stored?.endDate
  const priorRevision = state?.activePlanRevision ?? 0
  const timestamp = Timestamp.fromDate(now)
  const updatedAt = createUtcDateTime(now.toISOString())

  function advanceRevision() {
    const revision = priorRevision + 1
    if (!Number.isSafeInteger(revision)) stale()
    tx.set(stateRef, { schemaVersion: ACTIVE_PLAN_STATE_SCHEMA_VERSION, trainingSchemaVersion: TRAINING_SCHEMA_VERSION,
      userId, activePlanId: planId, activePlanRevision: revision,
      approvedAt: expectedId === planId ? stateDoc.get('approvedAt') : timestamp, updatedAt: timestamp })
  }

  async function start(name: string, startDate: DateOnly, outings: readonly Outing[]) {
    const endDate = outings.at(-1)!.date
    const [existing, orphan] = await Promise.all([tx.get(plan), tx.get(workouts.limit(1))])
    if (existing.exists || !orphan.empty || (priorEnd && priorEnd >= outings[0].date)) stale()
    // Archive only the base plan header. Earlier workouts and run links keep their original IDs.
    if (current) tx.update(current.ref, { status: 'archived', updatedAt: timestamp })
    tx.create(plan, { ...trainingPlanDocument({
      id: planId, userId, name, startDate, endDate, targetRaceDate: endDate,
      status: 'active', createdAt: updatedAt, updatedAt,
    }), developmentWeekSource: planId })
    for (const { date, ...outing } of outings) {
      const id = developmentWeekWorkoutId(date)
      tx.create(workouts.doc(id), plannedWorkoutAdminDocument({
        ...outing, id, userId, planId, scheduledDate: date, status: 'planned', phase: 'marathon_training',
        createdAt: updatedAt, updatedAt,
      }))
    }
    advanceRevision()
  }

  // Keep the active calendar readable and its original run links intact. Recording
  // a result updates only its summary, never the workout or its completion guard.
  async function recordResult(raceDate: DateOnly, outcome: unknown) {
    if (expectedId !== planId || stored?.endDate !== raceDate || stored.targetRaceDate !== raceDate ||
        current.get('raceOutcome') !== undefined || !isMarathonOutcome(outcome)) stale()
    const id = developmentWeekWorkoutId(raceDate)
    const race = plannedWorkoutFromAdminDocument(id, (await tx.get(workouts.doc(id))).data())
    if (!race || race.userId !== userId || race.planId !== planId || race.kind !== 'run' ||
        race.purpose !== 'race' || race.scheduledDate !== raceDate || race.targetDistance !== 42195 ||
        race.status === 'skipped') stale()
    tx.update(plan, { raceOutcome: outcome, updatedAt: timestamp })
  }

  return { start, advanceRevision, workouts, plan, timestamp, recordResult }
}
