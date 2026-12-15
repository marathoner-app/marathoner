import { randomUUID } from 'node:crypto'
import { initializeApp as initializeAdmin, deleteApp as deleteAdmin } from 'firebase-admin/app'
import { getFirestore, Timestamp } from 'firebase-admin/firestore'
import { initializeApp, deleteApp } from 'firebase/app'
import { connectAuthEmulator, createUserWithEmailAndPassword, getAuth } from 'firebase/auth'
import { connectFunctionsEmulator, getFunctions, httpsCallable } from 'firebase/functions'
import { afterAll, beforeAll, expect, it } from 'vitest'
import { createCompletedRunId } from '../../src/domain/training/identifiers.js'
import { developmentWeekPlanIds, developmentWeekWorkoutId } from '../../src/domain/training/developmentWeekIds.js'
import { returnBaseOpening } from '../../src/domain/training/baseWeekCheck.js'
import { savedBaseBlock } from '../../src/domain/training/baseWeekProgress.js'
import { createDateOnly, createIanaTimeZone, createUtcDateTime, dateOnlyInTimeZone, type DateOnly } from '../../src/domain/training/dates.js'
import { weekdays } from '../../src/domain/training/rehearsalWeekCalendar.js'
import {
  RETURN_WEEK_VERSION, type ReturnWeekAction, type SavedReturnWeek,
} from '../../src/domain/training/returnWeek.js'
import { executeReturnWeek } from './returnWeek.js'

const projectId = 'demo-marathoner'
const admin = initializeAdmin({ projectId }, 'return-week-tests')
const db = getFirestore(admin)
const zone = createIanaTimeZone('America/Los_Angeles')

function startOn(firstRunDate: DateOnly): Extract<ReturnWeekAction, { kind: 'start' }> {
  const firstWeekday = new Date(firstRunDate + 'T00:00:00Z').getUTCDay()
  return {
    kind: 'start', confirmedScenario: true, firstRunDate,
    days: [0, 2, 4].map(offset => weekdays[(firstWeekday + offset) % 7]),
    shorterMinutes: 16, mode: { kind: 'run_walk', runSeconds: 180, walkSeconds: 60 },
    repeatable: true, safety: 'clear',
  }
}

function runnerClient(name: string) {
  const app = initializeApp({ apiKey: 'demo-api-key', projectId }, name)
  const auth = getAuth(app)
  connectAuthEmulator(auth, `http://${process.env.FIREBASE_AUTH_EMULATOR_HOST ?? '127.0.0.1:9099'}`, { disableWarnings: true })
  const functions = getFunctions(app, 'us-central1')
  connectFunctionsEmulator(functions, '127.0.0.1', 5001)
  return { app, auth, call: httpsCallable<unknown, { plan: SavedReturnWeek | null }>(functions, 'internalReturnWeek') }
}

const first = runnerClient('return-week-first')
const second = runnerClient('return-week-second')
async function approve(userId: string) {
  await db.doc(`betaMemberships/${userId}`).set({
    userId, status: 'approved', schemaVersion: 1, approvedAt: Timestamp.now(), approvedBy: 'emulator',
  })
}

function save(expectedOwnerId: string, expectedRevision: number, action: ReturnWeekAction, reviewDate: DateOnly) {
  return {
    action: 'save', expectedOwnerId, expectedRevision, requestId: randomUUID(),
    mutation: { action, version: RETURN_WEEK_VERSION, reviewDate, deviceTimeZone: zone },
  }
}
function load(expectedOwnerId: string) { return { action: 'load', expectedOwnerId } }

beforeAll(() => {
  if (!process.env.FIRESTORE_EMULATOR_HOST || !process.env.FIREBASE_AUTH_EMULATOR_HOST) {
    throw new Error('Return week integration tests require local Firebase emulators.')
  }
})
afterAll(async () => {
  await Promise.all([deleteApp(first.app), deleteApp(second.app)])
  await deleteAdmin(admin)
})

