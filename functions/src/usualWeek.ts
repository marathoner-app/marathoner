import { createHash } from 'node:crypto'
import { HttpsError } from 'firebase-functions/v2/https'
import { canonicalJson } from '../../src/domain/materialCommands/contract.js'
import { dateOnlyInTimeZone, isIanaTimeZone } from '../../src/domain/training/dates.js'
import { developmentWeekPlanIds } from '../../src/domain/training/developmentWeekIds.js'
import { addDays, isWeekday } from '../../src/domain/training/rehearsalWeekCalendar.js'
import { decodeUsualWeek, isRoutineChoice, routineOutings, routineProblem, routineStart,
  type RoutineChoice, type RoutineReview, type UsualWeek } from '../../src/domain/training/usualWeek.js'
import { readWeekRuns } from './fiveDayWeekEvidence.js'
import { publishDevelopmentWeek } from './publishDevelopmentWeek.js'
import { checkRehearsalSave, readRehearsalRecord, withRehearsalAccount, type RehearsalPlanCall } from './rehearsalPlanStore.js'

// This is an alternate base week behind the existing founding beta base control.
export function executeUsualWeek(call: RehearsalPlanCall) {
  if (!call.authorizeTraining) throw new HttpsError('permission-denied', 'Check your beta access.')
  return withRehearsalAccount<RoutineChoice, RoutineReview | UsualWeek>(call, isRoutineChoice, async (tx, owner, request, restart) => {
    const ref = owner.collection('internalRehearsals').doc('trainingUsualWeek')
    const { record: previous, receipt } = restart ? { record: null, receipt: null } : await readRehearsalRecord(tx, ref, owner.id, 'plan', decodeUsualWeek)
    const revision = previous?.revision ?? 0
    const check = request.action === 'save' ? checkRehearsalSave(revision, receipt, request) : null
    if (check?.replay && previous) return previous
    const profile = restart?.profile ?? (await tx.get(owner)).data()
    if (!profile || profile.userId !== owner.id || profile.experienceLevel !== 'consistent' ||
        !isIanaTimeZone(profile.timeZone) || !Array.isArray(profile.availableTrainingDays) ||
        !profile.availableTrainingDays.every(isWeekday) || !profile.availableTrainingDays.length ||
        ![profile.currentRunningFrequencyDaysPerWeek, profile.currentWeeklyDistanceMeters,
          profile.longestRecentRunDistanceMeters].every(n => Number.isSafeInteger(n) && n > 0) ||
        profile.currentRunningFrequencyDaysPerWeek > 7) {
      throw new HttpsError('failed-precondition', 'Check your usual running days and distances in your profile.')
    }
    const now = call.now?.() ?? new Date()
    const today = dateOnlyInTimeZone(now, profile.timeZone)
    const start = routineStart(today, previous)
    const recent = await Promise.all([0, 7, 14, 21].map(n => readWeekRuns(tx, owner, addDays(today, -6 - n))))
    const last = previous && routineOutings(previous).at(-1)!.date
    const hold = recent.flat().some(run => run.unusualPain)
      ? 'Pause and follow up on your reported symptoms before planning another week.'
      : last && today < last ? 'Check in after your last scheduled run.' : null
    const facts: Omit<RoutineReview, 'digest'> = {
      previous, start, available: profile.availableTrainingDays, count: profile.currentRunningFrequencyDaysPerWeek,
      weekly: profile.currentWeeklyDistanceMeters, longest: profile.longestRecentRunDistanceMeters,
      unit: profile.preferredDistanceUnit === 'kilometer' ? 'kilometer' : 'mile', hold,
    }
    const digest = createHash('sha256').update(canonicalJson([facts, today, profile.timeZone])).digest('hex')
    const review = { ...facts, digest }
    if (request.action === 'load') return review
    const choice = request.mutation
    if (choice.digest !== digest || choice.start !== start || (previous && !choice.comfortable) ||
        routineProblem(review, choice.runs)) throw new HttpsError('failed-precondition', 'Reopen your current routine.')
    const plan = { start, revision: revision + 1, runs: choice.runs }
    await publishDevelopmentWeek(tx, owner, {
      start, planId: developmentWeekPlanIds.usual, phase: 'base_building', name: 'My usual week',
      outings: routineOutings(plan).map(({ date, meters, kind }) => ({ date, kind, purpose: 'easy', targetDistance: meters })),
    }, now, restart)
    tx.set(ref, { ownerId: owner.id, plan, lastReceipt: { requestId: request.requestId, revision: plan.revision, digest: check!.digest } })
    return plan
  })
}
