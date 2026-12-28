import type { PlanRestart } from './planRestart.js'
import { trackWeeks } from '../../src/domain/training/fourDayHistory.js'
import { createHash } from 'node:crypto'
import { HttpsError } from 'firebase-functions/v2/https'
import type { DocumentReference, Transaction } from 'firebase-admin/firestore'
import { canonicalJson } from '../../src/domain/materialCommands/contract.js'
import { createDateOnly, dateOnlyInTimeZone, isDateOnly, isIanaTimeZone } from '../../src/domain/training/dates.js'
import { developmentWeekPlanIds as ids, developmentWeekWorkoutId, plannedSkipNotes } from '../../src/domain/training/developmentWeekIds.js'
import { nextFourDayPlan, restoreFourDayCalendar } from '../../src/domain/training/fourDayAccountPlan.js'
import {
  baseIssue, baseOutings, decodePersonalFourDay, fourDayOutings, isPersonalDecision, personalComparison, patternIssue,
  personalVersion, withinLimits, type FourDayFacts, type PersonalDecision, type PersonalFourDay,
} from '../../src/domain/training/fourDayPersonal.js'
import { checkDateChange, datedOuting, type FourDayDateChange } from '../../src/domain/training/fourDayDateChange.js'
import { reviewFourDayRecovery } from '../../src/domain/training/fourDayRecovery.js'
import { addDays, isWeekday, scheduleWeekdays } from '../../src/domain/training/rehearsalWeekCalendar.js'
import { METERS_PER_MILE } from '../../src/domain/training/units.js'
import { plannedWorkoutFromAdminDocument } from './firestoreCompletedRunDocuments.js'
import { readWeekRuns } from './fiveDayWeekEvidence.js'
import { openMarathonPlan } from './marathonPlanStore.js'
import { publishDevelopmentWeek } from './publishDevelopmentWeek.js'
import { checkRehearsalSave, readRehearsalRecord, trainingWeekScope, withRehearsalAccount, personalCalendarEnabled, type RehearsalPlanCall } from './rehearsalPlanStore.js'

type Request = { decision: PersonalDecision; digest: string }
function valid(input: unknown): input is Request {
  return !!input && typeof input === 'object' && Object.keys(input).length === 2 &&
    'decision' in input && isPersonalDecision(input.decision) && 'digest' in input &&
    typeof input.digest === 'string' && /^[a-f0-9]{64}$/.test(input.digest)
}
function stop(message: string): never {
  throw new HttpsError('failed-precondition', message)
}
function miles(meters: number) {
  return Math.round(meters / METERS_PER_MILE * 100) / 100
}

