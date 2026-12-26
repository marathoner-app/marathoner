import { randomUUID } from 'node:crypto'
import { deleteApp, initializeApp } from 'firebase-admin/app'
import { getFirestore, Timestamp } from 'firebase-admin/firestore'
import { afterAll, beforeAll, expect, it } from 'vitest'
import { createDateOnly, createIanaTimeZone, createUtcDateTime } from '../../src/domain/training/dates.js'
import { developmentWeekPlanIds as ids, developmentWeekWorkoutId } from '../../src/domain/training/developmentWeekIds.js'
import { createCompletedRunId, createUserId, type TrainingPlanId } from '../../src/domain/training/identifiers.js'
import { addDays } from '../../src/domain/training/rehearsalWeekCalendar.js'
import { createDurationSeconds, milesToMeters } from '../../src/domain/training/units.js'
import { completedRunAdminDocument } from './firestoreCompletedRunDocuments.js'
import { calendarDays, type PersonalDecision } from '../../src/domain/training/fourDayPersonal.js'
import type { FourToFiveStart } from '../../src/domain/training/fiveDayPersonalCalendar.js'
import { executeFiveDayMarathon } from './fiveDayMarathon.js'
import { executeFuturePlanGoal } from './futurePlanGoal.js'
import { executeFourToFive } from './fourToFive.js'
import { executeThreeDayCalendar } from './threeDayCalendar.js'
import type { FourToThreeStart } from '../../src/domain/training/fourToThree.js'
import { executeFourDayTraining as execute } from './fourDayTraining.js'

const admin = initializeApp({ projectId: 'demo-marathoner' }, 'four-day-training')
const database = getFirestore(admin)
beforeAll(() => {
  if (!/^127\.0\.0\.1:\d+$/.test(process.env.FIRESTORE_EMULATOR_HOST ?? '')) throw new Error('Use the local emulator.')
})
afterAll(() => deleteApp(admin))
const date = (n: number) => addDays(createDateOnly('2026-01-05'), n)

function opening(priority: 'weeklyMiles' | 'longRun', offset = 0): Extract<PersonalDecision, { kind: 'race' }> {
  return { kind: 'race', history: ['usual', 'recovery', 'usual', 'usual'], unavailable: [],
    choice: { kind: 'accept', raceDate: date(139 + offset), opening: '30/12', split: 'similar', priority,
      fit: { usualMiles: [6, 6, 6, 14], repeatableWeeklyMiles: 35, repeatableEasyRunMiles: 7,
        repeatableLongRunMiles: 14, weeklyRhythmConfirmed: true, spacingConfirmed: true,
        earliestStartDate: date(offset), elapsedSecondsPerMile: 600, dayLimitsMinutes: [null, null, null, null] } } }
}

async function setup() {
  const ownerId = createUserId(randomUUID())
  const owner = database.doc('users/' + ownerId)
  const call = (offset: number, data: object) => ({
    database, ownerId, enabled: true, appVerified: true, now: () => new Date(date(offset) + 'T18:00:00Z'),
    data: { expectedOwnerId: ownerId, trainingWeek: true, ...data },
  })
  const load = (offset: number) => execute(call(offset, { action: 'load' }))
  const save = async (offset: number, decision: PersonalDecision) => {
    const { plan, facts } = await load(offset)
    return call(offset, { action: 'save', expectedRevision: plan?.revision ?? 0,
      requestId: randomUUID(), mutation: { decision, digest: facts!.digest } })
  }
  await database.doc('betaMemberships/' + ownerId).set({ schemaVersion: 1, userId: ownerId, status: 'approved',
    approvedAt: Timestamp.now(), approvedBy: 'emulator' })
  await owner.set({ userId: ownerId, timeZone: 'UTC', experienceLevel: 'consistent',
    currentWeeklyDistanceMeters: milesToMeters(32), currentRunningFrequencyDaysPerWeek: 4,
    longestRecentRunDistanceMeters: milesToMeters(14), preferredLongRunDay: 'sunday', availableTrainingDays: calendarDays })
  const plans = owner.collection('plans')
  const base = plans.doc(ids.fourBase)
  const race = plans.doc(ids.fourMarathon)
  const workouts = race.collection('workouts')
  async function log(planId: TrainingPlanId, offset: number, miles: number) {
    const startedAt = createUtcDateTime(date(offset) + 'T12:00:00Z')
    const plannedWorkoutId = developmentWeekWorkoutId(date(offset))
    const id = createCompletedRunId('run-' + offset)
    const ref = owner.collection('runs').doc(id)
    await ref.set(completedRunAdminDocument({ id, userId: ownerId, startedAt, timeZone: createIanaTimeZone('UTC'),
      createdAt: startedAt, updatedAt: startedAt, unusualPain: false,
      plannedWorkoutPlanId: planId, plannedWorkoutId,
      distance: milesToMeters(miles), duration: createDurationSeconds(miles * 600) }))
    return ref
  }

  return { owner, call, load, save, base, race, workouts, log }
}

