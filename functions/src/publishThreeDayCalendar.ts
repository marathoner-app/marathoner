import type { DocumentReference, Transaction } from 'firebase-admin/firestore'
import { HttpsError } from 'firebase-functions/v2/https'
import { dateOnlyInTimeZone, isDateOnly } from '../../src/domain/training/dates.js'
import { addDays } from '../../src/domain/training/rehearsalWeekCalendar.js'
import { readWeekRuns } from './fiveDayWeekEvidence.js'
import { openMarathonPlan } from './marathonPlanStore.js'
import { plannedWorkoutFromAdminDocument } from './firestoreCompletedRunDocuments.js'
import { developmentWeekPlanIds, developmentWeekWorkoutId, threeDaySkipNotes } from '../../src/domain/training/developmentWeekIds.js'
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
  const { start, plan, workouts, timestamp, advanceRevision, recordResult } = await openMarathonPlan(tx, owner, now, planId, expectedId)
  if (!previous) {
    const calendar = evaluateThreeDayCalendar(next.input)
    await start('Three-day marathon', calendar.startDate!, personalThreeDayOutings(next))
    return
  }
  const action = next.trainingChecks!.at(-1)!.action
  // Recording feedback alone must never revise a workout.
  if (action.kind === 'report') {
    if (action.report.week === 20) {
      const raceDate = next.input.raceDate
      if (!isDateOnly(raceDate) || previous.trainingChecks?.some(check => check.action.kind === 'report' && check.action.report.week === 20)) stale()
      await recordResult(raceDate, action.report.results.find(row => row.date === raceDate)?.outcome)
    }
    return
  }
  if (action.kind === 'date') {
    const { change } = action
    const week = evaluateThreeDayCalendar(previous.input).weeks.find(w => w.workouts.some(r => r.date === change.date))
    if (!week) stale()
    const start = week.startDate
    const end = addDays(start, 6)
    const ref = workouts.doc(developmentWeekWorkoutId(change.date))
    const [scheduled, linked, runs] = await Promise.all([
      tx.get(workouts.where('scheduledDate', '>=', start).where('scheduledDate', '<=', end)),
      tx.get(owner.collection('runs').where('plannedWorkoutId', '==', ref.id)),
      readWeekRuns(tx, owner, start),
    ])
    if (linked.docs.some(doc => doc.get('plannedWorkoutPlanId') === planId) || runs.some(run => {
      const date = dateOnlyInTimeZone(new Date(run.startedAt), run.timeZone)
      return date === change.date || (change.kind === 'move' && date === change.to)
    })) stale()
    // Compare the accepted slots before updating the one original document.
    const expected = personalThreeDayOutings(previous).filter(run => run.date >= start && run.date <= end)
    if (scheduled.size !== expected.length) stale()
    for (const slot of expected) {
      const id = developmentWeekWorkoutId(slot.originalDate ?? slot.date)
      const saved = plannedWorkoutFromAdminDocument(id, scheduled.docs.find(doc => doc.id === id)?.data())
      if (!saved || saved.userId !== userId || saved.planId !== planId || saved.phase !== 'marathon_training' ||
          saved.kind !== slot.kind || saved.scheduledDate !== slot.date || saved.notes !== slot.notes ||
          saved.targetDuration !== slot.targetDuration || saved.targetDistance !== undefined ||
          (saved.kind === 'run' && (slot.kind !== 'run' || saved.purpose !== slot.purpose)) ||
          (saved.status === 'skipped') !== Boolean(slot.skipped) || (id === ref.id && saved.status !== 'planned')) stale()
    }
    const fields = change.kind === 'move' ? { scheduledDate: change.to } : { status: 'skipped', notes: threeDaySkipNotes }
    tx.update(ref, { ...fields, updatedAt: timestamp })
    tx.update(plan, { updatedAt: timestamp })
    advanceRevision()
    return
  }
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