it('credits the reported run only once across retries and restores the week for its approved runner', async () => {
  await expect(first.call(load('unsigned'))).rejects.toMatchObject({ code: 'functions/unauthenticated' })
  const [runner, other] = await Promise.all([first, second].map(async ({ auth }) =>
    (await createUserWithEmailAndPassword(auth, `return-week-${randomUUID()}@example.test`, 'example-emulator-only')).user.uid,
  ))
  await expect(first.call(load(runner))).rejects.toMatchObject({ code: 'functions/permission-denied' })
  await Promise.all([approve(runner), approve(other)])
  const today = dateOnlyInTimeZone(new Date(), zone)
  const start = startOn(today)
  const opening = save(runner, 0, start, today)
  await expect(first.call({ ...opening, mutation: { ...opening.mutation, action: { ...start, safety: 'concern' } } }))
    .rejects.toMatchObject({ code: 'functions/invalid-argument' })
  expect((await first.call(load(runner))).data.plan).toBeNull()

  const [accepted, retry] = await Promise.all([first.call(opening), first.call(opening)])
  const plan = accepted.data.plan
  expect(plan).toMatchObject({
    revision: 1, mode: start.mode, week: { kind: 'return', workouts: [
      { date: today, minutes: 20, credited: true }, { minutes: 16, credited: false }, { minutes: 16, credited: false },
    ] },
  })
  expect(retry.data.plan).toEqual(plan)
  await expect(first.call({ ...opening, mutation: { ...opening.mutation, action: { ...start, shorterMinutes: 15 } } }))
    .rejects.toMatchObject({ code: 'functions/already-exists' })
  await expect(first.call({ ...opening, requestId: randomUUID() })).rejects.toMatchObject({ code: 'functions/aborted' })
  await expect(second.call(load(runner))).rejects.toMatchObject({ code: 'functions/permission-denied' })
  await expect(second.call(opening)).rejects.toMatchObject({ code: 'functions/permission-denied' })
  expect((await first.call(load(runner))).data.plan).toEqual(plan)
  expect((await second.call(load(other))).data.plan).toBeNull()
})