it('keeps the base week, its linked outing and the practice record through conflict, stale review and approval', async () => {
  const { owner, call, load, save, base, race, workouts, log } = await setup()
  await expect(execute(call(0, { action: 'load', trainingWeek: undefined }))).rejects.toThrow()
  await expect(execute(call(0, { action: 'load', expectedOwnerId: randomUUID() }))).rejects.toThrow()
  const practice = owner.collection('internalRehearsals').doc('fourDay')
  await practice.set({ ownerId: owner.id, example: true })
  const first = await save(0, { kind: 'base', start: date(0), days: calendarDays, miles: [7, 6, 6, 13], donor: 'tuesday' })
  await execute(first)
  const sunday = base.collection('workouts').doc(developmentWeekWorkoutId(date(6)))
  expect((await sunday.get()).get('targetDistanceMeters')).toBe(milesToMeters(14))
  const choice = opening('weeklyMiles', 7)
  const stale = await save(6, choice)
  const link = await log(ids.fourBase, 6, 14)
  await sunday.update({ status: 'completed' })
  await expect(execute(stale)).rejects.toThrow(/changed/)
  await expect(execute(await save(6, { ...choice, unavailable: [date(43)] }))).rejects.toThrow(/no longer fits/)
  await expect(execute(await save(6, { ...choice, history: ['usual', 'building', 'usual', 'building'] }))).rejects.toThrow()
  expect((await load(6)).facts?.history.at(-1)?.completedLong).toBe(true)
  expect((await race.get()).exists).toBe(false)
  expect((await base.get()).get('status')).toBe('active')
  const request = await save(6, choice)
  const firstSave = await execute(request)
  expect(await execute(request)).toEqual(firstSave)
  expect((await base.get()).get('status')).toBe('archived')
  expect((await link.get()).get('plannedWorkoutPlanId')).toBe(ids.fourBase)
  expect((await sunday.get()).get('status')).toBe('completed')
  expect((await workouts.get()).size).toBe(80)
  expect((await workouts.doc(developmentWeekWorkoutId(date(146))).get()).get('targetDistanceMeters')).toBe(42195)
  expect((await practice.get()).data()).toEqual({ ownerId: owner.id, example: true })
})