export async function readFourDayFacts(tx: Transaction, owner: DocumentReference, current: PersonalFourDay | null, now: Date, restart?: PlanRestart): Promise<FourDayFacts> {
  const profile = restart?.profile ?? (await tx.get(owner)).data()
  if (!profile || profile.userId !== owner.id || !isIanaTimeZone(profile.timeZone) ||
      !Array.isArray(profile.availableTrainingDays) || !profile.availableTrainingDays.every(isWeekday) ||
      !Number.isSafeInteger(profile.currentWeeklyDistanceMeters) || !Number.isSafeInteger(profile.longestRecentRunDistanceMeters)) {
    stop('Review your saved running routine.')
  }
  const today = dateOnlyInTimeZone(now, profile.timeZone)
  const longDay = isWeekday(profile.preferredLongRunDay) ? profile.preferredLongRunDay : null
  const day = new Date(today + 'T00:00:00Z').getUTCDay()
  // Include the current Sunday when it is the day the runner reviews the finished week.
  const lastSunday = addDays(today, -day)
  const starts = [27, 20, 13, 6].map(offset => addDays(lastSunday, -offset))
  const weeks = await Promise.all([...starts, addDays(lastSunday, 1)].map(start => readWeekRuns(tx, owner, start)))
  const runs = weeks.flat().filter(run => dateOnlyInTimeZone(new Date(run.startedAt), run.timeZone) <= today)
  const planId = current?.race ? ids.fourMarathon : current?.base ? ids.fourBase : null
  const workouts = planId ? (await tx.get(owner.collection('plans').doc(planId).collection('workouts')
    .where('scheduledDate', '>=', starts[0]).where('scheduledDate', '<=', today))).docs.map(doc =>
    plannedWorkoutFromAdminDocument(doc.id, doc.data())) : []
  const history = starts.map((start, i) => {
    const date = longDay ? scheduleWeekdays(start, [longDay])[0].date : addDays(start, 6)
    const outings = weeks[i].filter(run => dateOnlyInTimeZone(new Date(run.startedAt), run.timeZone) === date)
    const completedLong = workouts.some(w => w?.userId === owner.id && w.planId === planId &&
      w.scheduledDate === date && w.kind === 'run' && w.purpose === 'long' && w.status === 'completed' &&
      outings.some(r => r.plannedWorkoutPlanId === planId && r.plannedWorkoutId === w.id && r.distance >= (w.targetDistance ?? 0)))
    return { date, completedLong, miles: miles(weeks[i].reduce((sum, run) => sum + run.distance, 0)),
      longMiles: outings.length ? miles(Math.max(...outings.map(run => run.distance))) : null }
  })
  const facts = {
    today, available: profile.availableTrainingDays, longDay, weekly: miles(profile.currentWeeklyDistanceMeters),
    longest: miles(profile.longestRecentRunDistanceMeters), history,
    race: isDateOnly(profile.targetRace?.date) ? profile.targetRace.date : null,
    hold: profile.experienceLevel !== 'consistent' || profile.currentRunningFrequencyDaysPerWeek !== 4
      ? 'Review your current training frequency. This calendar expects four regular running days.'
      : runs.some(run => run.unusualPain) ? 'Pause and follow up on the symptoms you recorded before changing your training.'
      : null,
  }
  const recovery = current?.race && !facts.hold
    ? reviewFourDayRecovery(current.race, current.holds ?? [], current.dateChanges ?? [], today, owner.id, workouts, runs)
    : null
  const activeRevision = current?.race ? (await tx.get(owner.collection('planState').doc('active'))).get('activePlanRevision') : null
  const digest = createHash('sha256').update(canonicalJson([facts, recovery, profile.timeZone, activeRevision ?? null, runs.map(run =>
    [run.id, run.updatedAt, run.distance, run.perceivedEffort ?? null, run.workoutAssessment ?? null, run.plannedWorkoutPlanId ?? null, run.plannedWorkoutId ?? null])])).digest('hex')
  return { ...facts, recovery, digest }
}

async function applyChange(tx: Transaction, owner: DocumentReference, now: Date, previous: PersonalFourDay,
  next: PersonalFourDay, week: number) {
  if (!previous.race || !next.race) stop('Review your accepted calendar.')
  const changes = previous.dateChanges ?? []
  const store = await openMarathonPlan(tx, owner, now, ids.fourMarathon, ids.fourMarathon)
  const original = fourDayOutings(previous.race, previous.holds, changes).filter(run => run.week === week)
  const changed = fourDayOutings(next.race, next.holds, changes).filter(run => run.week === week)
  const monday = addDays(original[0].date, -1)
  const scheduled = await tx.get(store.workouts.where('scheduledDate', '>=', monday).where('scheduledDate', '<=', original[3].date))
  if (scheduled.size !== original.length || (await readWeekRuns(tx, owner, monday)).length) {
    stop('This week has changed or already has a recorded run. Reopen Plan.')
  }
  const linked = await tx.get(owner.collection('runs').where('plannedWorkoutPlanId', '==', ids.fourMarathon))
  for (const [i, run] of original.entries()) {
    const slot = datedOuting(run.date, changes)
    const doc = scheduled.docs.find(item => item.id === developmentWeekWorkoutId(run.date))
    const saved = doc && plannedWorkoutFromAdminDocument(doc.id, doc.data())
    if (!doc || !saved || saved.userId !== owner.id || saved.planId !== ids.fourMarathon ||
        (slot.skipped ? saved.status !== 'skipped' || saved.notes !== plannedSkipNotes : saved.status !== 'planned') ||
        saved.scheduledDate !== slot.date || saved.phase !== 'marathon_training' || saved.kind !== 'run' ||
        saved.purpose !== run.purpose || saved.targetDistance !== run.targetDistance || saved.targetDuration !== undefined ||
        linked.docs.some(link => link.get('plannedWorkoutId') === doc.id)) {
      stop('This week has changed or already has a recorded run. Reopen Plan.')
    }
    if (changed[i].targetDistance !== run.targetDistance) {
      tx.update(doc.ref, { targetDistanceMeters: changed[i].targetDistance, updatedAt: store.timestamp })
    }
  }
  tx.update(store.plan, { updatedAt: store.timestamp })
  store.advanceRevision()
}