it('rechecks the local date, persists the two post-return weeks and reopens the approved base schedule', async () => {
  const ownerId = 'return-week-check-' + randomUUID()
  await approve(ownerId)
  await db.doc(`users/${ownerId}`).set({ timeZone: zone })
  let clock = new Date('2026-12-08T01:00:00Z')
  const execute = (data: unknown) => executeReturnWeek({
    database: db, ownerId, appVerified: true, enabled: true, now: () => clock, data,
  })
  const date = createDateOnly('2026-12-07')
  const start = startOn(date)
  const opening = save(ownerId, 0, start, date)
  await expect(execute({ ...opening, mutation: { ...opening.mutation, version: 'other-version' } }))
    .rejects.toMatchObject({ code: 'invalid-argument' })
  await expect(execute({ ...opening, mutation: { ...opening.mutation, reviewDate: '2026-12-08', deviceTimeZone: 'UTC' } }))
    .rejects.toMatchObject({ code: 'invalid-argument' })
  const accepted = await execute(opening)
  if (!accepted.plan) throw new Error('Missing opening return week')
  let plan = accepted.plan
  const choices = [
    { kind: 'build' }, { kind: 'build' }, { kind: 'repeat' },
    { kind: 'base', ready: true, longerDay: 'friday' },
  ] as const
  for (const choice of choices) {
    const workouts = plan.week.workouts
    const finalDate = workouts[workouts.length - 1].date
    const action: ReturnWeekAction = {
      kind: 'check', choice, safety: 'clear', repeatable: true, feeling: 'comfortable',
      results: workouts.filter(workout => !workout.credited).map(({ date }) => ({ date, status: 'completed' })),
    }
    const decision = save(ownerId, plan.revision, action, finalDate)
    await expect(execute(decision)).rejects.toMatchObject({ code: 'invalid-argument' })
    clock = new Date(finalDate + 'T20:00:00Z')
    const next = await execute(decision)
    if (!next.plan) throw new Error('Missing approved return week')
    expect((await execute(decision)).plan).toEqual(next.plan)
    plan = next.plan
  }
  expect(plan).toMatchObject({
    revision: 5, mode: start.mode,
    week: { kind: 'base', workouts: [
      { day: 'monday', minutes: 20 }, { day: 'wednesday', minutes: 20 }, { day: 'friday', minutes: 22 },
    ] },
  })
  expect((await execute(load(ownerId))).plan).toEqual(plan)
  const lastDate = plan.week.workouts[2].date
  const check: Extract<ReturnWeekAction, { kind: 'base_check' }> = {
    kind: 'base_check', check: {
      results: plan.week.workouts.map(({ date, minutes }) => ({ date, outcome: minutes === 22 ? 'travel_miss' : 'comfortable' })),
      safety: 'clear', repeatable: true, choice: 'ease',
    },
  }
  const followUp = save(ownerId, plan.revision, check, lastDate)
  await expect(execute(followUp)).rejects.toMatchObject({ code: 'invalid-argument' })
  clock = new Date(lastDate + 'T20:00:00Z')
  const [checked, retried] = await Promise.all([execute(followUp), execute(followUp)])
  expect(checked.plan).toMatchObject({
    ...plan, revision: plan.revision + 1,
    followUp: { action: check.check, reviewDate: lastDate, week: {
      mode: start.mode, totalMinutes: 60,
      workouts: [{ day: 'monday', minutes: 20 }, { day: 'wednesday', minutes: 20 }, { day: 'friday', minutes: 20 }],
    } },
  })
  expect(retried.plan).toEqual(checked.plan)
  await expect(execute({ ...followUp, requestId: randomUUID() })).rejects.toMatchObject({ code: 'aborted' })
  await expect(execute({ ...followUp, requestId: randomUUID(), expectedRevision: plan.revision + 1 }))
    .rejects.toMatchObject({ code: 'invalid-argument' })
  expect((await execute(load(ownerId))).plan).toEqual(checked.plan)
  if (!checked.plan?.followUp) throw new Error('Missing approved base follow-up')
  let current = checked.plan
  for (const expectedRevision of [7, 8]) {
    const state = savedBaseBlock(returnBaseOpening(current), current)!
    const date = state.week.workouts[2].date
    const action: ReturnWeekAction = { kind: 'base_check', check: {
      results: state.week.workouts.map(({ date }) => ({ date, outcome: 'comfortable' })),
      safety: 'clear', repeatable: true, choice: 'repeat',
    } }
    const next = save(ownerId, current.revision, action, date)
    clock = new Date(date + 'T20:00:00Z')
    const [acceptedAgain, retry] = await Promise.all([execute(next), execute(next)])
    const reopened = (await execute(load(ownerId))).plan
    expect(retry.plan).toEqual(acceptedAgain.plan)
    expect(reopened).toEqual(acceptedAgain.plan)
    if (!reopened?.baseReviews) throw new Error('Missing reviewed base block after return')
    expect(reopened.revision).toBe(expectedRevision)
    expect(reopened.followUp).toEqual(checked.plan.followUp)
    expect(reopened.baseReviews).toHaveLength(expectedRevision - checked.plan.revision)
    const approved = savedBaseBlock(returnBaseOpening(reopened), reopened)!
    expect(approved.week.mode).toEqual(start.mode)
    expect(approved.week.workouts.map(run => run.minutes)).toEqual([20, 20, 20])
    current = reopened
  }
  await db.doc(`users/${ownerId}/internalRehearsals/returnWeek`).update({
    'plan.baseReviews': [current.baseReviews![1]],
  })
  await expect(execute(load(ownerId))).rejects.toMatchObject({ code: 'failed-precondition' })
  expect((await db.doc(`users/${ownerId}/internalRehearsals/firstBaseWeek`).get()).exists).toBe(false)
})

