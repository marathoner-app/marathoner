import { randomUUID } from 'node:crypto'
import { deleteApp, initializeApp } from 'firebase-admin/app'
import { getFirestore, Timestamp } from 'firebase-admin/firestore'
import { afterAll, beforeAll, expect, it } from 'vitest'
import { createDateOnly, createIanaTimeZone, createUtcDateTime } from '../../src/domain/training/dates.js'
import { developmentWeekPlanIds as ids, developmentWeekWorkoutId } from '../../src/domain/training/developmentWeekIds.js'
import { createCompletedRunId, createUserId, type TrainingPlanId } from '../../src/domain/training/identifiers.js'
import { addDays, weekdays } from '../../src/domain/training/rehearsalWeekCalendar.js'
import { createDurationSeconds, milesToMeters } from '../../src/domain/training/units.js'
import { completedRunAdminDocument } from './firestoreCompletedRunDocuments.js'
import { initialFiveDayNextWeekAnswers } from '../../src/domain/training/fiveDayNextWeek.js'
import { createFiveDayNextWeekClient } from '../../src/services/fiveDayNextWeekClient.js'
import { createFiveDayWeekEvidenceClient } from '../../src/services/fiveDayWeekEvidenceClient.js'
import { executeFiveDayNextWeek } from './fiveDayNextWeek.js'
import { executeFiveDayWeekEvidence } from './fiveDayWeekEvidence.js'
import { executeFiveDayAccountWeek } from './fiveDayAccountWeek.js'
import { executeFiveDayMarathon } from './fiveDayMarathon.js'

const admin = initializeApp({ projectId: 'demo-marathoner' }, 'five-day-marathon')
const database = getFirestore(admin)
beforeAll(() => {
  if (!/^127\.0\.0\.1:\d+$/.test(process.env.FIRESTORE_EMULATOR_HOST ?? '')) throw new Error('Use the local emulator.')
})
afterAll(() => deleteApp(admin))
const date = (n: number) => addDays(createDateOnly('2026-01-05'), n)
const comparison = { weekly: 30, easy: 6, long: 12, weeklyLongRun: true, raceAvailable: true,
  raceDate: date(146), spacing: true, pace: 10, limits: {}, unavailable: [] }

async function setup() {
  const ownerId = createUserId(randomUUID())
  const owner = database.doc('users/' + ownerId)
  const call = (offset: number, data: object) => ({
    database, ownerId, enabled: true, appVerified: true, now: () => new Date(date(offset) + 'T18:00:00Z'),
    data: { expectedOwnerId: ownerId, trainingWeek: true, ...data },
  })
  const load = (offset: number) => executeFiveDayMarathon(call(offset, { action: 'load' }))
  const save = (offset: number, expectedRevision: number, mutation: object) =>
    call(offset, { action: 'save', expectedRevision, requestId: randomUUID(), mutation })
  await database.doc('betaMemberships/' + ownerId).set({ schemaVersion: 1, userId: ownerId, status: 'approved',
    approvedAt: Timestamp.now(), approvedBy: 'emulator' })
  await owner.set({ userId: ownerId, timeZone: 'UTC', experienceLevel: 'consistent',
    currentWeeklyDistanceMeters: milesToMeters(30), currentRunningFrequencyDaysPerWeek: 7,
    longestRecentRunDistanceMeters: milesToMeters(16), preferredLongRunDay: 'sunday', availableTrainingDays: weekdays })
  await executeFiveDayAccountWeek(save(0, 0, { kind: 'startTraining', reviewedWeekStart: date(0),
    weeklyMiles: 30, elapsedMinutesPerMile: 10 }))
  const plans = owner.collection('plans')
  const base = plans.doc(ids.fiveDay)
  const race = plans.doc(ids.fiveDayMarathon)
  const workouts = race.collection('workouts')
  async function log(planId: TrainingPlanId, offset: number, miles: number) {
    const startedAt = createUtcDateTime(date(offset) + 'T12:00:00Z')
    const plannedWorkoutId = developmentWeekWorkoutId(date(offset))
    const id = createCompletedRunId('run-' + offset)
    const ref = owner.collection('runs').doc(id)
    await ref.set(completedRunAdminDocument({ id, userId: ownerId, startedAt, timeZone: createIanaTimeZone('UTC'),
      createdAt: startedAt, updatedAt: startedAt, unusualPain: false,
      ...(offset === 0 ? {} : { plannedWorkoutPlanId: planId, plannedWorkoutId }),
      distance: milesToMeters(miles), duration: createDurationSeconds(miles * 600) }))
    return ref
  }
  const baseRuns = await Promise.all([1, 2, 3, 5, 6].map((d, i) => log(ids.fiveDay, d, [6, 4, 6, 5, 9][i])))
  const accept = async () => save(6, 0, { kind: 'accept', comfortable: true, comparison, digest: (await load(6)).facts!.digest })
  return { call, owner, load, save, log, base, race, workouts, baseRuns, accept }
}