it.each(['weeklyMiles', 'longRun'] as const)('rechecks recovery and protects recorded work for %s', async priority => {
  const { load, save, workouts, log } = await setup()
  const workout = (offset: number) => workouts.doc(developmentWeekWorkoutId(date(offset)))
  await execute(await save(0, opening(priority)))
  // The authored recovery week deliberately drops Sunday from 13 to 11 miles.
  await log(ids.fourMarathon, 27, 11)
  await workout(27).update({ status: 'completed' })
  const { facts, plan } = await load(27)
  expect(facts?.history.at(-1)).toMatchObject({ longMiles: 11, completedLong: true })
  expect(plan?.race?.priority).toBe(priority)
  const move = priority === 'weeklyMiles'
  const change: PersonalDecision = { kind: 'apply', weekNumber: 6, minuteLimits: [70, 60, 60, 140],
    comfortableEasyMiles: [move ? 7 : 6, 6, 6], feelsRecovered: true, secondsPerMile: 600, proposedMiles: [move ? 7 : 6, 6, 6, 14] }
  await expect(execute(await save(27, { ...change, feelsRecovered: false }))).rejects.toThrow()
  const request = await save(27, change)
  const outdated = await save(27, change)
  await workout(38).update({ status: 'completed' })
  await expect(execute(request)).rejects.toThrow(/recorded run/)
  await workout(38).update({ status: 'planned' })
  const link = await log(ids.fourMarathon, 36, 6)
  await expect(execute(request)).rejects.toThrow(/recorded run/)
  await link.delete()
  const before = await workouts.get()
  const result = await execute(request)
  expect(await execute(request)).toEqual(result)
  await expect(execute(outdated)).rejects.toThrow()
  expect((await load(28)).plan?.race).toMatchObject({ priority, weekChanges: [{ weekNumber: 6, miles: change.proposedMiles }] })
  const after = await workouts.get()
  expect(after.size).toBe(80)
  for (const [i, doc] of after.docs.entries()) {
    if (doc.id === workout(38).id) expect(doc.get('targetDistanceMeters')).toBe(milesToMeters(6))
    else if (move && doc.id === workout(36).id) expect(doc.get('targetDistanceMeters')).toBe(milesToMeters(7))
    else expect(doc.data()).toEqual(before.docs[i].data())
  }
})

it('leaves another active plan intact and checks later limits before accepting an opening', async () => {
  const { owner, save, race, workouts } = await setup()
  const choice = opening('weeklyMiles')
  const conflicting = { ...choice, choice: { ...choice.choice,
    fit: { ...choice.choice.fit, dayLimitsMinutes: [null, 60, null, null] } } }
  await expect(execute(await save(0, conflicting))).rejects.toThrow(/no longer fits/)
  const request = await save(0, choice)
  const other = owner.collection('plans').doc('existing')
  await other.set({ status: 'active' })
  await expect(execute(request)).rejects.toThrow(/calendar changed/)
  expect((await other.get()).get('status')).toBe('active')
  expect((await race.get()).exists).toBe(false)
  expect((await workouts.get()).empty).toBe(true)
})

async function splitSetup() {
  const runner = await setup()
  const { owner, load, call } = runner
  await owner.update({ currentWeeklyDistanceMeters: milesToMeters(30), longestRecentRunDistanceMeters: milesToMeters(12),
    availableTrainingDays: [...calendarDays, 'wednesday'] })
  const race = owner.collection('plans').doc(ids.fiveDayMarathon)
  const workouts = race.collection('workouts')
  async function approval(offset = 0, start = 0) {
    const { plan, facts } = await load(offset)
    const mutation: FourToFiveStart = {
      kind: 'split', sourceRevision: plan?.revision ?? 0, digest: facts!.digest, history: ['usual', 'usual', 'recovery', 'usual'],
      usualMiles: [6, 6, 6, 12], earliestStartDate: date(start),
      comparison: { raceDate: date(start + 139), weekly: 30, easy: 6, long: 12, weeklyLongRun: true, spacing: true,
        raceAvailable: true, pace: 10, limits: { wednesday: 40 }, unavailable: [] },
    }
    return call(offset, { action: 'save', expectedRevision: 0, requestId: randomUUID(), mutation })
  }
  return { ...runner, race, workouts, approval }
}

