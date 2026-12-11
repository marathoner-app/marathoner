import { randomUUID } from 'node:crypto'
import { initializeApp as initializeAdmin, deleteApp as deleteAdmin } from 'firebase-admin/app'
import { getFirestore, Timestamp } from 'firebase-admin/firestore'
import { initializeApp, deleteApp } from 'firebase/app'
import { connectAuthEmulator, createUserWithEmailAndPassword, getAuth } from 'firebase/auth'
import { connectFunctionsEmulator, getFunctions, httpsCallable } from 'firebase/functions'
import { afterAll, beforeAll, expect, it } from 'vitest'
import { createDateOnly, createIanaTimeZone, dateOnlyInTimeZone } from '../../src/domain/training/dates.js'
import {
  TWO_DAY_FOUNDATION_VERSION, type TwoDayFoundationAction, type SavedTwoDayFoundation,
} from '../../src/domain/training/twoDayFoundation.js'
import { executeTwoDayFoundation } from './twoDayFoundation.js'

const projectId = 'demo-marathoner'
const admin = initializeAdmin({ projectId }, 'two-day-test')
const database = getFirestore(admin)
const zone = createIanaTimeZone('America/Los_Angeles')
const start = {
  kind: 'start',
  outings: [{ day: 'tuesday', minutes: 20 }, { day: 'friday', minutes: 30 }],
  rhythm: { kind: 'intervals', runSeconds: 120, walkSeconds: 60 },
  baseline: 'current', repeatable: true, safety: 'clear',
} as const satisfies TwoDayFoundationAction

function runnerClient(name: string) {
  const app = initializeApp({ apiKey: 'demo-api-key', projectId }, name)
  const auth = getAuth(app)
  connectAuthEmulator(auth, `http://${process.env.FIREBASE_AUTH_EMULATOR_HOST ?? '127.0.0.1:9099'}`, { disableWarnings: true })
  const functions = getFunctions(app, 'us-central1')
  connectFunctionsEmulator(functions, '127.0.0.1', 5001)
  return { app, auth, call: httpsCallable<unknown, { plan: SavedTwoDayFoundation | null }>(functions, 'internalTwoDayFoundation') }
}
const first = runnerClient('two-day-first')
const second = runnerClient('two-day-second')
async function approve(ownerId: string) {
  await database.doc(`betaMemberships/${ownerId}`).set({
    userId: ownerId, status: 'approved', schemaVersion: 1, approvedAt: Timestamp.now(), approvedBy: 'emulator',
  })
}
function save(ownerId: string, expectedRevision: number, action: TwoDayFoundationAction, reviewDate: string) {
  return {
    action: 'save', expectedOwnerId: ownerId, expectedRevision, requestId: randomUUID(),
    mutation: { action, version: TWO_DAY_FOUNDATION_VERSION, reviewDate, deviceTimeZone: zone },
  }
}
const load = (expectedOwnerId: string) => ({ action: 'load', expectedOwnerId })

beforeAll(() => {
  if (!process.env.FIRESTORE_EMULATOR_HOST || !process.env.FIREBASE_AUTH_EMULATOR_HOST) {
    throw new Error('Two-day foundation storage tests require local Firebase emulators.')
  }
})
afterAll(async () => {
  await Promise.all([deleteApp(first.app), deleteApp(second.app)])
  await deleteAdmin(admin)
})

it('saves the accepted two-day week once and restores it only to its approved runner', async () => {
  await expect(first.call(load('runner'))).rejects.toMatchObject({ code: 'functions/unauthenticated' })
  const [runner, other] = await Promise.all([first, second].map(async ({ auth }) =>
    (await createUserWithEmailAndPassword(auth, `two-day-${randomUUID()}@example.test`, 'example-emulator-only')).user.uid,
  ))
  await expect(first.call(load(runner))).rejects.toMatchObject({ code: 'functions/permission-denied' })
  await Promise.all([approve(runner), approve(other)])

  const today = dateOnlyInTimeZone(new Date(), zone)
  const opening = save(runner, 0, start, today)
  for (const mutation of [
    { ...opening.mutation, version: 'other-version' },
    { ...opening.mutation, action: { ...start, safety: 'concern' } },
    { ...opening.mutation, plan: { revision: 1 } },
  ]) {
    await expect(first.call({ ...opening, mutation })).rejects.toMatchObject({ code: 'functions/invalid-argument' })
  }
  expect((await first.call(load(runner))).data.plan).toBeNull()
  const [accepted, retry] = await Promise.all([first.call(opening), first.call(opening)])
  const plan = accepted.data.plan
  expect(plan?.week.workouts).toHaveLength(2)
  expect(plan?.week.workouts).toEqual(expect.arrayContaining(start.outings.map((outing) => expect.objectContaining(outing))))
  expect(plan).toMatchObject({ revision: 1, week: { start: today, rhythm: start.rhythm } })
  expect(retry.data.plan).toEqual(plan)
  expect((await first.call(load(runner))).data.plan).toEqual(plan)
  await expect(first.call({ ...opening, requestId: randomUUID() })).rejects.toMatchObject({ code: 'functions/aborted' })
  await expect(second.call(opening)).rejects.toMatchObject({ code: 'functions/permission-denied' })
  await expect(second.call(load(runner))).rejects.toMatchObject({ code: 'functions/permission-denied' })
  expect((await second.call(load(other))).data.plan).toBeNull()

  await database.doc(`users/${other}/internalRehearsals/twoDayFoundation`).set({ ownerId: other, plan: { revision: 4, version: 'future' } })
  await expect(second.call(save(other, 0, start, today))).rejects.toMatchObject({ code: 'functions/failed-precondition' })
})

