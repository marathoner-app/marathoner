import type { PlanRestart } from './planRestart.js'
import { fiveDayCalendarTargets } from '../../src/domain/training/fiveDayOptional.js'
import { Timestamp, type DocumentReference, type Transaction } from 'firebase-admin/firestore'
import { HttpsError } from 'firebase-functions/v2/https'
import { createUtcDateTime, type DateOnly } from '../../src/domain/training/dates.js'
import { developmentWeekPlanIds, developmentWeekWorkoutId } from '../../src/domain/training/developmentWeekIds.js'
import { createUserId, type TrainingPlanId } from '../../src/domain/training/identifiers.js'
import { baseOutingDurationSeconds, learnToRunBookendMinutes, type SavedLearnToRun } from '../../src/domain/training/learnToRun.js'
import type { SavedFirstBaseWeek } from '../../src/domain/training/firstBaseWeekAccount.js'
import { baseCalendarStart } from '../../src/domain/training/baseWeekCheck.js'
import { savedBaseBlock } from '../../src/domain/training/baseWeekProgress.js'
import { addDays } from '../../src/domain/training/rehearsalWeekCalendar.js'
import type { PlannedWorkout, RunWorkout, TrainingPlan, WalkRunWorkout } from '../../src/domain/training/types.js'
import { createDurationSeconds, milesToMeters } from '../../src/domain/training/units.js'
import { TRAINING_SCHEMA_VERSION } from '../../src/persistence/trainingSchema.js'
import { plannedWorkoutAdminDocument, plannedWorkoutFromAdminDocument, trainingPlanFromAdminDocument } from './firestoreCompletedRunDocuments.js'
import { parseActivePlanState, trainingPlanDocument } from './firestorePlanApprovalStore.js'
import { ACTIVE_PLAN_STATE_SCHEMA_VERSION } from './planApprovalPersistenceProjection.js'

interface Week {
  planId: TrainingPlanId
  name: string
  phase: 'learn_to_run' | 'base_building'
  start: DateOnly
  completedDate?: DateOnly
  outings: readonly ({ date: DateOnly } & (
    | Pick<WalkRunWorkout, 'kind' | 'notes' | 'targetDuration'>
    | Pick<RunWorkout, 'kind' | 'notes' | 'targetDuration' | 'targetDistance' | 'purpose'>
  ))[]
}

export function learnToRunCalendar(plan: SavedLearnToRun): Week {
  const { week } = plan
  const notes = `Walk 5 min to warm up. Repeat ${week.repetitions} times: run ${week.runSeconds} seconds, then walk ${week.walkSeconds} seconds. Walk 5 min to cool down.`
  return { planId: developmentWeekPlanIds.learnToRun, name: 'Run/walk training', phase: 'learn_to_run', start: week.start,
    outings: week.workouts.map(({ date }) => ({ date, kind: 'walk_run', targetDuration: createDurationSeconds(week.totalSeconds), notes })) }
}

export function fiveDayCalendar(week: Parameters<typeof fiveDayCalendarTargets>[0]): Week {
  return { planId: developmentWeekPlanIds.fiveDay, name: 'Five-day training', phase: 'base_building', start: week.startDate,
    outings: fiveDayCalendarTargets(week).map(day => ({
      date: day.date, kind: 'run', targetDistance: milesToMeters(day.miles), purpose: day.day === 'sunday' ? 'long' : 'easy',
    })) }
}

export function baseWeekCalendar(plan: SavedFirstBaseWeek): Week {
  const progress = savedBaseBlock(plan.week, plan)
  const week = progress?.week ?? plan.week
  const start = baseCalendarStart(plan.weekStart, plan.week, week)
  return {
    planId: developmentWeekPlanIds.learnToRun, name: 'Base building', phase: 'base_building', start,
    outings: week.workouts.map(({ date, minutes, longer }) => {
      const blockSeconds = Math.round(minutes * 60)
      const reported = plan.source && 'kind' in plan.source
      const targetDuration = createDurationSeconds(reported ? blockSeconds : baseOutingDurationSeconds(minutes))
      const duration = blockSeconds % 60 === 0 ? `${blockSeconds / 60} min` : `${Math.floor(blockSeconds / 60)} min ${blockSeconds % 60} sec`
      const rhythm = week.mode.kind === 'run_walk'
        ? `Alternate ${week.mode.runSeconds} seconds running and ${week.mode.walkSeconds} seconds walking for ${duration}.`
        : `Run easy for ${duration}.`
      const notes = reported ? rhythm : `Walk ${learnToRunBookendMinutes} min to warm up. ${rhythm} Walk ${learnToRunBookendMinutes} min to cool down.`
      return week.mode.kind === 'run_walk'
        ? { date, kind: 'walk_run', targetDuration, notes }
        : { date, kind: 'run', purpose: longer ? 'long' : 'easy', targetDuration, notes }
    }),
  }
}

