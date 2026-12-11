import { randomUUID } from 'node:crypto'
import { initializeApp as adminApp, deleteApp as deleteAdminApp } from 'firebase-admin/app'
import { getFirestore, Timestamp } from 'firebase-admin/firestore'
import { initializeApp, deleteApp } from 'firebase/app'
import { connectAuthEmulator, createUserWithEmailAndPassword, getAuth } from 'firebase/auth'
import { connectFunctionsEmulator, getFunctions, httpsCallable } from 'firebase/functions'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createDateOnly, createIanaTimeZone, dateOnlyInTimeZone } from '../../src/domain/training/dates.js'
import { evaluateLearnToRun, LEARN_TO_RUN_VERSION, type LearnToRunAction, type SavedLearnToRun } from '../../src/domain/training/learnToRun.js'
import { developmentWeekPlanIds, developmentWeekWorkoutId } from '../../src/domain/training/developmentWeekIds.js'
import { executeLearnToRun } from './learnToRun.js'

const projectId = 'demo-marathoner'
const admin = adminApp({ projectId }, 'learn-to-run-test')
const database = getFirestore(admin)
const zone = createIanaTimeZone('America/Los_Angeles')
const start: LearnToRunAction = {
  kind: 'start', input: {
    days: ['monday', 'wednesday', 'saturday'], safety: 'clear',
    comfortableWalking: true, startingPoint: 'no_recent_runs', rhythm: null,
  },
}
const difficult: LearnToRunAction = {
  kind: 'check', choice: 'easier',
  feedback: { completion: 'all', feeling: 'difficult', repeatable: false, safety: 'clear' },
}

function client(name: string) {
  const app = initializeApp({ apiKey: 'demo-api-key', projectId }, name)
  const auth = getAuth(app)
  connectAuthEmulator(auth, `http://${process.env.FIREBASE_AUTH_EMULATOR_HOST ?? '127.0.0.1:9099'}`, { disableWarnings: true })
  const functions = getFunctions(app, 'us-central1')
  connectFunctionsEmulator(functions, '127.0.0.1', 5001)
  return { app, auth, call: httpsCallable<unknown, { plan: SavedLearnToRun | null }>(functions, 'internalLearnToRun') }
}

const first = client('learn-to-run-first')
const second = client('learn-to-run-second')
async function approve(ownerId: string) {
  await database.doc(`betaMemberships/${ownerId}`).set({
    userId: ownerId, schemaVersion: 1, status: 'approved', approvedAt: Timestamp.now(), approvedBy: 'emulator',
  })
}
function save(ownerId: string, expectedRevision: number, action: LearnToRunAction, reviewDate: string) {
  return {
    action: 'save', expectedOwnerId: ownerId, expectedRevision, requestId: randomUUID(),
    mutation: { action, version: LEARN_TO_RUN_VERSION, reviewDate, deviceTimeZone: zone },
  }
}

beforeAll(() => {
  if (!process.env.FIRESTORE_EMULATOR_HOST || !process.env.FIREBASE_AUTH_EMULATOR_HOST) {
    throw new Error('Learn-to-run integration tests require local Firebase emulators.')
  }
})
afterAll(async () => {
  await Promise.all([deleteApp(first.app), deleteApp(second.app)])
  await deleteAdminApp(admin)
})

