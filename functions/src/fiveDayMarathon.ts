import { createHash } from 'node:crypto'
import type { DocumentReference, Transaction } from 'firebase-admin/firestore'
import { HttpsError } from 'firebase-functions/v2/https'
import { canonicalJson } from '../../src/domain/materialCommands/contract.js'
import { dateOnlyInTimeZone, isIanaTimeZone, type DateOnly } from '../../src/domain/training/dates.js'
import { developmentWeekPlanIds as ids, developmentWeekWorkoutId } from '../../src/domain/training/developmentWeekIds.js'
import { restoreFiveDayAccountWeek } from '../../src/domain/training/fiveDayAccountWeek.js'
import { difficultDates, fiveDaySchedule } from '../../src/domain/training/fiveDayAdjustments.js'
import { buildFiveDayMarathonCalendar } from '../../src/domain/training/fiveDayMarathonCalendar.js'
import {
  decideRace, decodeRace, fiveDayRaceOutings, isRaceAction, reviewNumber, type FiveDayRaceAction,
  type ReviewFacts, type SavedFiveDayRace,
} from '../../src/domain/training/fiveDayPersonalCalendar.js'
import { summarizeScheduledFiveDays, type FiveDayWeekEvidence } from '../../src/domain/training/fiveDayWeekEvidence.js'
import { addDays, isWeekday, scheduleWeekdays, weekdays } from '../../src/domain/training/rehearsalWeekCalendar.js'
import { decodeSavedFiveDayNextWeek } from '../../src/services/fiveDayNextWeekDecision.js'
import { plannedWorkoutFromAdminDocument } from './firestoreCompletedRunDocuments.js'
import { fiveDayWeekScope } from './fiveDayWeekScope.js'
import { readFiveDayWeekReview, readWeekRuns } from './fiveDayWeekEvidence.js'
import { openMarathonPlan } from './marathonPlanStore.js'
import { checkRehearsalSave, readRehearsalRecord, withRehearsalAccount, personalCalendarEnabled, type RehearsalPlanCall } from './rehearsalPlanStore.js'

function hold(evidence: FiveDayWeekEvidence, consistent: boolean, reviewedPickupId?: string) {
  const records = [...evidence.optionalRuns, ...evidence.days.flatMap(day => day.candidates)]
  if (records.some(run => run.unusualPain)) return 'Pause running and follow up on the symptoms you reported.'
  if (records.some(run => run.runId !== reviewedPickupId &&
      (run.recordedEffort === 'harder_than_expected' || run.recordedEffort === 'much_harder_than_expected')) ||
      evidence.days.some(day => day.effort === 'unusually_hard' || day.recovery === 'still_recovering')) {
    return 'Give yourself time to recover before adding a new training demand.'
  }
  if (!consistent) return 'Check your saved routine. Your current frequency needs review before changing the schedule.'
  if (evidence.days.some(day => {
    const run = day.candidates.find(r => r.runId === day.creditedRunId)
    return !run || day.needsReview || day.workoutAssessment === 'shortened' ||
      (!day.workoutAssessment && Math.round(run.miles * 100) < day.plannedMiles * 100)
  })) return evidence.days.length === 5 ? 'Check the five prescribed distances and their matches in Track. Optional miles still count toward your total.'
    : 'Check the remaining prescribed distances and their matches in Track.'
  return null
}