// These writes share the same transaction and receipt as the runner's explicit approval.
// Every dated outing keeps its ID across changes; completed workouts remain the source for Track links.
export async function publishDevelopmentWeek(tx: Transaction, owner: DocumentReference, week: Week, now: Date, restart?: PlanRestart) {
  const planRef = owner.collection('plans').doc(week.planId)
  const stateRef = owner.collection('planState').doc('active')
  const refs = week.outings.map(({ date }) => planRef.collection('workouts').doc(developmentWeekWorkoutId(date)))
  const [stateSnapshot, activePlans, planSnapshot, workoutSnapshots] = await Promise.all([
    tx.get(stateRef), tx.get(owner.collection('plans').where('status', '==', 'active')),
    tx.get(planRef), tx.getAll(...refs),
  ])
  const state = parseActivePlanState(stateSnapshot.data(), owner.id)
  if (!restart && ((state && state.activePlanId !== week.planId) || activePlans.docs.some(plan => plan.id !== week.planId))) {
    throw new HttpsError('failed-precondition', 'You already have an active training plan. Open Plan to review it.')
  }
  // Protect an archived plan, an unexpected document at the reserved ID, and a pointer whose plan is missing.
  if (restart && !planSnapshot.exists) {
    const orphan = await tx.get(planRef.collection('workouts').limit(1))
    if (!orphan.empty) throw new HttpsError('failed-precondition', 'Review the previous calendar before starting over.')
  }
  const stored = restart ? null : trainingPlanFromAdminDocument(planRef.id, planSnapshot.data())
  if (Boolean(stored) !== Boolean(!restart && state) || (stored && (stored.userId !== owner.id || stored.status !== 'active'
    || planSnapshot.get('developmentWeekSource') !== week.planId))) {
    throw new HttpsError('failed-precondition', 'The active training plan needs review before publishing another week.')
  }
  const baseHandoff = week.planId === developmentWeekPlanIds.learnToRun && week.phase === 'base_building'
  const baseAlreadyStarted = !restart && planSnapshot.get('developmentWeekPhase') === 'base_building'
  if (baseAlreadyStarted && week.phase === 'learn_to_run') {
    throw new HttpsError('failed-precondition', 'Your base-building week is active. Open Training Check to review it.')
  }
  const timestamp = createUtcDateTime(now.toISOString())
  const userId = createUserId(owner.id)
  const end = addDays(week.start, 6)
  const plan: TrainingPlan = { ...stored, id: week.planId, userId, name: week.name, status: 'active',
    startDate: stored && stored.startDate < week.start ? stored.startDate : week.start,
    endDate: stored?.endDate && stored.endDate > end ? stored.endDate : end,
    createdAt: stored?.createdAt ?? timestamp, updatedAt: timestamp }
  restart?.publish(week.planId, week.outings.map(outing => outing.date))
  if (!restart && baseHandoff && !baseAlreadyStarted && stored) {
    // Accepting an edited routine may replace pending starter dates in the first base week.
    // Everything before the transition and every recorded outcome remain in the runner's history.
    const pending = await tx.get(planRef.collection('workouts')
      .where('scheduledDate', '>=', week.start).where('scheduledDate', '<=', end))
    const chosenIds = new Set(refs.map(ref => ref.id))
    for (const doc of pending.docs) {
      const previous = plannedWorkoutFromAdminDocument(doc.id, doc.data())!
      if (chosenIds.has(doc.id) || previous.status !== 'planned' || previous.phase !== 'learn_to_run') continue
      if (previous.userId !== owner.id || previous.planId !== week.planId || previous.id !== developmentWeekWorkoutId(previous.scheduledDate)) {
        throw new HttpsError('failed-precondition', 'A dated workout needs review before updating the calendar.')
      }
      tx.delete(doc.ref)
    }
  }
  for (const [index, outing] of week.outings.entries()) {
    const ref = refs[index]
    const previous = restart ? null : plannedWorkoutFromAdminDocument(ref.id, workoutSnapshots[index].data())
    if (previous && (!stored || previous.userId !== owner.id || previous.planId !== week.planId
      || previous.scheduledDate !== outing.date || (previous.kind !== outing.kind && !(baseHandoff && previous.phase === 'learn_to_run')))) {
      throw new HttpsError('failed-precondition', 'A dated workout needs review before updating the calendar.')
    }
    const { date, ...targets } = outing
    const workout: PlannedWorkout = { ...targets, id: developmentWeekWorkoutId(date), planId: week.planId,
      userId, scheduledDate: date, phase: week.phase, createdAt: previous?.createdAt ?? timestamp, updatedAt: timestamp, status: date === week.completedDate ? 'completed' : 'planned' }
    if (previous?.kind === workout.kind && previous.phase === workout.phase && previous.targetDistance === workout.targetDistance
      && previous.targetDuration === workout.targetDuration && previous.notes === workout.notes &&
      (previous.kind !== 'run' || workout.kind !== 'run' || previous.purpose === workout.purpose)) continue
    if (previous && previous.status !== 'planned') {
      throw new HttpsError('failed-precondition', 'This change would rewrite an outing already completed or skipped. Review the week.')
    }
    tx.set(ref, plannedWorkoutAdminDocument(workout))
  }
  const revision = (state?.activePlanRevision ?? 0) + 1
  if (!Number.isSafeInteger(revision)) throw new HttpsError('failed-precondition', 'The active plan revision needs review.')
  // Keep any metadata added to this calendar by a later reader or writer.
  tx.set(planRef, { ...trainingPlanDocument(plan), developmentWeekSource: week.planId,
    ...(baseHandoff && { developmentWeekPhase: 'base_building' }) }, { merge: true })
  tx.set(stateRef, { schemaVersion: ACTIVE_PLAN_STATE_SCHEMA_VERSION, trainingSchemaVersion: TRAINING_SCHEMA_VERSION,
    userId, activePlanId: week.planId, activePlanRevision: revision,
    approvedAt: restart ? Timestamp.fromDate(now) : stateSnapshot.get('approvedAt') ?? Timestamp.fromDate(now), updatedAt: Timestamp.fromDate(now) })
}
