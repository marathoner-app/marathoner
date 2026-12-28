import type { PlanRestart } from './planRestart.js'
import { createHash } from 'node:crypto'
import type { DocumentReference, Transaction } from 'firebase-admin/firestore'
import { HttpsError } from 'firebase-functions/v2/https'
import { canonicalJson } from '../../src/domain/materialCommands/contract.js'
import { dateOnlyInTimeZone, isIanaTimeZone } from '../../src/domain/training/dates.js'
import { developmentWeekPlanIds, developmentWeekWorkoutId } from '../../src/domain/training/developmentWeekIds.js'
import { addDays, isWeekday } from '../../src/domain/training/rehearsalWeekCalendar.js'
import {
  decodeSevenDayPlan, isSevenDayChoice, maintenanceFit, maintenanceOutings, maintenanceStart,
  sevenDayVersion, type SevenDayChoice, type SevenDayPlan, type SevenDayReview,
} from '../../src/domain/training/sevenDayMaintenance.js'
import { METERS_PER_MILE, milesToMeters } from '../../src/domain/training/units.js'
import { readWeekRuns } from './fiveDayWeekEvidence.js'
import { plannedWorkoutFromAdminDocument } from './firestoreCompletedRunDocuments.js'
import { publishDevelopmentWeek } from './publishDevelopmentWeek.js'
import { checkRehearsalSave, readRehearsalRecord, trainingWeekScope, withRehearsalAccount, personalCalendarEnabled, type RehearsalPlanCall } from './rehearsalPlanStore.js'

const planId = developmentWeekPlanIds.sevenDay
function stop(message: string): never {
  throw new HttpsError('failed-precondition', message)
}

async function reviewWeek(tx: Transaction, owner: DocumentReference, plan: SevenDayPlan | null, now: Date, restart?: PlanRestart): Promise<SevenDayReview> {
  const profile = restart?.profile ?? (await tx.get(owner)).data()
  if (!profile || profile.userId !== owner.id || !isIanaTimeZone(profile.timeZone) ||
      !Array.isArray(profile.availableTrainingDays) || !profile.availableTrainingDays.every(isWeekday) ||
      !Number.isSafeInteger(profile.longestRecentRunDistanceMeters)) stop('Review your saved routine.')
  const today = dateOnlyInTimeZone(now, profile.timeZone)
  const start = maintenanceStart(today, plan?.accepted.start)
  let hold: string | null = null
  if (profile.experienceLevel !== 'consistent' || profile.currentRunningFrequencyDaysPerWeek !== 7 ||
      !Number.isSafeInteger(profile.consistentRunningWeeks) || profile.consistentRunningWeeks < 4 ||
      profile.currentWeeklyDistanceMeters !== milesToMeters(30) || profile.longestRecentRunDistanceMeters < milesToMeters(9)) {
    hold = 'This example needs four consistent weeks at 30 miles on seven days and a familiar nine-mile run.'
  } else if (profile.preferredLongRunDay !== 'sunday') {
    hold = 'This week uses Sunday for the long run. Keep your preferred day if that doesn’t fit.'
  }

  const previous = plan?.accepted.start
  const recent = await Promise.all([0, 7, 14, 21].map(offset => readWeekRuns(tx, owner, addDays(today, -6 - offset))))
  const runs = previous ? await readWeekRuns(tx, owner, previous) : []
  const completed: SevenDayReview['completed'] = []
  if (previous) {
    const outings = maintenanceOutings(previous)
    const workouts = owner.collection('plans').doc(planId).collection('workouts')
    const docs = await tx.getAll(...outings.map(run => workouts.doc(developmentWeekWorkoutId(run.date))))
    for (const [index, outing] of outings.entries()) {
      const doc = docs[index]
      const workout = plannedWorkoutFromAdminDocument(doc.id, doc.data())
      if (!workout || workout.userId !== owner.id || workout.planId !== planId || workout.scheduledDate !== outing.date ||
          workout.kind !== 'run' || workout.targetDistance !== milesToMeters(outing.miles)) stop('Review your saved workouts.')
      const links = runs.filter(run => run.plannedWorkoutPlanId === planId && run.plannedWorkoutId === workout.id)
      if (workout.status === 'completed' && links.length === 1 &&
          dateOnlyInTimeZone(new Date(links[0].startedAt), links[0].timeZone) === outing.date) completed.push(outing.day)
      else if (workout.status === 'completed' || links.length) hold = 'Check the workout links in Track before repeating your week.'
    }
    if (today < addDays(previous, 6)) hold = 'Finish the current week before reviewing it.'
  }
  if ([...recent.flat(), ...runs].some(run => run.unusualPain)) hold = 'Pause and follow up on the symptoms you recorded before repeating this week.'
  const facts = { start, plan, completed, available: profile.availableTrainingDays, hold,
    longest: Math.round(profile.longestRecentRunDistanceMeters / METERS_PER_MILE * 100) / 100,
    actualMiles: Math.round(runs.reduce((sum, run) => sum + run.distance, 0) / METERS_PER_MILE * 100) / 100 }
  const digest = createHash('sha256').update(canonicalJson([facts, today, profile.timeZone,
    runs.map(run => [run.id, run.updatedAt, run.distance, run.plannedWorkoutPlanId ?? null, run.plannedWorkoutId ?? null])])).digest('hex')
  return { ...facts, digest }
}

export async function executeSevenDayMaintenance(call: RehearsalPlanCall) {
  const scope = trainingWeekScope(call)
  if (!scope.training || !personalCalendarEnabled(call)) {
    throw new HttpsError('permission-denied', 'Use the local training calendar.')
  }
  return withRehearsalAccount<SevenDayChoice, { plan: SevenDayPlan } | SevenDayReview>(
    scope.request, isSevenDayChoice, async (tx, owner, request, restart) => {
      const ref = owner.collection('internalRehearsals').doc('trainingSevenDay')
      const { record, receipt } = restart ? { record: null, receipt: null } : await readRehearsalRecord(tx, ref, owner.id, 'plan', decodeSevenDayPlan)
      const now = call.now?.() ?? new Date()
      if (request.action === 'load') return reviewWeek(tx, owner, record, now, restart)
      const revision = record?.revision ?? 0
      const check = checkRehearsalSave(revision, receipt, request)
      if (check.replay && record) return { plan: record }
      const review = await reviewWeek(tx, owner, record, now, restart)
      if (!maintenanceFit(review, request.mutation).ready) stop('Review the latest week before accepting.')
      const plan: SevenDayPlan = { version: sevenDayVersion, revision: revision + 1, accepted: request.mutation }
      await publishDevelopmentWeek(tx, owner, { planId, start: review.start, phase: 'base_building', name: 'Seven-day maintenance',
        outings: maintenanceOutings(review.start).map(({ day, date, miles }) => ({
          date, kind: 'run', purpose: day === 'sunday' ? 'long' : 'easy', targetDistance: milesToMeters(miles),
        })) }, now, restart)
      tx.set(ref, { ownerId: owner.id, plan, lastReceipt: { requestId: request.requestId, revision: plan.revision, digest: check.digest } })
      return { plan }
    })
}