it('links the reviewed Track record and publishes exactly once, independently of practice', async () => {
  const ownerId = 'return-calendar-' + randomUUID()
  await approve(ownerId)
  const owner = db.collection('users').doc(ownerId)
  const date = createDateOnly('2026-12-14')
  const start = startOn(date)
  const updatedAt = createUtcDateTime('2026-12-14T18:00:00.000Z')
  const id = createCompletedRunId('first-run')
  const recordedRun = { id, updatedAt }
  const scheduled = owner.collection('plans').doc(developmentWeekPlanIds.returning)
  const state = owner.collection('planState').doc('active')
  const firstWorkout = scheduled.collection('workouts').doc(developmentWeekWorkoutId(date))
  const run = owner.collection('runs').doc(id)
  const execute = (data: unknown) => executeReturnWeek({
    database: db, ownerId, appVerified: true, enabled: true, data, now: () => new Date('2026-12-14T20:00:00Z'),
  })
  const practice = save(ownerId, 0, start, date)
  await execute(practice)
  const personal = { ...save(ownerId, 0, { ...start, recordedRun }, date), trainingWeek: true }
  const read = { ...load(ownerId), trainingWeek: true }
  expect((await execute(read)).plan).toBeNull()
  await expect(execute({ ...practice, trainingWeek: true })).rejects.toMatchObject({ code: 'failed-precondition' })
  await expect(execute(personal)).rejects.toMatchObject({ code: 'failed-precondition' })
  expect((await owner.collection('runs').get()).empty).toBe(true)
  const timestamp = Timestamp.fromDate(new Date(updatedAt))
  const document = {
    userId: ownerId, schemaVersion: 1, startedAt: timestamp, timeZone: zone, durationSeconds: 1200,
    distanceMeters: 3200, createdAt: timestamp, updatedAt: timestamp, notes: 'Original notes', shoeId: 'pair',
  }
  for (const change of [
    { userId: 'other' }, { unusualPain: true }, { updatedAt: Timestamp.fromMillis(timestamp.toMillis() + 1) },
    { durationSeconds: 900 }, { plannedWorkoutId: 'linked', plannedWorkoutPlanId: 'existing' },
    { startedAt: Timestamp.fromDate(new Date('2026-12-14T01:00:00Z')) },
  ]) {
    await run.set({ ...document, ...change })
    await expect(execute(personal)).rejects.toMatchObject({ code: 'failed-precondition' })
  }
  await run.set(document)
  const existing = owner.collection('plans').doc('other')
  await existing.set({ status: 'active' })
  await expect(execute(personal)).rejects.toMatchObject({ code: 'failed-precondition' })
  expect((await existing.get()).get('status')).toBe('active')
  await existing.delete()
  await expect(execute({ ...save(ownerId, 0, { ...start, recordedRun, safety: 'concern' }, date), trainingWeek: true }))
    .rejects.toMatchObject({ code: 'invalid-argument' })
  expect((await state.get()).exists).toBe(false)
  expect((await scheduled.get()).exists).toBe(false)
  expect((await firstWorkout.get()).exists).toBe(false)
  expect((await run.get()).data()).toEqual(document)
  expect((await execute(read)).plan).toBeNull()

  const [accepted, retried] = await Promise.all([execute(personal), execute(personal)])
  expect(retried).toEqual(accepted)
  expect(await execute(read)).toEqual(accepted)
  expect((await state.get()).get('activePlanRevision')).toBe(1)
  expect((await scheduled.collection('workouts').get()).size).toBe(3)
  expect((await firstWorkout.get()).data()).toMatchObject({ status: 'completed', targetDurationSeconds: 1200 })
  expect((await firstWorkout.collection('completionState').doc('current').get()).get('completedRunId')).toBe(id)
  expect((await run.get()).data()).toMatchObject({ plannedWorkoutPlanId: scheduled.id, plannedWorkoutId: firstWorkout.id,
    notes: 'Original notes', shoeId: 'pair' })
  expect((await owner.collection('runs').get()).size).toBe(1)
  await expect(execute({ ...personal, requestId: randomUUID() })).rejects.toMatchObject({ code: 'aborted' })
})