it('rechecks the four-day base and archives it only on approval, retaining its links and reported frequency', async () => {
  const { owner, approval, base, save, log, workouts, race } = await splitSetup()
  await execute(await save(0, { kind: 'base', start: date(0), days: calendarDays, miles: [6, 6, 6, 12], donor: null }))
  await expect(executeFourToFive(await approval(1, 7))).rejects.toThrow()
  const stale = await approval(6, 7)
  const link = await log(ids.fourBase, 6, 12)
  const sunday = base.collection('workouts').doc(developmentWeekWorkoutId(date(6)))
  await sunday.update({ status: 'completed' })
  await expect(executeFourToFive(stale)).rejects.toThrow(/changed/)
  const before = (await link.get()).data()
  const request = await approval(6, 7)
  await owner.update({ availableTrainingDays: calendarDays })
  await expect(executeFourToFive(request)).rejects.toThrow(/changed/)
  await expect(executeFourToFive(await approval(6, 7))).rejects.toThrow()
  expect((await base.get()).get('status')).toBe('active')
  expect((await workouts.get()).empty).toBe(true)
  await owner.update({ availableTrainingDays: [...calendarDays, 'wednesday'] })
  const valid = await approval(6, 7)
  const result = await executeFourToFive(valid)
  expect(await executeFourToFive(valid)).toEqual(result)
  await expect(executeFourToFive(request)).rejects.toThrow()
  expect((await base.get()).get('status')).toBe('archived')
  expect((await race.get()).get('status')).toBe('active')
  expect((await workouts.get()).size).toBe(100)
  expect((await link.get()).data()).toEqual(before)
  expect((await sunday.get()).get('status')).toBe('completed')
  expect((await owner.get()).get('currentRunningFrequencyDaysPerWeek')).toBe(4)
})

it.each(['hard', 'stay easy', 'pickups'])('keeps the fifth day easy after the first report and handles %s', async outcome => {
  const { approval, call, log, workouts } = await splitSetup()
  await executeFourToFive(await approval())
  const snapshot = async () => (await workouts.get()).docs.map(doc => doc.data())
  const before = await snapshot()
  expect(before.slice(0, 5).map(doc => doc.targetDistanceMeters)).toEqual([4, 2, 6, 6, 12].map(milesToMeters))
  expect(before.some(doc => doc.purpose === 'intervals')).toBe(false)
  await Promise.all([1, 2, 3, 5, 6].map((offset, i) => log(ids.fiveDayMarathon, offset, [4, 2, 6, 6, 12][i])))
  const loadRace = () => executeFiveDayMarathon(call(6, { action: 'load' }))
  const { facts } = await loadRace()
  expect(facts).toMatchObject({ completed: 5, blocked: null })
  // Each Track distance is stored in whole meters.
  expect(facts!.actualMiles).toBeCloseTo(30, 2)
  const digest = facts!.digest
  const save = (expectedRevision: number, mutation: object) => executeFiveDayMarathon(call(6,
    { action: 'save', requestId: randomUUID(), expectedRevision, mutation: { ...mutation, digest } }))
  await expect(save(1, { kind: 'choice', pickups: true })).rejects.toThrow()
  await save(1, { kind: 'report', week: 1, feel: outcome === 'hard' ? 'hard' : 'comfortable', repeatable: true })
  expect(await snapshot()).toEqual(before)
  if (outcome === 'hard') await expect(save(2, { kind: 'choice', pickups: true })).rejects.toThrow()
  else await save(2, { kind: 'choice', pickups: outcome === 'pickups' })
  const after = await snapshot()
  if (outcome === 'pickups') {
    expect(after[5]).toMatchObject({ purpose: 'intervals', targetDistanceMeters: milesToMeters(4) })
    expect(after[6]).toMatchObject({ purpose: 'easy', targetDistanceMeters: milesToMeters(2) })
    expect(after.slice(6)).toEqual(before.slice(6))
  } else expect(after).toEqual(before)
  expect((await loadRace()).plan?.accepted.kind).toBe('split')
})

