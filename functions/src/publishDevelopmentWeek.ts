import { Timestamp, type DocumentReference, type Transaction } from 'firebase-admin/firestore'
import { HttpsError } from 'firebase-functions/v2/https'
import { createUtcDateTime, type DateOnly } from '../../src/domain/training/dates.js'
import { developmentWeekPlanIds, developmentWeekWorkoutId } from '../../src/domain/training/developmentWeekIds.js'
import { createUserId, type TrainingPlanId } from '../../src/domain/training/identifiers.js'
import type { SavedLearnToRun } from '../../src/domain/training/learnToRun.js'
import { addDays } from '../../src/domain/training/rehearsalWeekCalendar.js'
import type { PlannedWorkout, TrainingPlan, Weekday } from '../../src/domain/training/types.js'
import { createDurationSeconds, milesToMeters } from '../../src/domain/training/units.js'
import { TRAINING_SCHEMA_VERSION } from '../../src/persistence/trainingSchema.js'
import { plannedWorkoutAdminDocument, plannedWorkoutFromAdminDocument, trainingPlanFromAdminDocument } from './firestoreCompletedRunDocuments.js'
import { parseActivePlanState, trainingPlanDocument } from './firestorePlanApprovalStore.js'
import { ACTIVE_PLAN_STATE_SCHEMA_VERSION } from './planApprovalPersistenceProjection.js'

interface Week {
  planId: TrainingPlanId
  name: string
  start: DateOnly
  outings: readonly ({
    date: DateOnly
  } & (
    | { kind: 'walk_run'; seconds: number; notes: string }
    | { kind: 'run'; miles: number; purpose: 'easy' | 'long' }
  ))[]
}

export function learnToRunCalendar(plan: SavedLearnToRun): Week {
  const { week } = plan
  const notes = `Walk 5 min to warm up. Repeat ${week.repetitions} times: run ${week.runSeconds} seconds, then walk ${week.walkSeconds} seconds. Walk 5 min to cool down.`
  return { planId: developmentWeekPlanIds.learnToRun, name: 'Run/walk training', start: week.start,
    outings: week.workouts.map(({ date }) => ({ date, kind: 'walk_run', seconds: week.totalSeconds, notes })) }
}

export function fiveDayCalendar(week: { startDate: DateOnly; days: readonly { date: DateOnly; day: Weekday; miles: number }[] }): Week {
  return { planId: developmentWeekPlanIds.fiveDay, name: 'Five-day training', start: week.startDate,
    outings: week.days.filter(day => day.miles > 0).map(day => ({
      date: day.date, kind: 'run', miles: day.miles, purpose: day.day === 'sunday' ? 'long' : 'easy',
    })) }
}

// These writes share the same transaction and receipt as the runner's explicit approval.
// Every dated outing keeps its ID across changes; completed workouts remain the source for Track links.
export async function publishDevelopmentWeek(tx: Transaction, owner: DocumentReference, week: Week, now: Date) {
  const planRef = owner.collection('plans').doc(week.planId)
  const stateRef = owner.collection('planState').doc('active')
  const refs = week.outings.map(({ date }) => planRef.collection('workouts').doc(developmentWeekWorkoutId(date)))
  const [stateSnapshot, activePlans, planSnapshot, workoutSnapshots] = await Promise.all([
    tx.get(stateRef), tx.get(owner.collection('plans').where('status', '==', 'active')),
    tx.get(planRef), tx.getAll(...refs),
  ])
  const state = parseActivePlanState(stateSnapshot.data(), owner.id)
  if ((state && state.activePlanId !== week.planId) || activePlans.docs.some(plan => plan.id !== week.planId)) {
    throw new HttpsError('failed-precondition', 'You already have an active training plan. Open Plan to review it.')
  }
  // Protect an archived plan, an unexpected document at the reserved ID, and a pointer whose plan is missing.
  const stored = trainingPlanFromAdminDocument(planRef.id, planSnapshot.data())
  if (Boolean(stored) !== Boolean(state) || (stored && (stored.userId !== owner.id || stored.status !== 'active'
    || planSnapshot.get('developmentWeekSource') !== week.planId))) {
    throw new HttpsError('failed-precondition', 'The active training plan needs review before publishing another week.')
  }
  const timestamp = createUtcDateTime(now.toISOString())
  const userId = createUserId(owner.id)
  const end = addDays(week.start, 6)
  const plan: TrainingPlan = { ...stored, id: week.planId, userId, name: week.name, status: 'active',
    startDate: stored && stored.startDate < week.start ? stored.startDate : week.start,
    endDate: stored?.endDate && stored.endDate > end ? stored.endDate : end,
    createdAt: stored?.createdAt ?? timestamp, updatedAt: timestamp }
  for (const [index, outing] of week.outings.entries()) {
    const ref = refs[index]
    const previous = plannedWorkoutFromAdminDocument(ref.id, workoutSnapshots[index].data())
    if (previous && (!stored || previous.userId !== owner.id || previous.planId !== week.planId
      || previous.scheduledDate !== outing.date || previous.kind !== outing.kind)) {
      throw new HttpsError('failed-precondition', 'A dated workout needs review before updating the calendar.')
    }
    const base = { id: developmentWeekWorkoutId(outing.date), planId: week.planId, userId, scheduledDate: outing.date,
      createdAt: previous?.createdAt ?? timestamp, updatedAt: timestamp, status: 'planned' as const }
    const workout: PlannedWorkout = outing.kind === 'walk_run'
      ? { ...base, phase: 'learn_to_run', kind: 'walk_run', notes: outing.notes, targetDuration: createDurationSeconds(outing.seconds) }
      : { ...base, phase: 'base_building', kind: 'run', purpose: outing.purpose, targetDistance: milesToMeters(outing.miles) }
    if (previous?.kind === workout.kind && previous.targetDistance === workout.targetDistance
      && previous.targetDuration === workout.targetDuration && previous.notes === workout.notes) continue
    if (previous && previous.status !== 'planned') {
      throw new HttpsError('failed-precondition', 'This change would rewrite an outing already completed or skipped. Review the week.')
    }
    tx.set(ref, plannedWorkoutAdminDocument(workout))
  }
  const revision = (state?.activePlanRevision ?? 0) + 1
  if (!Number.isSafeInteger(revision)) throw new HttpsError('failed-precondition', 'The active plan revision needs review.')
  // Keep any metadata added to this calendar by a later reader or writer.
  tx.set(planRef, { ...trainingPlanDocument(plan), developmentWeekSource: week.planId }, { merge: true })
  tx.set(stateRef, { schemaVersion: ACTIVE_PLAN_STATE_SCHEMA_VERSION, trainingSchemaVersion: TRAINING_SCHEMA_VERSION,
    userId, activePlanId: week.planId, activePlanRevision: revision,
    approvedAt: stateSnapshot.get('approvedAt') ?? Timestamp.fromDate(now), updatedAt: Timestamp.fromDate(now) })
}