it('rechecks Track at base approval and retries without duplicating the follow-up', async () => {
  const ownerId = 'return-base-' + randomUUID()
  await approve(ownerId)
  const owner = db.collection('users').doc(ownerId)
  const workouts = owner.collection('plans').doc(developmentWeekPlanIds.returning).collection('workouts')
  const submit = (data: ReturnType<typeof save>) => executeReturnWeek({
    database: db, ownerId, appVerified: true, enabled: true, data: { ...data, trainingWeek: true },
    now: () => new Date(data.mutation.reviewDate + 'T20:00:00Z'),
  })
  const start = createDateOnly('2026-11-09')
  const updatedAt = createUtcDateTime(start + 'T18:00:00.000Z')
  const timestamp = Timestamp.fromDate(new Date(updatedAt))
  const id = createCompletedRunId('return')
  const document = {
    userId: ownerId, schemaVersion: 1, startedAt: timestamp, timeZone: zone, durationSeconds: 1200,
    distanceMeters: 3200, createdAt: timestamp, updatedAt: timestamp,
  }
  await owner.collection('runs').doc(id).set(document)
  let plan = (await submit(save(ownerId, 0, {
    ...startOn(start), shorterMinutes: 18, recordedRun: { id, updatedAt },
  }, start))).plan!
  for (const choice of [{ kind: 'build' }, { kind: 'repeat' }, { kind: 'base', ready: true, longerDay: 'wednesday' }] as const) {
    const results = plan.week.workouts.filter(w => !w.credited).map(({ date }) => ({ date, status: 'completed' as const }))
    plan = (await submit(save(ownerId, plan.revision, {
      kind: 'check', results, choice, safety: 'clear', repeatable: true, feeling: 'comfortable',
    }, plan.week.workouts[2].date))).plan!
  }

  // Model a linked run on Monday and a travel miss on the longer Wednesday.
  const [monday, wednesday, friday] = plan.week.workouts
  const workout = workouts.doc(developmentWeekWorkoutId(monday.date))
  const runId = createCompletedRunId('base')
  const run = owner.collection('runs').doc(runId)
  const logged = createUtcDateTime(monday.date + 'T18:00:00.000Z')
  const time = Timestamp.fromDate(new Date(logged))
  const first = workouts.doc(developmentWeekWorkoutId(start))
  const guard = (await first.collection('completionState').doc('current').get()).data()
  await workout.collection('completionState').doc('current').set({ ...guard, plannedWorkoutId: workout.id, completedRunId: runId })
  await workout.update({ status: 'completed' })
  await run.set({ ...document, startedAt: time, createdAt: time, updatedAt: time,
    plannedWorkoutPlanId: developmentWeekPlanIds.returning, plannedWorkoutId: workout.id })
  const check = {
    results: plan.week.workouts.map(({ date }) => ({ date, outcome: date === wednesday.date ? 'travel_miss' as const : 'comfortable' as const })),
    safety: 'clear', repeatable: true, choice: 'ease',
  } as const
  const approveBase = (version: typeof logged) => save(ownerId, plan.revision, {
    kind: 'base_check', check, recordedRuns: { [monday.date]: { id: runId, updatedAt: version } },
  }, friday.date)
  const missed = workouts.doc(developmentWeekWorkoutId(wednesday.date))
  await expect(submit(approveBase(updatedAt))).rejects.toMatchObject({ code: 'failed-precondition' })
  await expect(submit(save(ownerId, plan.revision, { kind: 'base_check', check }, friday.date)))
    .rejects.toMatchObject({ code: 'failed-precondition' })
  await run.update({ unusualPain: true })
  await expect(submit(approveBase(logged))).rejects.toMatchObject({ code: 'failed-precondition' })
  expect((await missed.get()).get('status')).toBe('planned')
  expect((await workouts.get()).size).toBe(12)

  await run.update({ unusualPain: false })
  const request = approveBase(logged)
  const approved = await submit(request)
  expect(await submit(request)).toEqual(approved)
  expect((await missed.get()).get('status')).toBe('skipped')
  expect((await workout.get()).get('status')).toBe('completed')
  expect((await workouts.get()).size).toBe(15)
})