async function currentEvidence(tx: Transaction, owner: DocumentReference, scope: ReturnType<typeof fiveDayWeekScope>,
  plan: SavedFiveDayRace | null, today: DateOnly) {
  if (plan) {
    const week = fiveDaySchedule(plan)[reviewNumber(plan, today) - 1]
    const days = scheduleWeekdays(week.startDate, weekdays).map(({ date, day }) => {
      const run = week.runs.find(r => r.date === date && !r.skipped)
      return { date, day, miles: run?.miles ?? 0, ...(run && { originalDate: run.originalDate }) }
    })
    return summarizeScheduledFiveDays({ startDate: week.startDate, totalMiles: week.total, days },
      await readWeekRuns(tx, owner, week.startDate), {}, ids.fiveDayMarathon, plan.accepted.comparison.pace)
  }
  const source = await readFiveDayWeekReview(tx, owner, scope)
  if (!source || source.plan.accepted?.kind !== 'startTraining') throw new HttpsError('failed-precondition', 'Reopen your starting week.')
  const { record: next } = await readRehearsalRecord(tx, owner.collection('internalRehearsals').doc(scope.next),
    owner.id, 'plan', decodeSavedFiveDayNextWeek)
  if (next) {
    if (next.week.version !== 'five-day-next-week@2' || next.week.startDate !== addDays(source.weekStart, 7 * next.revision)) {
      throw new HttpsError('failed-precondition', 'Reopen your current training week.')
    }
    return summarizeScheduledFiveDays(next.week, await readWeekRuns(tx, owner, next.week.startDate), {}, ids.fiveDay, next.week.elapsedMinutesPerMile)
  }
  return summarizeScheduledFiveDays(restoreFiveDayAccountWeek(source.plan), source.runs, source.saved?.reports ?? {},
    ids.fiveDay, source.plan.accepted.elapsedMinutesPerMile)
}

type CalendarStore = Awaited<ReturnType<typeof openMarathonPlan>>

// Verify every slot and check links outside the date window too, in case
// a second import claims the same workout on a different date.
async function calendarRows(tx: Transaction, owner: DocumentReference, store: CalendarStore,
  plan: SavedFiveDayRace, start: DateOnly) {
  const end = addDays(start, 6)
  const expected = fiveDayRaceOutings(plan).filter(run => run.date >= start && run.date <= end)
  const [scheduled, linked] = await Promise.all([
    tx.get(store.workouts.where('scheduledDate', '>=', start).where('scheduledDate', '<=', end)),
    tx.get(owner.collection('runs').where('plannedWorkoutId', 'in', expected.map(run => developmentWeekWorkoutId(run.originalDate ?? run.date)))),
  ])
  if (scheduled.size !== expected.length) return null
  const rows = []
  for (const run of expected) {
    const id = developmentWeekWorkoutId(run.originalDate ?? run.date)
    const doc = scheduled.docs.find(d => d.id === id)
    const saved = doc && plannedWorkoutFromAdminDocument(id, doc.data())
    const matches = linked.docs.filter(d => d.get('plannedWorkoutPlanId') === ids.fiveDayMarathon && d.get('plannedWorkoutId') === id)
    if (!doc || !saved || saved.userId !== owner.id || saved.planId !== ids.fiveDayMarathon ||
        saved.phase !== 'marathon_training' || saved.kind !== 'run' || saved.purpose !== run.purpose ||
        saved.targetDistance !== run.targetDistance || saved.targetDuration !== undefined || saved.notes !== run.notes ||
        saved.scheduledDate !== run.date || (saved.status === 'skipped') !== Boolean(run.skipped)) return null
    rows.push({ run, doc, saved, matches })
  }
  return rows
}

async function reviewEvidence(tx: Transaction, owner: DocumentReference, store: CalendarStore,
  plan: SavedFiveDayRace, evidence: FiveDayWeekEvidence): Promise<Pick<ReviewFacts, 'difficultDates' | 'pickupEvidence'>> {
  const dates = difficultDates(evidence)
  const pickup = plan.reports.length >= 1 && evidence.days.length === 5 && evidence.requiredCompleted === 5
  if (!pickup && dates.length < 2) return { difficultDates: [] }
  const rows = await calendarRows(tx, owner, store, plan, evidence.weekStart)
  if (!rows || !rows.every(({ run, matches, saved }) => {
    if (run.skipped) return matches.length === 0
    const day = evidence.days.find(day => day.date === run.date)
    return saved.status === 'completed' && matches.length === 1 && matches[0].id === day?.creditedRunId
  })) return { difficultDates: [] }
  if (pickup) {
    // Only a difficult pickup itself can allow a reduced version. Pain,
    // incomplete distances or difficulty anywhere else still block both.
    const tuesday = evidence.days.find(day => day.day === 'tuesday')?.creditedRunId
    if (tuesday && !hold(evidence, true, tuesday)) {
      return { pickupEvidence: hold(evidence, true) ? 'hard_tuesday' : 'verified', difficultDates: [] }
    }
  }
  return { difficultDates: dates.length >= 2 ? dates : [] }
}

