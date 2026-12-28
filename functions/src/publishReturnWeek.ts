import type { PlanRestart } from './planRestart.js'
import { Timestamp, type DocumentReference, type Transaction } from 'firebase-admin/firestore'
import { HttpsError } from 'firebase-functions/v2/https'
import { materialCommandIdFrom } from '../../src/domain/materialCommands/contract.js'
import { createUtcDateTime, dateOnlyInTimeZone } from '../../src/domain/training/dates.js'
import { developmentWeekPlanIds, developmentWeekWorkoutId } from '../../src/domain/training/developmentWeekIds.js'
import { createUserId } from '../../src/domain/training/identifiers.js'
import { currentReturnWeek, type ReturnWeekAction, type SavedReturnWeek } from '../../src/domain/training/returnWeek.js'
import { createDurationSeconds } from '../../src/domain/training/units.js'
import { workoutCompletionGuardDocumentPath } from '../../src/persistence/firestore/paths.js'
import { TRAINING_SCHEMA_VERSION } from '../../src/persistence/trainingSchema.js'
import { WORKOUT_COMPLETION_GUARD_SCHEMA_VERSION } from './completedRunCommandProjection.js'
import { completedRunFromAdminDocument, completionGuardAdminDocument, completionGuardFromAdminDocument, plannedWorkoutFromAdminDocument } from './firestoreCompletedRunDocuments.js'
import { publishDevelopmentWeek } from './publishDevelopmentWeek.js'

const planId = developmentWeekPlanIds.returning
function stale(): never {
  throw new HttpsError('failed-precondition', 'Your running record changed. Reopen Track before reviewing this week.')
}

// Read every affected document before publishing. A retry uses the same receipt as the week.
export async function publishReturnWeek(
  tx: Transaction, owner: DocumentReference, plan: SavedReturnWeek, now: Date,
  action: ReturnWeekAction, previous: SavedReturnWeek | null, requestId: string, restart?: PlanRestart,
) {
  const userId = createUserId(owner.id)
  const ref = owner.collection('plans').doc(planId)
  const workouts = ref.collection('workouts')
  if (!restart && (await tx.get(ref)).exists !== Boolean(previous)) stale()
  const writes: (() => void)[] = []
  if (action.kind === 'start') {
    const evidence = action.recordedRun
    if (!evidence || !materialCommandIdFrom({ commandId: requestId })) stale()
    const workoutId = developmentWeekWorkoutId(action.firstRunDate)
    const runRef = owner.collection('runs').doc(evidence.id)
    const guard = owner.firestore.doc(workoutCompletionGuardDocumentPath(userId, planId, workoutId))
    const [snapshot, existing] = await tx.getAll(runRef, guard)
    const run = completedRunFromAdminDocument(snapshot.id, snapshot.data())
    if (!run || existing.exists || run.userId !== userId || run.updatedAt !== evidence.updatedAt ||
        run.plannedWorkoutId || run.plannedWorkoutPlanId || run.unusualPain || run.duration !== 1200 ||
        dateOnlyInTimeZone(new Date(run.startedAt), run.timeZone) !== action.firstRunDate) stale()
    const updatedAt = Timestamp.fromMillis(Math.max(now.getTime(), Date.parse(run.updatedAt) + 1))
    writes.push(() => {
      // Preserve the original entry, shoe mileage and provider metadata.
      tx.update(runRef, { plannedWorkoutPlanId: planId, plannedWorkoutId: workoutId, updatedAt })
      tx.create(guard, completionGuardAdminDocument({
        schemaVersion: WORKOUT_COMPLETION_GUARD_SCHEMA_VERSION, trainingSchemaVersion: TRAINING_SCHEMA_VERSION,
        userId, planId, plannedWorkoutId: workoutId, completedRunId: run.id,
        commandId: requestId, createdAt: createUtcDateTime(now.toISOString()),
      }))
    })
  } else if (previous) {
    for (const outing of currentReturnWeek(previous).workouts) {
      const workoutRef = workouts.doc(developmentWeekWorkoutId(outing.date))
      const workout = plannedWorkoutFromAdminDocument(workoutRef.id, (await tx.get(workoutRef)).data())
      if (!workout || workout.userId !== userId || workout.planId !== planId || workout.scheduledDate !== outing.date ||
          workout.kind === 'rest' || workout.targetDuration !== outing.minutes * 60) stale()
      const credited = 'credited' in outing && outing.credited
      const result = action.kind === 'check' ? action.results.find(item => item.date === outing.date) : undefined
      const evidence = action.kind === 'base_check' ? action.recordedRuns?.[outing.date] : result?.recordedRun
      const status = action.kind === 'base_check'
        ? action.check.results.find(item => item.date === outing.date)?.outcome : result?.status
      const missed = status === 'travel_miss' || status === 'missed'
      if (credited || evidence || workout.status === 'completed') {
        if (workout.status !== 'completed' || missed || (!credited && !evidence)) stale()
        const guardRef = owner.firestore.doc(workoutCompletionGuardDocumentPath(userId, planId, workout.id))
        const guard = completionGuardFromAdminDocument((await tx.get(guardRef)).data())
        if (!guard || guard.userId !== userId || guard.planId !== planId || guard.plannedWorkoutId !== workout.id) stale()
        const id = guard.completedRunId
        if (evidence && evidence.id !== id) stale()
        const run = completedRunFromAdminDocument(id, (await tx.get(owner.collection('runs').doc(id))).data())
        if (!run || run.userId !== userId || run.plannedWorkoutPlanId !== planId || run.plannedWorkoutId !== workout.id ||
            (evidence && run.updatedAt !== evidence.updatedAt) || (credited && run.duration !== 1200) || run.unusualPain ||
            dateOnlyInTimeZone(new Date(run.startedAt), run.timeZone) !== outing.date) stale()
      } else if (missed && workout.status === 'planned') {
        writes.push(() => tx.update(workoutRef, { status: 'skipped', updatedAt: Timestamp.fromDate(now) }))
      }
    }
  }

  const { start, workouts: schedule } = currentReturnWeek(plan)
  const { mode } = plan
  const notes = mode.kind === 'continuous' ? 'Run at an easy effort.'
    : `Keep your intervals of ${mode.runSeconds} seconds running and ${mode.walkSeconds} seconds walking.`
  const outings = schedule.map(({ date, minutes }) => {
    const targetDuration = createDurationSeconds(minutes * 60)
    return mode.kind === 'continuous'
      ? { date, kind: 'run' as const, purpose: 'easy' as const, targetDuration, notes }
      : { date, kind: 'walk_run' as const, targetDuration, notes }
  })
  await publishDevelopmentWeek(tx, owner, {
    planId, name: plan.week.kind === 'base' ? 'Base building' : 'Return to running',
    phase: 'base_building', start, outings,
    completedDate: action.kind === 'start' ? action.firstRunDate : undefined,
  }, now, restart)
  for (const write of writes) write()
}