describe('learn-to-run rehearsal account storage', () => {
  it('stores only approved previews, isolates runners and refuses to overwrite an unknown record', async () => {
    const load = (expectedOwnerId: string) => ({ action: 'load', expectedOwnerId })
    await expect(first.call(load('runner'))).rejects.toMatchObject({ code: 'functions/unauthenticated' })
    const [runner, other] = await Promise.all([first, second].map(async ({ auth }) =>
      (await createUserWithEmailAndPassword(auth, `starter-${randomUUID()}@example.test`, 'example-emulator-only')).user.uid,
    ))
    await expect(first.call(load(runner))).rejects.toMatchObject({ code: 'functions/permission-denied' })
    await Promise.all([approve(runner), approve(other)])
    expect((await first.call(load(runner))).data.plan).toBeNull()

    const today = dateOnlyInTimeZone(new Date(), zone)
    const request = save(runner, 0, start, today)
    for (const mutation of [
      { ...request.mutation, version: 'unsupported' },
      { ...request.mutation, reviewDate: '2020-01-01' },
      { ...request.mutation, plan: { revision: 1 } },
      { ...request.mutation, action: { ...start, input: { ...start.input, safety: 'concern' } } },
    ]) {
      await expect(first.call({ ...request, mutation })).rejects.toMatchObject({ code: 'functions/invalid-argument' })
    }
    expect((await first.call(load(runner))).data.plan).toBeNull()
    const [saved, retry] = await Promise.all([first.call(request), first.call(request)])
    expect(saved.data.plan).toMatchObject({ revision: 1, week: { repetitions: 4, totalSeconds: 22 * 60 } })
    expect(retry.data.plan).toEqual(saved.data.plan)
    expect((await first.call(load(runner))).data.plan).toEqual(saved.data.plan)
    await expect(second.call(request)).rejects.toMatchObject({ code: 'functions/permission-denied' })
    await expect(second.call(load(runner))).rejects.toMatchObject({ code: 'functions/permission-denied' })
    expect((await second.call(load(other))).data.plan).toBeNull()
    await expect(first.call({ ...request, requestId: randomUUID() })).rejects.toMatchObject({ code: 'functions/aborted' })

    const unknown = database.doc(`users/${other}/internalRehearsals/learnToRun`)
    await unknown.set({ ownerId: other, plan: { version: 'future', revision: 4 } })
    await expect(second.call(load(other))).rejects.toMatchObject({ code: 'functions/failed-precondition' })
    await expect(second.call(save(other, 0, start, today))).rejects.toMatchObject({ code: 'functions/failed-precondition' })
    expect((await first.call(load(runner))).data.plan).toEqual(saved.data.plan)
  })

  it('requires an explicit choice to put a previously saved rehearsal on the training calendar', async () => {
    const ownerId = `legacy-starter-${randomUUID()}`
    await approve(ownerId)
    let clock = new Date('2026-12-02T12:00:00Z')
    const run = (data: unknown) => executeLearnToRun({ database, ownerId, appVerified: true, enabled: true, now: () => clock, data })
    const seed = evaluateLearnToRun(null, start, createDateOnly('2026-12-02'))
    if (seed.kind !== 'preview') throw new Error('Expected an approved legacy fixture')
    const owner = database.collection('users').doc(ownerId)
    await owner.collection('internalRehearsals').doc('learnToRun').set({ ownerId, plan: seed.plan,
      lastReceipt: { digest: 'a'.repeat(64), revision: 1, requestId: randomUUID() } })
    const load = { action: 'load', expectedOwnerId: ownerId }
    expect((await run(load)).plan).toEqual(seed.plan)
    expect((await owner.collection('plans').get()).empty).toBe(true)
    clock = new Date('2026-12-08T12:00:00Z')
    const activate: LearnToRunAction = { kind: 'activate' }
    await expect(run(save(ownerId, 1, activate, '2026-12-08'))).rejects.toMatchObject({ code: 'invalid-argument' })
    expect((await owner.collection('plans').get()).empty).toBe(true)
    clock = new Date('2026-12-07T12:00:00Z')
    const request = save(ownerId, 1, activate, '2026-12-07')
    const applied = await run(request)
    expect((await run(request)).plan).toEqual(applied.plan)
    expect(applied.plan).toEqual({ ...seed.plan, revision: 2 })
    const active = await owner.collection('planState').doc('active').get()
    expect(active.get('activePlanRevision')).toBe(1)
    expect(active.get('activePlanId')).toBe(developmentWeekPlanIds.learnToRun)
  })

  it('keeps an existing active plan even when the older account has no active-plan pointer', async () => {
    const ownerId = `existing-plan-${randomUUID()}`
    await approve(ownerId)
    const realPlan = database.doc(`users/${ownerId}/plans/my-marathon`)
    await realPlan.set({ status: 'active', userId: ownerId })
    const before = await realPlan.get()
    const today = dateOnlyInTimeZone(new Date(), zone)
    await expect(executeLearnToRun({ database, ownerId, appVerified: true, enabled: true,
      data: save(ownerId, 0, start, today) })).rejects.toMatchObject({ code: 'failed-precondition' })
    expect((await realPlan.get()).updateTime).toEqual(before.updateTime)
    expect((await database.doc(`users/${ownerId}/internalRehearsals/learnToRun`).get()).exists).toBe(false)
  })

  it('re-evaluates checked-in weeks against the stored prescription and runner-local date', async () => {
    const ownerId = `starter-weeks-${randomUUID()}`
    await approve(ownerId)
    // Wednesday on the device, already Thursday in UTC. No profile exists at signup.
    let clock = new Date('2026-12-03T01:30:00.000Z')
    const run = (data: unknown) => executeLearnToRun({
      database, ownerId, appVerified: true, enabled: true, now: () => clock, data,
    })
    await expect(run(save(ownerId, 0, start, '2026-12-03'))).rejects.toMatchObject({ code: 'invalid-argument' })
    const opening = await run(save(ownerId, 0, start, '2026-12-02'))
    expect(opening.plan?.week.workouts.map(({ date }) => date)).toEqual(['2026-12-02', '2026-12-05', '2026-12-07'])
    await expect(run(save(ownerId, 1, difficult, '2026-12-02'))).rejects.toMatchObject({ code: 'invalid-argument' })
    clock = new Date('2026-12-08T01:30:00.000Z')
    await database.doc(`users/${ownerId}`).set({ timeZone: 'UTC' })
    await expect(run(save(ownerId, 1, difficult, '2026-12-07'))).rejects.toMatchObject({ code: 'invalid-argument' })
    const active = database.doc(`users/${ownerId}/planState/active`)
    const calendar = database.doc(`users/${ownerId}/plans/${developmentWeekPlanIds.learnToRun}`)
    expect((await active.get()).data()).toMatchObject({ userId: ownerId, activePlanId: calendar.id, activePlanRevision: 1 })
    expect((await calendar.get()).data()).not.toHaveProperty('targetRaceDate')
    const firstDate = opening.plan!.week.workouts[0].date
    const workout = calendar.collection('workouts').doc(developmentWeekWorkoutId(firstDate))
    expect((await workout.get()).data()).toMatchObject({ scheduledDate: firstDate, kind: 'walk_run',
      targetDurationSeconds: 22 * 60, notes: expect.stringContaining('60 seconds, then walk 120 seconds') })
    await workout.update({ status: 'completed' })
    const completedWorkout = await workout.get()
    const review = save(ownerId, 1, difficult, '2026-12-08')
    const concern = { ...difficult, feedback: { ...difficult.feedback, safety: 'concern' } }
    await expect(run({ ...review, mutation: { ...review.mutation, action: concern } })).rejects.toMatchObject({ code: 'invalid-argument' })
    const repeat = { ...difficult, choice: 'repeat' }
    const eased = await run(review)
    expect(eased.plan).toMatchObject({ revision: 2, week: { repetitions: 3, totalSeconds: 19 * 60 } })
    expect(eased.plan?.week.workouts.map(({ date }) => date)).toEqual(['2026-12-09', '2026-12-12', '2026-12-14'])
    expect((await run(review)).plan).toEqual(eased.plan)
    expect((await active.get()).get('activePlanRevision')).toBe(2)
    expect((await workout.get()).updateTime).toEqual(completedWorkout.updateTime)
    expect((await calendar.collection('workouts').get()).size).toBe(6)
    await expect(run({ ...review, mutation: { ...review.mutation, action: repeat } })).rejects.toMatchObject({ code: 'already-exists' })
    const stale = { ...review, requestId: randomUUID(), mutation: { ...review.mutation, action: repeat } }
    await expect(run(stale)).rejects.toMatchObject({ code: 'aborted' })
    expect((await run({ action: 'load', expectedOwnerId: ownerId })).plan).toEqual(eased.plan)

    const restart: LearnToRunAction = { kind: 'restart', completion: 'none', comfortableWalking: true, safety: 'clear' }
    await expect(run(save(ownerId, 2, restart, '2026-12-08'))).rejects.toMatchObject({ code: 'invalid-argument' })
    clock = new Date('2026-12-15T12:00:00.000Z')
    await expect(run(save(ownerId, 2, { ...restart, comfortableWalking: null }, '2026-12-15')))
      .rejects.toMatchObject({ code: 'invalid-argument' })
    expect((await run({ action: 'load', expectedOwnerId: ownerId })).plan).toEqual(eased.plan)
    const approvedRestart = save(ownerId, 2, restart, '2026-12-15')
    const restarted = await run(approvedRestart)
    expect(restarted.plan).toMatchObject({
      revision: 3, history: [], baseCheckAvailable: false,
      week: { repetitions: 3, runSeconds: 60, walkSeconds: 120, totalSeconds: 19 * 60 },
    })
    expect(restarted.plan?.week.workouts.map(({ date }) => date)).toEqual(['2026-12-16', '2026-12-19', '2026-12-21'])
    expect((await run(approvedRestart)).plan).toEqual(restarted.plan)
    expect((await run({ action: 'load', expectedOwnerId: ownerId })).plan).toEqual(restarted.plan)
  })
})
