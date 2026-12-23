import { createHash } from 'node:crypto'
import type { DocumentReference, Transaction } from 'firebase-admin/firestore'
import { HttpsError } from 'firebase-functions/v2/https'
import { canonicalJson } from '../../src/domain/materialCommands/contract.js'
import { dateOnlyInTimeZone, isIanaTimeZone, type DateOnly } from '../../src/domain/training/dates.js'
import { developmentWeekPlanIds as ids, developmentWeekWorkoutId } from '../../src/domain/training/developmentWeekIds.js'
import { restoreFiveDayAccountWeek } from '../../src/domain/training/fiveDayAccountWeek.js'
import { buildFiveDayMarathonCalendar } from '../../src/domain/training/fiveDayMarathonCalendar.js'
import {
  decideRace, decodeRace, fiveDayRaceOutings, isRaceAction, reviewNumber, type FiveDayRaceAction,
  type ReviewFacts, type SavedFiveDayRace,
} from '../../src/domain/training/fiveDayPersonalCalendar.js'
import { summarizeScheduledFiveDays, type FiveDayWeekEvidence } from '../../src/domain/training/fiveDayWeekEvidence.js'
import { isWeekday, scheduleWeekdays, weekdays } from '../../src/domain/training/rehearsalWeekCalendar.js'
import { decodeSavedFiveDayNextWeek } from '../../src/services/fiveDayNextWeekDecision.js'
import { plannedWorkoutFromAdminDocument } from './firestoreCompletedRunDocuments.js'
import { fiveDayWeekScope } from './fiveDayWeekScope.js'
import { readFiveDayWeekReview, readWeekRuns } from './fiveDayWeekEvidence.js'
import { openMarathonPlan } from './marathonPlanStore.js'
import { checkRehearsalSave, readRehearsalRecord, withRehearsalAccount, type RehearsalPlanCall } from './rehearsalPlanStore.js'

function hold(evidence: FiveDayWeekEvidence, consistent: boolean) {
  const records = [...evidence.optionalRuns, ...evidence.days.flatMap(day => day.candidates)]
  if (records.some(run => run.unusualPain)) return 'Pause running and follow up on the symptoms you reported.'
  if (records.some(run => run.recordedEffort === 'harder_than_expected' || run.recordedEffort === 'much_harder_than_expected') ||
      evidence.days.some(day => day.effort === 'unusually_hard' || day.recovery === 'still_recovering')) {
    return 'Give yourself time to recover before adding a new training demand.'
  }
  if (!consistent) return 'Check your saved routine. Your current frequency needs review before changing the schedule.'
  if (evidence.days.some(day => {
    const run = day.candidates.find(r => r.runId === day.creditedRunId)
    return !run || day.needsReview || day.workoutAssessment === 'shortened' ||
      (!day.workoutAssessment && Math.round(run.miles * 100) < day.plannedMiles * 100)
  })) return 'Check the five prescribed distances and their matches in Track. Optional miles still count toward your total.'
  return null
}

async function currentEvidence(tx: Transaction, owner: DocumentReference, scope: ReturnType<typeof fiveDayWeekScope>,
  plan: SavedFiveDayRace | null, today: DateOnly) {
  if (plan) {
    const calendar = buildFiveDayMarathonCalendar(plan.accepted.comparison.raceDate)!
    const week = calendar.weeks[reviewNumber(plan, today) - 1]
    const days = scheduleWeekdays(week.startDate, weekdays).map(({ date, day }) =>
      ({ date, day, miles: week.workouts.find(run => run.day === day)?.miles ?? 0 }))
    return summarizeScheduledFiveDays({ startDate: week.startDate, totalMiles: week.trainingMiles, days },
      await readWeekRuns(tx, owner, week.startDate), {}, ids.fiveDayMarathon, plan.accepted.comparison.pace)
  }
  const source = await readFiveDayWeekReview(tx, owner, scope)
  if (!source || source.plan.accepted?.kind !== 'startTraining') throw new HttpsError('failed-precondition', 'Reopen your starting week.')
  const { record: next } = await readRehearsalRecord(tx, owner.collection('internalRehearsals').doc(scope.next),
    owner.id, 'plan', decodeSavedFiveDayNextWeek)
  if (next) {
    if (next.week.version !== 'five-day-next-week@2' || next.week.sourceWeekStart !== source.weekStart) {
      throw new HttpsError('failed-precondition', 'Reopen your current training week.')
    }
    return summarizeScheduledFiveDays(next.week, await readWeekRuns(tx, owner, next.week.startDate), {}, ids.fiveDay, next.week.elapsedMinutesPerMile)
  }
  return summarizeScheduledFiveDays(restoreFiveDayAccountWeek(source.plan), source.runs, source.saved?.reports ?? {},
    ids.fiveDay, source.plan.accepted.elapsedMinutesPerMile)
}