it('rechecks the four-day base before accepting only the finish calendar and preserves earlier links', async () => {
  const { owner, call, load, save, base, race, log } = await setup()
  await owner.update({ currentWeeklyDistanceMeters: milesToMeters(30), longestRecentRunDistanceMeters: milesToMeters(12) })
  await execute(await save(0, { kind: 'base', start: date(0), days: calendarDays, miles: [6, 6, 6, 12], donor: null }))
  const choice = opening('weeklyMiles', 7)
  const finish = async (): Promise<FourToThreeStart> => ({
    kind: 'finish', sourceRevision: 1, digest: (await load(6)).facts!.digest, raceDate: date(146),
    history: choice.history, fit: { ...choice.choice.fit, usualMiles: [6, 6, 6, 12], repeatableWeeklyMiles: 30,
      repeatableEasyRunMiles: 6, repeatableLongRunMiles: 12 },
    longerDate: date(-15), familiarLongMinutes: 45, growingDay: 'tuesday', unavailable: [],
    mode: { kind: 'continuous' }, cutoffMinutes: null, confirmed: true,
  })
  const approve = async (mutation: FourToThreeStart, requestId = randomUUID()) =>
    executeThreeDayCalendar(call(6, { action: 'save', requestId, expectedRevision: 0, mutation }))
  const stale = await finish()
  const link = await log(ids.fourBase, 6, 12)
  const last = base.collection('workouts').doc(developmentWeekWorkoutId(date(6)))
  await last.update({ status: 'completed' })
  await expect(approve(stale)).rejects.toThrow(/changed/)
  const request = await finish()
  await expect(approve({ ...request, sourceRevision: 0 })).rejects.toThrow(/changed/)
  await expect(approve({ ...request, confirmed: false })).rejects.toThrow()
  await expect(approve({ ...request, unavailable: [date(146)] })).rejects.toThrow()
  const three = owner.collection('plans').doc(ids.threeDay)
  expect((await three.get()).exists).toBe(false)
  expect((await base.get()).get('status')).toBe('active')
  const requestId = randomUUID()
  const saved = await approve(request, requestId)
  expect(saved.plan).toMatchObject({ source: 'fourDayRoutine', sourceRevision: 1, mode: request.mode })
  expect(await approve(request, requestId)).toEqual(saved)
  expect(await executeThreeDayCalendar(call(6, { action: 'load' }))).toEqual(saved)
  await expect(approve({ ...request, familiarLongMinutes: 40 }, requestId)).rejects.toMatchObject({ code: 'already-exists' })
  await expect(approve(request)).rejects.toMatchObject({ code: 'aborted' })
  await expect(execute(await save(6, { ...choice, choice: { ...choice.choice, fit: request.fit } }))).rejects.toThrow()
  expect((await race.get()).exists).toBe(false)
  expect((await three.collection('workouts').get()).size).toBe(60)
  expect((await three.get()).get('status')).toBe('active')
  expect((await base.get()).get('status')).toBe('archived')
  expect((await link.get()).get('plannedWorkoutPlanId')).toBe(ids.fourBase)
  expect((await last.get()).get('status')).toBe('completed')
})

it('keeps future goals separate from base approvals, linked runs and other accounts', async () => {
  const { owner, call, load, save, base, log } = await setup()
  const second = await setup()
  await execute(await save(0, { kind: 'base', start: date(0), days: calendarDays, miles: [6, 6, 6, 14], donor: null }))
  const link = await log(ids.fourBase, 1, 6)
  const before = await load(6)
  const snapshot = async () => Promise.all([owner, base, link, owner.collection('internalRehearsals').doc('trainingFourDay')]
    .map(async ref => (await ref.get()).data()))
  const original = await snapshot()
  const example = opening('longRun', 7)
  const comparison = { digest: before.facts!.digest, history: example.history, sourceRevision: 1, fit: example.choice.fit,
    raceDate: example.choice.raceDate, unavailable: [], wednesdayLimit: null }
  const run = (data: object) => executeFuturePlanGoal(call(6, data))
  const read = () => run({ action: 'load' })
  const change = (expectedRevision: number, mutation: object, requestId = randomUUID()) =>
    run({ action: 'save', expectedRevision, mutation, requestId })
  const first = { target: 'four', comparison }
  const clear = { target: null, comparison: null }
  expect(await read()).toEqual({ goal: null })
  await expect(run({ action: 'load', trainingWeek: undefined })).rejects.toThrow()
  await expect(run({ action: 'load', expectedOwnerId: second.owner.id })).rejects.toThrow()
  await expect(change(0, { ...first, approve: true })).rejects.toThrow()
  await expect(change(0, { ...first, comparison: { ...comparison, sourceRevision: 0 } })).rejects.toThrow()
  const id = randomUUID()
  const saved = await change(0, first, id)
  expect(saved.goal).toEqual({ ...first, revision: 1 })
  expect(await change(0, first, id)).toEqual(saved)
  expect(await read()).toEqual(saved)
  expect(await executeFuturePlanGoal(second.call(6, { action: 'load' }))).toEqual({ goal: null })
  await expect(change(0, clear, id)).rejects.toMatchObject({ code: 'already-exists' })
  await expect(change(0, clear)).rejects.toMatchObject({ code: 'aborted' })
  expect((await change(1, { ...first, target: 'five' })).goal?.revision).toBe(2)
  await log(ids.fourBase, 3, 6)
  await expect(change(2, first)).rejects.toMatchObject({ code: 'failed-precondition' })
  expect((await change(2, clear)).goal).toEqual({ ...clear, revision: 3 })
  await expect(change(0, first)).rejects.toMatchObject({ code: 'aborted' })
  expect(await snapshot()).toEqual(original)
  expect((await load(6)).plan).toEqual(before.plan)
})

