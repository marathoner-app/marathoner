import { randomUUID } from 'node:crypto'
import { initializeApp as adminApp, deleteApp as deleteAdminApp } from 'firebase-admin/app'
import { getFirestore as adminFirestore, Timestamp } from 'firebase-admin/firestore'
import { initializeApp, deleteApp } from 'firebase/app'
import { connectAuthEmulator, createUserWithEmailAndPassword, getAuth, signInWithEmailAndPassword } from 'firebase/auth'
import { connectFunctionsEmulator, getFunctions, httpsCallable } from 'firebase/functions'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createDateOnly, createIanaTimeZone, dateOnlyInTimeZone } from '../../src/domain/training/dates.js'
import { BASE_WEEK_CHECK_VERSION, type BaseWeekCheckAction } from '../../src/domain/training/baseWeekCheck.js'
import { savedBaseBlock } from '../../src/domain/training/baseWeekProgress.js'
import { FIRST_BASE_WEEK_VERSION, firstBaseWeekStart, type FirstBaseWeekInput } from '../../src/domain/training/firstBaseWeek.js'
import { evaluateLearnToRun, LEARN_TO_RUN_VERSION, learnToRunBaseHandoff, type LearnToRunAction } from '../../src/domain/training/learnToRun.js'
import { executeFirstBaseWeek } from './firstBaseWeek.js'
import { executeLearnToRun } from './learnToRun.js'
import type { SavedFirstBaseWeek } from '../../src/domain/training/firstBaseWeekAccount.js'

const projectId = 'demo-marathoner'
const admin = adminApp({ projectId }, 'first-base-week')
const database = adminFirestore(admin)
const password = 'example-emulator-only'
const email = `first-base-week-${randomUUID()}@example.test`
const zone = createIanaTimeZone('Pacific/Kiritimati')
const history: FirstBaseWeekInput = {
  outings: [
    { day: 'monday', minutes: 20 },
    { day: 'wednesday', minutes: 20 },
    { day: 'saturday', minutes: 20 },
  ],
  weeks: ['comfortable_full', 'travel_miss', 'comfortable_full'],
  safety: 'clear', repeatable: true, ready: true, longerDay: 'wednesday',
  mode: { kind: 'run_walk', runSeconds: 120, walkSeconds: 45 },
}

function makeClient(name: string) {
  const app = initializeApp({ apiKey: 'demo-api-key', projectId }, name)
  const auth = getAuth(app)
  connectAuthEmulator(auth, `http://${process.env.FIREBASE_AUTH_EMULATOR_HOST ?? '127.0.0.1:9099'}`, { disableWarnings: true })
  const functions = getFunctions(app, 'us-central1')
  connectFunctionsEmulator(functions, '127.0.0.1', 5001)
  return { app, auth, call: httpsCallable<unknown, { plan: SavedFirstBaseWeek | null }>(functions, 'internalFirstBaseWeek') }
}
const phone = makeClient('first-base-phone')
const desktop = makeClient('first-base-desktop')
const other = makeClient('first-base-other')
let ownerId: string
let otherId: string

function approval(userId: string) {
  return database.doc(`betaMemberships/${userId}`).set({
    userId, schemaVersion: 1, status: 'approved', approvedAt: Timestamp.now(), approvedBy: 'emulator',
  })
}
function load(expectedOwnerId: string) { return { action: 'load', expectedOwnerId } }

beforeAll(async () => {
  if (!process.env.FIRESTORE_EMULATOR_HOST || !process.env.FIREBASE_AUTH_EMULATOR_HOST) {
    throw new Error('This test requires local Auth, Functions and Firestore emulators.')
  }
  ownerId = (await createUserWithEmailAndPassword(phone.auth, email, password)).user.uid
  otherId = (await createUserWithEmailAndPassword(other.auth, `other-${email}`, password)).user.uid
  await Promise.all([approval(ownerId), database.doc(`users/${ownerId}`).set({ timeZone: zone })])
})
afterAll(async () => {
  await Promise.all([deleteApp(phone.app), deleteApp(desktop.app), deleteApp(other.app)])
  await deleteAdminApp(admin)
})