export async function executeFiveDayMarathon(call: RehearsalPlanCall) {
  const scope = fiveDayWeekScope(call)
  if (!scope.training || !/^127\.0\.0\.1:\d+$/.test(process.env.FIRESTORE_EMULATOR_HOST ?? '')) {
    throw new HttpsError('permission-denied', 'Personal five-day calendars require the local emulator.')
  }
  return withRehearsalAccount<FiveDayRaceAction, { plan: SavedFiveDayRace | null; facts?: ReviewFacts }>(
    scope.request, isRaceAction, async (tx, owner, request) => {
      const ref = owner.collection('internalRehearsals').doc('trainingFiveDayMarathon')
      const { record: plan, receipt } = await readRehearsalRecord(tx, ref, owner.id, 'plan', decodeRace)
      const save = request.action === 'save' ? checkRehearsalSave(plan?.revision ?? 0, receipt, request) : null
      if (save?.replay) return { plan }
      const profile = (await tx.get(owner)).data()
      if (!profile || profile.userId !== owner.id || !isIanaTimeZone(profile.timeZone)) {
        throw new HttpsError('failed-precondition', 'Review your runner profile.')
      }
      const now = call.now?.() ?? new Date()
      const today = dateOnlyInTimeZone(now, profile.timeZone)
      const store = await openMarathonPlan(tx, owner, now, ids.fiveDayMarathon, plan ? ids.fiveDayMarathon : ids.fiveDay)
      const evidence = await currentEvidence(tx, owner, scope, plan, today)
      const routine = {
        available: Array.isArray(profile.availableTrainingDays) ? profile.availableTrainingDays.filter(isWeekday) : [],
        longDay: isWeekday(profile.preferredLongRunDay) ? profile.preferredLongRunDay : null,
        weeklyMeters: Number(profile.currentWeeklyDistanceMeters ?? 0), longestMeters: Number(profile.longestRecentRunDistanceMeters ?? 0),
        pace: evidence.elapsedMinutesPerMile ?? null,
      }
      // The accepted split is the evidence that a four-day runner chose a fifth day.
      // Keep the original entry requirement for all other calendars.
      const minimumFrequency = plan?.accepted.kind === 'split' ? 4 : 5
      const facts: ReviewFacts = {
        ...routine, start: evidence.weekStart, targets: evidence.days.map(day => ({ day: day.day, miles: day.plannedMiles })),
        completed: evidence.requiredCompleted, actualMiles: evidence.actualMiles, optionalMiles: evidence.optionalMiles,
        blocked: hold(evidence, profile.experienceLevel === 'consistent' && profile.currentRunningFrequencyDaysPerWeek >= minimumFrequency),
        digest: createHash('sha256').update(canonicalJson([routine, profile.experienceLevel ?? null, profile.currentRunningFrequencyDaysPerWeek ?? null, evidence])).digest('hex'),
      }
      if (request.action === 'load' || !save) return { plan, facts }
      const action = request.mutation
      let next: SavedFiveDayRace
      try {
        next = decideRace({ plan, facts }, action, today)
      } catch (error) {
        throw new HttpsError('failed-precondition', error instanceof Error ? error.message : 'Reopen your calendar.')
      }
      if (action.kind === 'accept') {
        const calendar = buildFiveDayMarathonCalendar(action.comparison.raceDate)!
        await store.start('Five-day marathon', calendar.startDate, fiveDayRaceOutings(next))
      } else if (action.kind === 'choice' && action.pickups) {
        const target = fiveDayRaceOutings(next).find(run => run.purpose === 'intervals')!
        const workout = store.workouts.doc(developmentWeekWorkoutId(target.date))
        const before = plannedWorkoutFromAdminDocument(workout.id, (await tx.get(workout)).data())
        if (!before || before.userId !== owner.id || before.planId !== ids.fiveDayMarathon ||
            before.scheduledDate !== target.date || before.status !== 'planned' || before.phase !== 'marathon_training' ||
            before.kind !== 'run' || before.purpose !== 'easy' || before.targetDistance !== target.targetDistance ||
            before.targetDuration !== undefined || before.notes !== 'Run at an easy effort.') {
          throw new HttpsError('failed-precondition', 'That Tuesday has changed. Reopen Plan before reviewing it.')
        }
        tx.update(workout, { purpose: target.purpose, notes: target.notes, updatedAt: store.timestamp })
        tx.update(store.plan, { updatedAt: store.timestamp })
        store.advanceRevision()
      }
      tx.set(ref, { ownerId: owner.id, plan: next, lastReceipt: { requestId: request.requestId, digest: save.digest, revision: next.revision } })
      return { plan: next }
    })
}