it.each(['weeklyMiles', 'longRun'] as const)('keeps a one-off date decision across reload and later edits for %s', async priority => {
  const { load, save, workouts, log, owner } = await setup()
  const workout = (offset: number) => workouts.doc(developmentWeekWorkoutId(date(offset)))
  await execute(await save(0, { ...opening(priority), unavailable: [date(9)] }))
  const move: PersonalDecision = { kind: 'move', date: date(1), to: date(2), confirmed: true }
  const skip: PersonalDecision = { kind: 'skip', date: date(3) }
  const request = await save(0, move)
  const stale = await save(0, skip)
  const before = await workouts.get()
  const approved = await execute(request)
  expect(await execute(request)).toEqual(approved)
  await expect(execute(stale)).rejects.toThrow()
  await expect(execute(await save(0, move))).rejects.toThrow()
  await expect(execute(await save(0, { ...move, date: date(8), to: date(9) }))).rejects.toThrow()
  const after = await workouts.get()
  expect(after.size).toBe(80)
  for (const [i, doc] of after.docs.entries()) {
    if (doc.id === workout(1).id) expect(doc.data()).toMatchObject({
      scheduledDate: date(2), targetDistanceMeters: milesToMeters(6), purpose: 'easy', status: 'planned',
    })
    else expect(doc.data()).toEqual(before.docs[i].data())
  }
  const run = await log(ids.fourMarathon, 2, 6)
  await run.update({ plannedWorkoutId: workout(1).id })
  await workout(1).update({ status: 'completed' })
  await execute(await save(2, skip))
  expect((await workout(3).get()).data()).toMatchObject({ status: 'skipped', scheduledDate: date(3) })
  expect((await workout(1).get()).get('status')).toBe('completed')
  expect((await workout(6).get()).get('targetDistanceMeters')).toBe(milesToMeters(12))
  expect((await workout(8).get()).get('scheduledDate')).toBe(date(8))
  const change: PersonalDecision = { kind: 'apply', weekNumber: 6, minuteLimits: [70, 60, 60, 140],
    comfortableEasyMiles: [priority === 'weeklyMiles' ? 7 : 6, 6, 6], feelsRecovered: true, secondsPerMile: 600,
    proposedMiles: [priority === 'weeklyMiles' ? 7 : 6, 6, 6, 14] }
  await execute(await save(2, change))
  const later = { ...move, date: date(36), to: date(37) }
  await execute(await save(2, later))
  await expect(execute(await save(2, change))).rejects.toThrow(/already has a date change/)
  expect((await workout(36).get()).get('targetDistanceMeters')).toBe(milesToMeters(change.proposedMiles[0]))
  expect((await load(3)).plan).toMatchObject({ revision: 5, dateChanges: [move, skip, later], unavailable: [date(9)] })
  expect((await owner.collection('planState').doc('active').get()).get('activePlanRevision')).toBe(5)
})