// A date change and a hold both modify the accepted calendar in place.
// Validate every neighbor before writing so stale previews cannot displace
// a completed workout, an earlier move or a planned skip.
async function applyAdjustment(tx: Transaction, owner: DocumentReference, store: CalendarStore,
  plan: SavedFiveDayRace, next: SavedFiveDayRace, action: Extract<FiveDayRaceAction, { kind: 'date' | 'report' }>) {
  const weeks = fiveDaySchedule(plan)
  const index = action.kind === 'date' ? weeks.findIndex(w => w.runs.some(r => r.originalDate === action.change.date)) : action.week
  const start = weeks[index].startDate
  const end = addDays(start, 6)
  const after = fiveDayRaceOutings(next).filter(run => run.date >= start && run.date <= end)
  const [rows, runs] = await Promise.all([calendarRows(tx, owner, store, plan, start), readWeekRuns(tx, owner, start)])
  if (!rows) throw new HttpsError('failed-precondition', 'Your schedule changed. Reopen Plan.')
  for (const [i, { run, doc, saved, matches }] of rows.entries()) {
    if (action.kind === 'date' && run.date !== action.change.date) continue
    const target = after[i]
    if (!run.skipped && saved.status !== 'planned') throw new HttpsError('failed-precondition', 'Your week changed. Review Plan.')
    if (matches.length ||
        runs.some(r => action.kind === 'report' || [run.date, target.date].includes(dateOnlyInTimeZone(new Date(r.startedAt), r.timeZone)))) {
      throw new HttpsError('failed-precondition', 'An activity is already recorded. Check Track.')
    }
    if (target.skipped !== run.skipped) tx.update(doc.ref, { status: 'skipped', notes: target.notes, updatedAt: store.timestamp })
    else if (run.date !== target.date) tx.update(doc.ref, { scheduledDate: target.date, updatedAt: store.timestamp })
    else if (target.purpose !== run.purpose) tx.update(doc.ref, { purpose: target.purpose, notes: target.notes, targetDistanceMeters: target.targetDistance, updatedAt: store.timestamp })
    else if (run.targetDistance !== target.targetDistance) tx.update(doc.ref, { targetDistanceMeters: target.targetDistance, updatedAt: store.timestamp })
  }
  tx.update(store.plan, { updatedAt: store.timestamp })
  store.advanceRevision()
}

export async function executeFiveDayMarathon(call: RehearsalPlanCall) {
  const scope = fiveDayWeekScope(call)
  if (!scope.training || !personalCalendarEnabled(call)) {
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
      const consistent = profile.experienceLevel === 'consistent' && profile.currentRunningFrequencyDaysPerWeek >= minimumFrequency
      const facts: ReviewFacts = {
        ...(plan && consistent && await reviewEvidence(tx, owner, store, plan, evidence)),
        ...routine, start: evidence.weekStart, targets: evidence.days.map(day => ({ day: day.day, miles: day.plannedMiles })),
        completed: evidence.requiredCompleted, actualMiles: evidence.actualMiles, optionalMiles: evidence.optionalMiles,
        blocked: hold(evidence, consistent),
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
      if (action.kind === 'raceResult') {
        await store.recordResult(action.raceDate, action.outcome)
      } else if (action.kind === 'accept') {
        const calendar = buildFiveDayMarathonCalendar(action.comparison.raceDate)!
        await store.start('Five-day marathon', calendar.startDate, fiveDayRaceOutings(next))
      } else if (plan && (action.kind === 'date' || (action.kind === 'report' && (action.hold || action.intro || action.pickup?.approved)))) {
        await applyAdjustment(tx, owner, store, plan, next, action)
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
        tx.update(workout, { purpose: target.purpose, notes: target.notes, targetDistanceMeters: target.targetDistance, updatedAt: store.timestamp })
        tx.update(store.plan, { updatedAt: store.timestamp })
        store.advanceRevision()
      }
      tx.set(ref, { ownerId: owner.id, plan: next, lastReceipt: { requestId: request.requestId, digest: save.digest, revision: next.revision } })
      return { plan: next }
    })
}