async function applyDateChange(tx: Transaction, owner: DocumentReference, now: Date, previous: PersonalFourDay,
  decision: FourDayDateChange) {
  const { race, dateChanges: changes = [], unavailable = [], holds } = previous
  if (!race) stop('Review your accepted calendar.')
  const { week } = checkDateChange(restoreFourDayCalendar(race), decision, changes, unavailable)
  const store = await openMarathonPlan(tx, owner, now, ids.fourMarathon, ids.fourMarathon)
  const monday = addDays(createDateOnly(week.dates[0]), -1)
  const id = developmentWeekWorkoutId(decision.date)
  const [scheduled, linked, runs] = await Promise.all([
    tx.get(store.workouts.where('scheduledDate', '>=', monday).where('scheduledDate', '<=', week.dates[3])),
    tx.get(owner.collection('runs').where('plannedWorkoutId', '==', id)),
    readWeekRuns(tx, owner, monday),
  ])
  if (linked.docs.some(doc => doc.get('plannedWorkoutPlanId') === ids.fourMarathon) || runs.some(run => {
    const date = dateOnlyInTimeZone(new Date(run.startedAt), run.timeZone)
    return date === decision.date || (decision.kind === 'move' && date === decision.to)
  })) stop('A run is already recorded. Review Track before changing this workout.')

  // Validate the whole week before changing one document. Another day may
  // already be complete, but a new or displaced neighbor can invalidate spacing.
  const expected = fourDayOutings(race, holds, changes).filter(run => run.week === week.number)
  if (scheduled.size !== expected.length) stop('Your week changed. Reopen Plan.')
  for (const run of expected) {
    const slot = datedOuting(run.date, changes)
    const doc = scheduled.docs.find(item => item.id === developmentWeekWorkoutId(run.date))
    const saved = doc && plannedWorkoutFromAdminDocument(doc.id, doc.data())
    if (!saved || saved.userId !== owner.id || saved.planId !== ids.fourMarathon ||
        saved.scheduledDate !== slot.date || saved.phase !== 'marathon_training' || saved.kind !== 'run' ||
        saved.purpose !== run.purpose || saved.targetDistance !== run.targetDistance || saved.targetDuration !== undefined ||
        (slot.skipped ? saved.status !== 'skipped' || saved.notes !== plannedSkipNotes : saved.status === 'skipped') ||
        (run.date === decision.date && saved.status !== 'planned')) stop('Your week changed. Reopen Plan.')
  }
  const fields = decision.kind === 'move' ? { scheduledDate: decision.to } : { status: 'skipped', notes: plannedSkipNotes }
  tx.update(store.workouts.doc(id), { ...fields, updatedAt: store.timestamp })
  tx.update(store.plan, { updatedAt: store.timestamp })
  store.advanceRevision()
}