it('rechecks the active revision, neighbors, activity, holds and protected dates before an advance change', async () => {
  const { owner, save, workouts, log } = await setup()
  await execute(await save(0, opening('weeklyMiles')))
  const move: PersonalDecision = { kind: 'move', date: date(1), to: date(2), confirmed: true }
  const state = owner.collection('planState').doc('active')
  const stale = await save(0, move)
  await state.update({ activePlanRevision: 2 })
  await expect(execute(stale)).rejects.toThrow(/changed/)
  await expect(execute(await save(1, move))).rejects.toThrow(/future/)
  for (const offset of [6, 134, 139]) {
    await expect(execute(await save(0, { kind: 'skip', date: date(offset) }))).rejects.toThrow()
  }
  const request = await save(0, move)
  const thursday = workouts.doc(developmentWeekWorkoutId(date(3)))
  await thursday.update({ scheduledDate: date(2) })
  await expect(execute(request)).rejects.toThrow(/week changed/)
  await thursday.update({ scheduledDate: date(3) })
  for (const offset of [1, 2, 8]) {
    const link = await log(ids.fourMarathon, offset, 6)
    if (offset === 8) await link.update({ plannedWorkoutId: developmentWeekWorkoutId(date(1)) })
    await expect(execute(request)).rejects.toThrow(/already recorded/)
    await link.delete()
  }
  const recent = await log(ids.fourMarathon, 0, 6)
  await recent.update({ unusualPain: true })
  await expect(execute(await save(0, move))).rejects.toThrow(/symptoms/)
  expect((await state.get()).get('activePlanRevision')).toBe(2)
})

async function recoverySetup(hard: number) {
  const account = await setup()
  const { save, workouts, log } = account
  await execute(await save(0, opening('weeklyMiles')))
  const workout = (day: number) => workouts.doc(developmentWeekWorkoutId(date(day)))
  // Same travel change for every runner, with the original Tuesday workout ID.
  await execute(await save(0, { kind: 'move', date: date(1), to: date(2), confirmed: true }))
  for (const [i, day] of [2, 3, 5, 6].entries()) {
    const ref = await log(ids.fourMarathon, day, day === 6 ? 12 : 6)
    const slot = workout(day === 2 ? 1 : day)
    await ref.update({ plannedWorkoutId: slot.id, perceivedEffort: i < hard ? 'harder_than_expected' : 'about_right' })
    await slot.update({ status: 'completed' })
  }
  return { ...account, workout }
}

const lighter: PersonalDecision = { kind: 'hold', version: 1, weekNumber: 2, miles: [6, 6, 6, 12] }

it.each([0, 1])('keeps week two after travel and %i unusually hard runs', async hard => {
  const { load, save, workout } = await recoverySetup(hard)
  expect((await load(6)).facts?.recovery).toEqual({ kind: 'steady' })
  await expect(execute(await save(6, lighter))).rejects.toThrow()
  expect((await workout(13).get()).get('targetDistanceMeters')).toBe(milesToMeters(13))
})

it('keeps planned dates and skips, caps only approved targets, and credits the revised Sunday', async () => {
  const { owner, load, save, workouts, workout, log } = await recoverySetup(2)
  await execute(await save(6, { kind: 'move', date: date(8), to: date(9), confirmed: true }))
  await execute(await save(6, { kind: 'skip', date: date(10) }))
  expect((await load(6)).facts?.recovery).toEqual({ kind: 'offer', dates: [date(2), date(3)], decision: lighter })
  const before = await workouts.get()
  await expect(execute(await save(6, { ...lighter, miles: [6, 6, 6, 11] }))).rejects.toThrow()
  const request = await save(7, lighter)
  const stale = await save(7, lighter)
  const result = await execute(request)
  expect(await execute(request)).toEqual(result)
  await expect(execute(stale)).rejects.toThrow()
  const after = await workouts.get()
  for (const [i, doc] of after.docs.entries()) {
    if (doc.id === workout(13).id) expect(doc.data()).toMatchObject({
      purpose: 'long', targetDistanceMeters: milesToMeters(12), scheduledDate: date(13), status: 'planned',
    })
    else expect(doc.data()).toEqual(before.docs[i].data())
  }
  expect((await load(7)).plan?.holds).toEqual([lighter])
  expect((await load(7)).facts?.recovery).toBeNull()
  expect((await owner.collection('planState').doc('active').get()).get('activePlanRevision')).toBe(5)
  await execute(await save(7, { kind: 'skip', date: date(12) }))
  await log(ids.fourMarathon, 13, 12)
  await workout(13).update({ status: 'completed' })
  expect((await load(13)).facts?.history.at(-1)?.completedLong).toBe(true)
  expect((await load(13)).facts?.recovery).toBeNull()
})