describe('accepted first base week on an account', () => {
  it.each([false, true])('carries Friday-start credit into the same calendar (second check previously saved: %s)', async secondSaved => {
    const runner = 'personal-base-' + randomUUID()
    await approval(runner)
    const deviceTimeZone = createIanaTimeZone('America/Los_Angeles')
    const owner = database.doc('users/' + runner)
    const check = { kind: 'check', choice: 'repeat',
      feedback: { completion: 'all', feeling: 'comfortable', repeatable: true, safety: 'clear' } } as const
    let date = createDateOnly('2026-11-27')
    const call = (data: unknown) => ({ database, ownerId: runner, appVerified: true, enabled: true, data,
      now: () => new Date(date + 'T18:00:00Z') })
    const save = (expectedRevision: number, mutation: unknown) =>
      ({ action: 'save', expectedOwnerId: runner, expectedRevision, requestId: randomUUID(), mutation })
    const starter = async (expectedRevision: number, action: LearnToRunAction) => {
      const { plan } = await executeLearnToRun(call(save(expectedRevision, { action, version: LEARN_TO_RUN_VERSION, reviewDate: date, deviceTimeZone })))
      if (!plan) throw new Error('Expected starter approval')
      return plan
    }
    // A previous rehearsal on the account can have its own reviewed week and revision.
    let rehearsal = await executeFirstBaseWeek(call(save(0, {
      acceptance: { version: FIRST_BASE_WEEK_VERSION, input: history, reviewDate: date, weekStart: firstBaseWeekStart(date) }, deviceTimeZone,
    })))
    await starter(0, { kind: 'start', input: { days: ['friday', 'sunday', 'tuesday'], startingPoint: 'occasional_start',
      comfortableWalking: true, safety: 'clear', rhythm: { runSeconds: 47, walkSeconds: 41 } } })
    const calendar = owner.collection('plans').doc('development-learn-to-run')
    const workouts = calendar.collection('workouts')
    const firstRun = workouts.doc('outing-2026-11-27')
    await firstRun.update({ status: 'completed' })
    const completed = await firstRun.get()
    date = createDateOnly('2026-12-04')
    let stored = await starter(1, check)
    const inputs = (projected: typeof stored) => {
      const handoff = learnToRunBaseHandoff(projected)
      const input: FirstBaseWeekInput = { outings: handoff.outings, mode: handoff.mode,
        longerDay: 'sunday', weeks: handoff.weeks.map(item => item.outcome), safety: 'clear', repeatable: true, ready: true }
      return { input, weeks: handoff.weeks }
    }
    const first = inputs(stored)
    const acceptance = (input: FirstBaseWeekInput, source: unknown) => ({ acceptance: {
      version: FIRST_BASE_WEEK_VERSION, reviewDate: date, weekStart: firstBaseWeekStart(date), input, source,
    }, deviceTimeZone })
    const personal = (mutation: unknown) => ({ ...save(0, mutation), trainingWeek: true })
    if (secondSaved && rehearsal.plan) {
      date = createDateOnly('2026-12-05')
      rehearsal = await executeFirstBaseWeek(call(save(1, { version: BASE_WEEK_CHECK_VERSION, deviceTimeZone, reviewDate: date,
        check: { choice: 'repeat', safety: 'clear', repeatable: true,
          results: rehearsal.plan.week.workouts.map(({ date }) => ({ date, outcome: 'comfortable' })) } })))
      expect(rehearsal.plan?.followUp).toBeDefined()
    }
    const before = await owner.collection('internalRehearsals').doc('firstBaseWeek').get()
    await expect(executeFirstBaseWeek(call(personal(acceptance(first.input, { starterRevision: 2, weeks: first.weeks })))))
      .rejects.toMatchObject({ code: 'failed-precondition' })
    date = createDateOnly('2026-12-11')
    const second = evaluateLearnToRun(stored, check, date)
    if (second.kind !== 'preview') throw new Error('Expected two comfortable weeks')
    if (secondSaved) stored = await starter(2, check)
    const { input, weeks } = inputs(second.plan)
    expect(weeks.map(week => [week.start, week.end])).toEqual([
      ['2026-11-27', '2026-12-03'], ['2026-12-04', '2026-12-10'],
    ])
    const source = { starterRevision: stored.revision, weeks, ...(!secondSaved && { pendingCheck: check }) }
    const corrected = { ...input, outings: input.outings.map(outing => outing.day === 'tuesday' ? { ...outing, day: 'wednesday' as const } : outing) }
    const request = personal(acceptance(corrected, source))
    await expect(executeFirstBaseWeek(call(personal(acceptance(corrected, { ...source, starterRevision: 1 })))))
      .rejects.toMatchObject({ code: 'aborted' })
    await expect(executeFirstBaseWeek(call(personal(acceptance(corrected, { ...source, weeks: [
      { ...weeks[0], start: '2026-11-26', end: '2026-12-02' }, weeks[1],
    ] }))))).rejects.toMatchObject({ code: 'failed-precondition' })
    if (secondSaved) {
      date = createDateOnly('2027-01-04')
      await expect(executeFirstBaseWeek(call(personal(acceptance(corrected, source)))))
        .rejects.toThrow(/recent run.walk training/)
      date = createDateOnly('2026-12-11')
    }
    const [result, retry] = await Promise.all([executeFirstBaseWeek(call(request)), executeFirstBaseWeek(call(request))])
    expect(retry.plan).toEqual(result.plan)
    expect((await executeFirstBaseWeek(call({ ...load(runner), trainingWeek: true }))).plan).toEqual(result.plan)
    expect((await executeFirstBaseWeek(call(load(runner)))).plan).toEqual(rehearsal.plan)
    expect((await before.ref.get()).updateTime).toEqual(before.updateTime)
    expect(result.plan?.source).toEqual(source)
    expect((await calendar.get()).get('name')).toBe('Base building')
    expect((await workouts.doc('outing-2026-12-15').get()).exists).toBe(false)
    expect((await workouts.doc('outing-2026-12-16').get()).data()).toMatchObject({ phase: 'base_building', kind: 'walk_run', targetDurationSeconds: 952 })
    expect((await workouts.doc('outing-2026-12-20').get()).data()).toMatchObject({ phase: 'base_building', targetDurationSeconds: 1072 })
    expect((await firstRun.get()).updateTime).toEqual(completed.updateTime)
    expect((await firstRun.get()).get('status')).toBe('completed')
    date = createDateOnly('2026-12-20')
    await expect(starter(stored.revision, check)).rejects.toMatchObject({ code: 'failed-precondition' })
    if (!result.plan) throw new Error('Expected accepted first base week')
    const review = { check: { choice: 'build', repeatable: true, safety: 'clear',
      results: result.plan.week.workouts.map(({ date }) => ({ date, outcome: 'comfortable' })) },
      deviceTimeZone, reviewDate: date, version: BASE_WEEK_CHECK_VERSION }
    await executeFirstBaseWeek(call({ ...save(1, review), trainingWeek: true }))
    expect((await workouts.doc('outing-2026-12-27').get()).get('targetDurationSeconds')).toBe(1192)
  })
  it('replays a base check against the approved dates and stores its accepted week once', async () => {
    const runner = 'first-base-check-' + randomUUID()
    await approval(runner)
    const deviceTimeZone = createIanaTimeZone('America/Los_Angeles')
    let now = new Date('2026-12-07T18:00:00Z')
    const execute = (data: unknown) => executeFirstBaseWeek({
      database, ownerId: runner, appVerified: true, enabled: true, data, now: () => now,
    })
    const date = createDateOnly('2026-12-07')
    const opening = {
      action: 'save', expectedOwnerId: runner, expectedRevision: 0, requestId: randomUUID(),
      mutation: { acceptance: { version: FIRST_BASE_WEEK_VERSION, reviewDate: date, weekStart: date, input: history }, deviceTimeZone },
    }
    const { plan: firstWeek } = await execute(opening)
    if (!firstWeek) throw new Error('Missing first base week')
    const check: BaseWeekCheckAction = {
      results: firstWeek.week.workouts.map(({ date }) => ({ date, outcome: 'comfortable' })),
      repeatable: true, safety: 'clear', choice: 'build',
    }
    const reviewDate = firstWeek.week.workouts[2].date
    const save = {
      action: 'save', expectedOwnerId: runner, expectedRevision: firstWeek.revision, requestId: randomUUID(),
      mutation: { version: BASE_WEEK_CHECK_VERSION, check, reviewDate, deviceTimeZone },
    }
    await expect(execute(save)).rejects.toMatchObject({ code: 'invalid-argument' })
    now = new Date(reviewDate + 'T18:00:00Z')
    const missed = check.results.map((result, i) => i === 1 ? { ...result, outcome: 'travel_miss' } : result)
    await expect(execute({ ...save, mutation: { ...save.mutation, check: { ...check, results: missed } } }))
      .rejects.toMatchObject({ code: 'invalid-argument' })
    expect((await execute(load(runner))).plan).toEqual(firstWeek)

    const [accepted, retry] = await Promise.all([execute(save), execute(save)])
    expect(retry.plan).toEqual(accepted.plan)
    expect(accepted.plan).toMatchObject({
      ...firstWeek, revision: 2, followUp: {
        action: check, reviewDate, week: { totalMinutes: 64, mode: history.mode, workouts: [
          { day: 'monday', date: '2026-12-14', minutes: 20 }, { day: 'wednesday', date: '2026-12-16', minutes: 24 },
          { day: 'saturday', date: '2026-12-19', minutes: 20 },
        ] },
      },
    })
    await expect(execute({ ...save, requestId: randomUUID() })).rejects.toMatchObject({ code: 'aborted' })
    await expect(execute({ ...save, expectedRevision: 2, requestId: randomUUID() })).rejects.toMatchObject({ code: 'invalid-argument' })
    const replace = { ...opening, expectedRevision: 2, requestId: randomUUID(), mutation: {
      ...opening.mutation, acceptance: { ...opening.mutation.acceptance, reviewDate, weekStart: firstBaseWeekStart(reviewDate) },
    } }
    await expect(execute(replace)).rejects.toMatchObject({ code: 'invalid-argument' })
    expect((await execute(load(runner))).plan).toEqual(accepted.plan)
    if (!accepted.plan?.followUp) throw new Error('Missing saved first follow-up')
    let current = accepted.plan
    for (const [choice, expectedMinutes] of [['build', 26], ['ease', 24]] as const) {
      const state = savedBaseBlock(current.week, current)!
      const reviewDate = state.week.workouts[2].date
      now = new Date(reviewDate + 'T18:00:00Z')
      const check: BaseWeekCheckAction = {
        choice, safety: 'clear', repeatable: true,
        results: state.week.workouts.map(({ date, longer }) => ({
          date, outcome: choice === 'ease' && longer ? 'travel_miss' : 'comfortable',
        })),
      }
      const next = {
        ...save, expectedRevision: current.revision, requestId: randomUUID(),
        mutation: { ...save.mutation, reviewDate, check },
      }
      const [result, retry] = await Promise.all([execute(next), execute(next)])
      const reopened = (await execute(load(runner))).plan
      expect(result.plan).toEqual(retry.plan)
      expect(reopened).toEqual(result.plan)
      if (!reopened?.baseReviews) throw new Error('Missing base block reviews')
      expect(reopened.revision).toBe(current.revision + 1)
      expect(reopened.followUp).toEqual(accepted.plan.followUp)
      expect(reopened.baseReviews).toHaveLength(reopened.revision - 2)
      expect(savedBaseBlock(reopened.week, reopened)?.week.workouts.map(run => run.minutes)).toEqual([20, expectedMinutes, 20])
      await expect(execute({ ...next, requestId: randomUUID() })).rejects.toMatchObject({ code: 'aborted' })
      current = reopened
    }
    const doc = database.doc(`users/${runner}/internalRehearsals/firstBaseWeek`)
    await doc.update({ 'plan.baseReviews': [...(current.baseReviews ?? [])].reverse() })
    await expect(execute(load(runner))).rejects.toMatchObject({ code: 'failed-precondition' })
    await doc.update({ 'plan.baseReviews': current.baseReviews, 'plan.followUp.week.totalMinutes': 62 })
    await expect(execute(load(runner))).rejects.toMatchObject({ code: 'failed-precondition' })
  })
  it('rechecks the dated history and stores the chosen workouts once, within one account', async () => {
    await expect(desktop.call(load(ownerId))).rejects.toMatchObject({ code: 'functions/unauthenticated' })
    await expect(other.call(load(otherId))).rejects.toMatchObject({ code: 'functions/permission-denied' })
    await signInWithEmailAndPassword(desktop.auth, email, password)
    expect((await phone.call(load(ownerId))).data.plan).toBeNull()

    const reviewDate = dateOnlyInTimeZone(new Date(), zone)
    const mutation = { version: FIRST_BASE_WEEK_VERSION, reviewDate, weekStart: firstBaseWeekStart(reviewDate), input: history }
    const save = {
      action: 'save', expectedOwnerId: ownerId, expectedRevision: 0,
      requestId: randomUUID(), mutation: { acceptance: mutation, deviceTimeZone: 'Pacific/Honolulu' },
    }
    const yesterday = dateOnlyInTimeZone(new Date(Date.now() - 86_400_000), zone)
    for (const invalid of [
      { ...mutation, reviewDate: yesterday, weekStart: firstBaseWeekStart(yesterday) },
      { ...mutation, input: { ...history, safety: 'concern' } },
      { ...mutation, input: { ...history, weeks: ['break', 'travel_miss', 'comfortable_full'] } },
      { ...mutation, input: { ...history, ready: false } },
      { ...mutation, version: 'unknown' },
      { ...mutation, week: { totalMinutes: 500 } },
    ]) {
      await expect(phone.call({ ...save, mutation: { ...save.mutation, acceptance: invalid } })).rejects.toMatchObject({ code: 'functions/invalid-argument' })
    }
    expect((await desktop.call(load(ownerId))).data.plan).toBeNull()
    const [a, retry] = await Promise.all([phone.call(save), desktop.call(save)])
    const saved = a.data.plan!
    expect(retry.data.plan).toEqual(saved)
    expect(saved).toMatchObject({
      revision: 1, input: history, reviewDate, weekStart: mutation.weekStart,
      week: {
        mode: history.mode, totalMinutes: 62,
        workouts: [
          { day: 'monday', minutes: 20 }, { day: 'wednesday', minutes: 22 }, { day: 'saturday', minutes: 20 },
        ],
      },
    })
    expect((await desktop.call(load(ownerId))).data.plan).toEqual(saved)
    const saturday = { ...save.mutation, acceptance: { ...mutation, input: { ...history, longerDay: 'saturday' } } }
    await expect(other.call({ ...save, mutation: saturday })).rejects.toMatchObject({ code: 'functions/permission-denied' })
    await expect(phone.call({ ...save, mutation: saturday })).rejects.toMatchObject({ code: 'functions/already-exists' })
    const replacement = { ...save, mutation: saturday, requestId: randomUUID() }
    await expect(desktop.call(replacement)).rejects.toMatchObject({ code: 'functions/aborted' })
    expect((await desktop.call({ ...replacement, expectedRevision: 1 })).data.plan?.revision).toBe(2)
    await expect(phone.call(save)).rejects.toMatchObject({ code: 'functions/aborted' })
    await approval(otherId)
    expect((await other.call(load(otherId))).data.plan).toBeNull()
    await expect(other.call(load(ownerId))).rejects.toMatchObject({ code: 'functions/permission-denied' })
    expect((await database.doc(`users/${ownerId}/planState/active`).get()).exists).toBe(false)
    await database.doc(`users/${ownerId}/internalRehearsals/firstBaseWeek`).update({ 'plan.week.totalMinutes': 1500 })
    await expect(phone.call(load(ownerId))).rejects.toMatchObject({ code: 'functions/failed-precondition' })
  })
  it('uses the local Sunday for a new signup and prefers a saved profile zone on later check-ins', async () => {
    const signupId = `base-signup-${randomUUID()}`
    await approval(signupId)
    const now = () => new Date('2027-01-04T01:30:00.000Z')
    const deviceTimeZone = createIanaTimeZone('America/Los_Angeles')
    const sunday = dateOnlyInTimeZone(now(), deviceTimeZone)
    const monday = dateOnlyInTimeZone(now(), createIanaTimeZone('UTC'))
    expect([sunday, monday]).toEqual(['2027-01-03', '2027-01-04'])
    const save = (reviewDate: typeof sunday, expectedRevision: number) => executeFirstBaseWeek({
      ownerId: signupId, database, appVerified: true, enabled: true, now,
      data: {
        action: 'save', expectedOwnerId: signupId, expectedRevision, requestId: randomUUID(),
        mutation: {
          acceptance: { version: FIRST_BASE_WEEK_VERSION, input: history, reviewDate, weekStart: firstBaseWeekStart(reviewDate) },
          deviceTimeZone,
        },
      },
    })
    await expect(save(monday, 0)).rejects.toMatchObject({ code: 'invalid-argument' })
    expect((await save(sunday, 0)).plan?.reviewDate).toBe(sunday)
    await database.doc(`users/${signupId}`).set({ timeZone: 'UTC' })
    await expect(save(sunday, 1)).rejects.toMatchObject({ code: 'invalid-argument' })
    expect((await save(monday, 1)).plan?.reviewDate).toBe(monday)
  })

})