it('recomputes a check from the stored dates in the runner’s timezone and keeps the scheduled dose after a missed outing', async () => {
  const ownerId = `two-day-check-${randomUUID()}`
  await approve(ownerId)
  // In Los Angeles this is still Tuesday, December 1.
  let clock = new Date('2026-12-02T01:00:00Z')
  const execute = (data: unknown) => executeTwoDayFoundation({
    database, ownerId, appVerified: true, enabled: true, now: () => clock, data,
  })
  await expect(execute(save(ownerId, 0, start, '2026-12-02'))).rejects.toMatchObject({ code: 'invalid-argument' })
  const opening = await execute(save(ownerId, 0, start, '2026-12-01'))
  expect(opening.plan?.week.workouts.map(({ date }) => date)).toEqual(['2026-12-01', '2026-12-04'])
  const check: TwoDayFoundationAction = {
    kind: 'check', safety: 'clear', repeatable: true,
    results: [
      { date: createDateOnly('2026-12-01'), status: 'completed' },
      { date: createDateOnly('2026-12-04'), status: 'skipped' },
    ],
  }
  await expect(execute(save(ownerId, 1, check, '2026-12-01'))).rejects.toMatchObject({ code: 'invalid-argument' })
  clock = new Date('2026-12-06T01:00:00Z')
  await database.doc(`users/${ownerId}`).set({ timeZone: 'UTC' })
  await expect(execute(save(ownerId, 1, check, '2026-12-05'))).rejects.toMatchObject({ code: 'invalid-argument' })
  const repeat = save(ownerId, 1, check, '2026-12-06')
  const next = await execute(repeat)
  expect(next.plan).toMatchObject({
    revision: 2, lastCompletedCount: 1, week: { rhythm: start.rhythm, workouts: [
      { day: 'tuesday', date: '2026-12-08', minutes: 20 },
      { day: 'friday', date: '2026-12-11', minutes: 30 },
    ] },
  })
  expect((await execute(repeat)).plan).toEqual(next.plan)
  await expect(execute({
    ...repeat, mutation: { ...repeat.mutation, action: { ...check, repeatable: false } },
  })).rejects.toMatchObject({ code: 'already-exists' })
})

it.each(['continuous', 'walk_as_needed'] as const)('publishes the %s routine once and keeps practice separate', async kind => {
  const ownerId = 'two-day-calendar-' + randomUUID()
  await approve(ownerId)
  const owner = database.doc('users/' + ownerId)
  const execute = (data: unknown) => executeTwoDayFoundation({
    database, ownerId, appVerified: true, enabled: true, data, now: () => new Date('2026-12-01T18:00:00Z'),
  })
  const opening = save(ownerId, 0, { ...start, rhythm: { kind } }, '2026-12-01')
  await execute(opening)
  expect((await owner.collection('plans').get()).empty).toBe(true)
  expect((await execute({ ...load(ownerId), trainingWeek: true })).plan).toBeNull()

  const real = { ...opening, trainingWeek: true }
  const [accepted, retry] = await Promise.all([execute(real), execute(real)])
  expect(retry.plan).toEqual(accepted.plan)
  const state = owner.collection('planState').doc('active')
  expect((await state.get()).data()).toMatchObject({ activePlanId: 'development-two-day', activePlanRevision: 1 })
  const workouts = await owner.collection('plans/development-two-day/workouts').get()
  expect(workouts.docs.map(doc => doc.get('targetDurationSeconds'))).toEqual([1200, 1800])
  expect(workouts.docs.map(doc => doc.get('kind'))).toEqual(Array(2).fill(kind === 'continuous' ? 'run' : 'walk_run'))
})