async function approve(tx: Transaction, owner: DocumentReference, now: Date, previous: PersonalFourDay | null,
  facts: FourDayFacts, decision: PersonalDecision, restart?: PlanRestart): Promise<PersonalFourDay> {
  const revision = (previous?.revision ?? 0) + 1
  if (previous?.raceOutcome) stop('This training block is closed.')
  if (decision.kind === 'raceResult') {
    if (!previous?.race || decision.raceDate !== previous.race.raceDate || facts.today < decision.raceDate) {
      stop('Record your result on or after race day.')
    }
    const store = await openMarathonPlan(tx, owner, now, ids.fourMarathon, ids.fourMarathon)
    await store.recordResult(decision.raceDate, decision.outcome)
    return { ...previous, revision, raceOutcome: decision.outcome }
  }
  if (facts.hold) stop(facts.hold)
  const base = previous?.base ?? null
  if (decision.kind === 'base') {
    if (previous?.race || (base && decision.start <= base.start)) stop('Reopen your current training week.')
    const issue = baseIssue(facts, decision)
    if (issue || !facts.longDay) stop(issue ?? 'Choose your long day.')
    await publishDevelopmentWeek(tx, owner, { name: 'Four-day base', phase: 'base_building', start: decision.start,
      planId: ids.fourBase, outings: baseOutings(decision, facts.longDay) }, now, restart)
    return { version: personalVersion, revision, base: decision, race: null }
  }
  if (decision.kind === 'race') {
    if (previous?.race) stop('You already have an active race plan.')
    const { choice, history, unavailable, weeks = trackWeeks(facts), confirmedOpening } = decision
    const fit = personalComparison(facts, choice.fit, choice.raceDate, history, unavailable, weeks, confirmedOpening ? [confirmedOpening] : [])
    if (![...fit.recommended, ...fit.alternatives].some(o => o.calendar.opening === choice.opening && o.calendar.split === choice.split)) {
      stop('This calendar no longer fits the routine or dates you reviewed.')
    }
    const race = nextFourDayPlan(null, choice, facts.today)
    const store = await openMarathonPlan(tx, owner, now, ids.fourMarathon, base ? ids.fourBase : null)
    await store.start('Four-day marathon', addDays(createDateOnly(race.raceDate), -139), fourDayOutings(race))
    return { version: personalVersion, revision, base, race, unavailable, dateChanges: [], intake: { weeks, history } }
  }
  if (!previous?.race || patternIssue(facts)) stop('Review your accepted calendar and available days.')
  const changes = previous.dateChanges ?? []
  const holds = previous.holds ?? []
  if (decision.kind === 'hold') {
    if (facts.recovery?.kind !== 'offer' || canonicalJson(facts.recovery.decision) !== canonicalJson(decision)) {
      stop('Your recent runs or next week changed. Reopen Training Check.')
    }
    const next = { ...previous, revision, holds: [...holds, decision] }
    await applyChange(tx, owner, now, previous, next, decision.weekNumber)
    return next
  }
  if (decision.kind !== 'apply') {
    if (decision.date <= facts.today) stop('Choose a future workout.')
    await applyDateChange(tx, owner, now, previous, decision)
    return { ...previous, revision, dateChanges: [...changes, decision] }
  }
  const week = restoreFourDayCalendar(previous.race).weeks.find(w => w.number === decision.weekNumber)
  if (holds.some(h => h.weekNumber === decision.weekNumber)) stop('This week already has an approved recovery change.')
  if (changes.some(edit => week?.dates.includes(edit.date))) stop('This week already has a date change.')
  if (!withinLimits(previous.race, decision.minuteLimits, decision.proposedMiles, decision.secondsPerMile)) {
    stop('Review the accepted calendar and its time limits.')
  }
  const race = nextFourDayPlan(previous.race, decision, facts.today)
  const next = { ...previous, revision, race }
  await applyChange(tx, owner, now, previous, next, decision.weekNumber)
  return next
}

export async function executeFourDayTraining(call: RehearsalPlanCall) {
  const scope = trainingWeekScope(call)
  if (!scope.training || !personalCalendarEnabled(call)) {
    throw new HttpsError('permission-denied', 'Use a local personal calendar.')
  }
  return withRehearsalAccount<Request, { plan: PersonalFourDay | null; facts?: FourDayFacts }>(
    scope.request, valid, async (tx, owner, request, restart) => {
      const ref = owner.collection('internalRehearsals').doc('trainingFourDay')
      const { record: plan, receipt } = restart ? { record: null, receipt: null } : await readRehearsalRecord(tx, ref, owner.id, 'plan', decodePersonalFourDay)
      const check = request.action === 'save' ? checkRehearsalSave(plan?.revision ?? 0, receipt, request) : null
      if (check?.replay) return { plan }
      const now = call.now?.() ?? new Date()
      const facts = await readFourDayFacts(tx, owner, plan, now, restart)
      if (request.action === 'load' || !check) return { plan, facts }
      if (request.mutation.digest !== facts.digest) stop('Your runs, dates or routine changed. Reopen Training Check.')
      let next: PersonalFourDay
      try {
        if (restart && request.mutation.decision.kind !== 'base') stop('Review a base week before choosing a race plan.')
        next = await approve(tx, owner, now, plan, facts, request.mutation.decision, restart)
      } catch (error) {
        if (error instanceof HttpsError || (error instanceof Error && 'code' in error)) throw error
        stop('The proposed week no longer matches your calendar. Reopen Training Check.')
      }
      tx.set(ref, { ownerId: owner.id, plan: next, lastReceipt: {
        requestId: request.requestId, digest: check.digest, revision: next.revision,
      } })
      return { plan: next }
    })
}