it('cannot approve stale effort, missing feedback, pain, a late import or an altered target', async () => {
  const { owner, load, save, workout, log } = await recoverySetup(2)
  const request = await save(6, lighter)
  const run = owner.collection('runs').doc('run-2')
  const original = (await run.get()).data()!
  await run.update({ perceivedEffort: 'about_right' })
  await expect(execute(request)).rejects.toThrow(/changed/)
  const missing = { ...original }
  delete missing.perceivedEffort
  await run.set(missing)
  expect((await load(6)).facts?.recovery).toEqual({ kind: 'missing', dates: [date(2)] })
  await run.update({ unusualPain: true })
  await expect(execute(await save(6, lighter))).rejects.toThrow(/symptoms/)
  await run.set(original)
  await workout(6).update({ status: 'planned' })
  await expect(execute(request)).rejects.toThrow(/changed/)
  await workout(6).update({ status: 'completed' })
  await workout(13).update({ targetDistanceMeters: milesToMeters(14) })
  await expect(execute(request)).rejects.toThrow(/week has changed/)
  await workout(13).update({ targetDistanceMeters: milesToMeters(13) })
  await log(ids.fourMarathon, 8, 6)
  await expect(execute(request)).rejects.toThrow(/recorded run/)
  expect((await load(6)).plan?.revision).toBe(2)
  expect((await workout(13).get()).get('targetDistanceMeters')).toBe(milesToMeters(13))
})

it('rechecks manual weeks and the exact higher opening, then replays without losing the recovery week', async () => {
  const { load, save } = await setup()
  const weeks = [30, 32, 26, 32].map((miles, i) => ({
    date: date(-22 + i * 7), miles, longMiles: i === 2 ? 8 : 14,
  }))
  const start = opening('longRun')
  const decision = { ...start, weeks, history: ['usual', 'usual', 'recovery', 'usual'] as const,
    choice: { ...start.choice, opening: '35/14' as const } }
  await expect(execute(await save(0, { ...decision, history: [...decision.history] }))).rejects.toThrow()
  const checked = { ...decision, history: [...decision.history], confirmedOpening: [7, 7, 7, 14] as const }
  await expect(execute(await save(0, { ...checked, confirmedOpening: [6, 9, 6, 14] }))).rejects.toThrow()
  await expect(execute(await save(0, { ...checked, history: ['usual', 'usual', 'travel', 'usual'] }))).rejects.toThrow()
  await expect(execute(await save(0, { ...checked, weeks: weeks.map(w => ({ ...w, date: addDays(w.date, -7) })) }))).rejects.toThrow()
  const request = await save(0, checked)
  const accepted = await execute(request)
  expect(await execute(request)).toEqual(accepted)
  expect((await load(0)).plan?.intake).toEqual({ weeks, history: checked.history })
})

it.each(['finished', 'partial', 'missed'] as const)('records a four-day %s once, preserving the calendar and runs', async outcome => {
  const { owner, load, save, race, workouts } = await setup()
  await execute(await save(0, opening('weeklyMiles')))
  const snapshot = async () => (await workouts.get()).docs.map(doc => doc.data())
  const before = await snapshot()
  const decision = { kind: 'raceResult', raceDate: date(139), outcome } as const
  await expect(execute(await save(138, decision))).rejects.toThrow(/race day/)
  await expect(execute(await save(139, { ...decision, raceDate: date(138) }))).rejects.toThrow(/race day/)
  const request = await save(139, decision)
  const result = await execute(request)
  expect(await execute(request)).toEqual(result)
  expect((await load(140)).plan).toMatchObject({ revision: 2, raceOutcome: outcome })
  await expect(execute(await save(140, { ...decision, outcome: outcome === 'missed' ? 'finished' : 'missed' }))).rejects.toThrow(/closed/)
  expect((await race.get()).get('raceOutcome')).toBe(outcome)
  expect(await snapshot()).toEqual(before)
  expect((await owner.collection('runs').get()).empty).toBe(true)
})