it('rechecks the actual personal week and profile, keeping practice, stale decisions and prior links separate', async () => {
  const { call, owner, load, log, base, race, workouts, baseRuns, accept } = await setup()
  await expect(executeFiveDayMarathon(call(6, { action: 'load', trainingWeek: undefined }))).rejects.toThrow()
  await expect(executeFiveDayMarathon(call(6, { action: 'load', expectedOwnerId: randomUUID() }))).rejects.toThrow()
  expect((await load(6)).facts).toMatchObject({ completed: 5, optionalMiles: 0, blocked: null })
  const original = await accept()
  const prior = (await baseRuns[0].get()).data()
  await log(ids.fiveDay, 0, 2)
  await expect(executeFiveDayMarathon(original)).rejects.toThrow(/changed/)
  expect((await load(6)).facts!.optionalMiles).toBeCloseTo(2)
  await baseRuns[0].update({ unusualPain: true })
  await expect(executeFiveDayMarathon(await accept())).rejects.toThrow(/symptoms/)
  await baseRuns[0].update({ unusualPain: false })
  await owner.update({ longestRecentRunDistanceMeters: milesToMeters(9) })
  await expect(executeFiveDayMarathon(await accept())).rejects.toThrow(/12-mile/)
  await owner.update({ longestRecentRunDistanceMeters: milesToMeters(16) })
  expect((await race.get()).exists).toBe(false)
  expect((await base.get()).get('status')).toBe('active')
  const approval = await accept()
  const result = await executeFiveDayMarathon(approval)
  expect(await executeFiveDayMarathon(approval)).toEqual(result)
  expect((await load(7)).plan).toEqual(result.plan)
  expect((await base.get()).get('status')).toBe('archived')
  expect((await race.get()).get('status')).toBe('active')
  expect((await workouts.get()).size).toBe(100)
  expect((await baseRuns[0].get()).data()).toEqual(prior)
  expect((await base.collection('workouts').get()).size).toBe(5)
})

it('saves a report without editing workouts and only changes a still-planned Tuesday after separate consent', async () => {
  const { load, log, save, workouts, accept } = await setup()
  await executeFiveDayMarathon(await accept())
  await Promise.all([8, 9, 10, 12, 13].map((d, i) => log(ids.fiveDayMarathon, d, [4, 2, 6, 6, 12][i])))
  const snapshot = async () => (await workouts.get()).docs.map(doc => doc.data())
  const before = await snapshot()
  const { facts } = await load(13)
  expect(facts).toMatchObject({ completed: 5, blocked: null })
  const digest = facts!.digest
  const report = save(13, 1, { kind: 'report', week: 1, feel: 'comfortable', repeatable: true, digest })
  const result = await executeFiveDayMarathon(report)
  expect(await executeFiveDayMarathon(report)).toEqual(result)
  expect(await snapshot()).toEqual(before)
  const choice = save(13, 2, { kind: 'choice', pickups: true, digest })
  const tuesday = workouts.doc(developmentWeekWorkoutId(date(15)))
  await tuesday.update({ status: 'completed' })
  await expect(executeFiveDayMarathon(choice)).rejects.toThrow(/Tuesday/)
  expect((await tuesday.get()).get('status')).toBe('completed')
  await tuesday.update({ status: 'planned' })
  const saved = await executeFiveDayMarathon(choice)
  expect(await executeFiveDayMarathon(choice)).toEqual(saved)
  expect((await tuesday.get()).data()).toMatchObject({ purpose: 'intervals', targetDistanceMeters: milesToMeters(4) })
  expect((await snapshot()).slice(0, 5)).toEqual(before.slice(0, 5))
  expect((await snapshot()).slice(6)).toEqual(before.slice(6))
  expect((await load(20)).facts!.start).toBe(date(14))
})

it('uses the accepted repeat week, even when an earlier base week would qualify', async () => {
  const { owner, call, load, save, log, base, race } = await setup()
  const currentOwner = () => owner.id
  const feedback = createFiveDayWeekEvidenceClient(owner.id, {
    currentOwner, call: request => executeFiveDayWeekEvidence(call(6, request)),
  })
  const next = createFiveDayNextWeekClient(owner.id, {
    currentOwner, call: request => executeFiveDayNextWeek(call(6, request)),
  })
  const evidence = await feedback.load()
  const answers = { ...initialFiveDayNextWeekAnswers, weekFeel: 'comfortable' as const, wouldRepeat: true }
  await next.save(evidence!, answers, 'repeat', randomUUID())
  expect((await next.load())?.week.totalMiles).toBe(30)
  const compare = async () => save(13, 0, { kind: 'accept', comfortable: true, comparison: { ...comparison, raceDate: date(153) },
    digest: (await load(13)).facts!.digest })
  await expect(executeFiveDayMarathon(await compare())).rejects.toThrow(/five prescribed/)
  await Promise.all([8, 9, 10, 12, 13].map((d, i) => log(ids.fiveDay, d, [6, 4, 6, 5, 9][i])))
  await executeFiveDayMarathon(await compare())
  expect((await race.get()).get('startDate')).toBe(date(14))
  expect((await base.collection('workouts').get()).size).toBe(10)
})
