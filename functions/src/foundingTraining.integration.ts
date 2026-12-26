import { randomUUID } from 'node:crypto'
import { deleteApp, initializeApp } from 'firebase-admin/app'
import { getFirestore, Timestamp } from 'firebase-admin/firestore'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { foundingTrainingVersion } from '../../src/domain/training/foundingTraining.js'
import { LEARN_TO_RUN_VERSION } from '../../src/domain/training/learnToRun.js'
import { CLOSED_BETA_METHODOLOGY_CONSENT_VERSION } from '../../src/domain/methodology/closedBetaMethodologyConsent.js'
import { loadPinnedClosedBetaMethodologyManifest } from './pinnedClosedBetaMethodologyManifest.js'
import { CLOSED_BETA_METHODOLOGY_CONTROL_PATH, CLOSED_BETA_METHODOLOGY_CONTROL_SCHEMA_VERSION } from './closedBetaMethodologyEligibility.js'
import { closedBetaMethodologyConsentPath } from './firestoreClosedBetaMethodologyConsentStore.js'
import { betaIosRegistration } from './testFlightRunnerWeek.js'
import { betaWebRegistration, executeFoundingTraining, foundingTrainingControlPath } from './foundingTraining.js'

const app = initializeApp({ projectId: 'demo-founding-training' }, 'founding-training')
const database = getFirestore(app)
const manifest = loadPinnedClosedBetaMethodologyManifest()
const version = foundingTrainingVersion
const control = database.doc(CLOSED_BETA_METHODOLOGY_CONTROL_PATH)
const rollout = database.doc(foundingTrainingControlPath)
const ownerId = randomUUID()
const member = database.doc('betaMemberships/' + ownerId)
const consent = database.doc(closedBetaMethodologyConsentPath(ownerId))
const owner = database.doc('users/' + ownerId)
const acceptance = { userId: ownerId, schemaVersion: 1, acceptedAt: Timestamp.now(),
  consentVersion: CLOSED_BETA_METHODOLOGY_CONSENT_VERSION, manifestVersion: manifest.manifestVersion }
const caller = { ownerId, database, manifest, verifiedEmail: true, projectId: 'marathonerapp-beta', appId: betaWebRegistration,
  now: () => new Date('2026-12-07T16:00:00Z') }
const load = { action: 'load', expectedOwnerId: ownerId }
const opening = { ...load, action: 'save', expectedRevision: 0, requestId: randomUUID(), mutation: {
  action: { kind: 'start', input: { days: ['monday', 'wednesday', 'saturday'], safety: 'clear',
    comfortableWalking: true, startingPoint: 'no_recent_runs', rhythm: null } },
  version: LEARN_TO_RUN_VERSION, reviewDate: '2026-12-07', deviceTimeZone: 'UTC',
} }
const start = { version, operation: 'firstRuns', request: opening }
const run = (data: unknown, overrides: Partial<Parameters<typeof executeFoundingTraining>[0]> = {}) =>
  executeFoundingTraining({ ...caller, data, ...overrides })

beforeEach(async () => {
  if (!/^127\.0\.0\.1:\d+$/.test(process.env.FIRESTORE_EMULATOR_HOST ?? '')) throw new Error('Local Firestore required')
  await Promise.all([
    member.set({ schemaVersion: 1, userId: ownerId, approvedAt: Timestamp.now(), approvedBy: 'test', status: 'approved' }),
    consent.set(acceptance),
    control.set({ schemaVersion: CLOSED_BETA_METHODOLOGY_CONTROL_SCHEMA_VERSION, enabled: true, revision: 1,
      manifestVersion: manifest.manifestVersion, updatedAt: new Date().toISOString(),
      artifactVersions: Object.fromEntries(manifest.artifacts.map(a => [a.kind, a.version])) }),
    rollout.set({ version, enabledOperations: ['firstRuns', 'fiveDay', 'base', 'threeDay', 'twoDay', 'return', 'nextWeek'] }),
  ])
})
afterAll(async () => {
  if (/^127\.0\.0\.1:\d+$/.test(process.env.FIRESTORE_EMULATOR_HOST ?? '')) await Promise.all([control.delete(), rollout.delete()])
  await deleteApp(app)
})

describe('founding training entry and calendar ownership', () => {
  it('rejects missing identity, cross-account requests, unauthorized clients and forged scopes', async () => {
    await expect(run(start, { ownerId: null })).rejects.toMatchObject({ code: 'unauthenticated' })
    for (const override of [{ verifiedEmail: false }, { appId: undefined }, { appId: 'development' }, { projectId: 'demo-marathoner' }]) {
      await expect(run(start, override)).rejects.toMatchObject({ code: 'permission-denied' })
    }
    for (const data of [{ ...start, version: 'old' }, { ...start, operation: 'toString' },
      { ...start, operation: 'internalFourDayAccountPlan' }, { ...start, request: { ...load, expectedOwnerId: 'someone-else' } },
      { ...start, request: { ...opening, trainingWeek: false } }, { ...start, authorizeTraining: true }]) {
      await expect(run(data)).rejects.toMatchObject({ code: 'invalid-argument' })
    }
    await expect(run({ ...start, operation: 'fiveDay', request: { ...opening, mutation: { kind: 'start' } } }))
      .rejects.toMatchObject({ code: 'invalid-argument' })
    expect((await owner.collection('internalRehearsals').get()).empty).toBe(true)
  })

  it('requires live approval, consent and both version controls at the point of saving', async () => {
    for (const ref of [member, consent, control, rollout]) {
      const original = (await ref.get()).data()!
      await ref.delete()
      await expect(run(start)).rejects.toMatchObject({ code: 'permission-denied' })
      await ref.set(original)
    }
    await consent.update({ manifestVersion: 'prior' })
    await expect(run(start)).rejects.toMatchObject({ code: 'permission-denied' })
    await consent.set(acceptance)
    await control.update({ 'artifactVersions.adaptation': 'prior' })
    await expect(run(start)).rejects.toMatchObject({ code: 'permission-denied' })
    expect((await owner.collection('plans').get()).empty).toBe(true)
  })

  it('isolates practice calendars, including reads through the shared beta endpoint', async () => {
    for (const [operation, id] of Object.entries({ base: 'firstBaseWeek', return: 'returnWeek', threeDay: 'threeDayCalendar',
      twoDay: 'twoDayFoundation', fiveDay: 'fiveDayWeek', nextWeek: 'fiveDayNextWeek' })) {
      await owner.collection('internalRehearsals').doc(id).set({ ownerId, plan: { revision: -1 } })
      await expect(run({ version, operation, request: load })).resolves.toMatchObject({ plan: null })
    }
  })

  it('opens on iOS, resumes on web, checks in once, and keeps the calendar on rollback', async () => {
    const first = await run(start, { appId: betaIosRegistration })
    expect(first).toMatchObject({ plan: { revision: 1 } })
    expect(await run({ ...start, request: load })).toEqual(first)
    expect(await run(start)).toEqual(first)
    await expect(run({ ...start, request: { ...opening, requestId: randomUUID() } })).rejects.toMatchObject({ code: 'aborted' })
    const request = { ...opening, requestId: randomUUID(), expectedRevision: 1, mutation: { ...opening.mutation,
      reviewDate: '2026-12-12', action: { kind: 'check', choice: 'easier',
        feedback: { completion: 'all', feeling: 'difficult', repeatable: false, safety: 'clear' } } } }
    const now = () => new Date('2026-12-12T19:00:00Z')
    const [saved, retry] = await Promise.all([run({ ...start, request }, { now }), run({ ...start, request }, { now })])
    expect(saved).toEqual(retry)
    expect(saved).toMatchObject({ plan: { revision: 2 } })
    const active = owner.collection('planState').doc('active')
    expect((await active.get()).get('activePlanRevision')).toBe(2)
    await rollout.update({ enabledOperations: ['twoDay'] })
    await expect(run({ ...start, request }, { now })).rejects.toMatchObject({ code: 'permission-denied' })
    await expect(run({ ...start, operation: 'twoDay', request: load })).resolves.toEqual({ plan: null })
    await control.update({ enabled: false })
    await expect(run({ ...start, operation: 'twoDay', request: load })).rejects.toMatchObject({ code: 'permission-denied' })
    expect((await active.get()).get('activePlanRevision')).toBe(2)
  })
})

it('protects the usual-week calendar with the base gate, current profile, approval and revision', async () => {
  const uid = randomUUID()
  const user = database.doc('users/' + uid)
  await database.doc('betaMemberships/' + uid).set({ schemaVersion: 1, userId: uid,
    approvedAt: Timestamp.now(), approvedBy: 'test', status: 'approved' })
  await database.doc(closedBetaMethodologyConsentPath(uid)).set({ ...acceptance, userId: uid })
  await user.set({ userId: uid, timeZone: 'UTC', experienceLevel: 'consistent', preferredDistanceUnit: 'mile',
    availableTrainingDays: ['sunday'], currentRunningFrequencyDaysPerWeek: 1,
    currentWeeklyDistanceMeters: 4828, longestRecentRunDistanceMeters: 4828 })
  const routine = (request: object, date = '2026-12-07') =>
    run({ version, operation: 'base', request: { expectedOwnerId: uid, routine: true, ...request } },
      { ownerId: uid, now: () => new Date(date + 'T16:00:00Z') })
  const { digest } = await routine({ action: 'load' }) as { digest: string }
  const mutation = { start: '2026-12-07', runs: [{ day: 'sunday', meters: 4828 }], confirmed: true, comfortable: false, digest }
  const save = { action: 'save', expectedRevision: 0, requestId: randomUUID(), mutation }
  await rollout.update({ enabledOperations: ['firstRuns'] })
  await expect(routine(save)).rejects.toMatchObject({ code: 'permission-denied' })
  await rollout.update({ enabledOperations: ['base'] })
  await expect(routine({ ...save, mutation: { ...mutation, confirmed: false } })).rejects.toMatchObject({ code: 'invalid-argument' })
  await user.update({ currentWeeklyDistanceMeters: 4000 })
  await expect(routine(save)).rejects.toMatchObject({ code: 'failed-precondition' })
  expect((await user.collection('plans').get()).empty).toBe(true)
  await user.update({ currentWeeklyDistanceMeters: 4828 })
  const plan = await routine(save)
  expect(plan).toMatchObject({ revision: 1, runs: mutation.runs })
  expect(await routine(save)).toEqual(plan)
  await expect(routine({ ...save, requestId: randomUUID() })).rejects.toBeDefined()
  expect(await routine({ action: 'load' })).toMatchObject({ hold: 'Check in after your last scheduled run.' })
  const date = '2026-12-13'
  const next = await routine({ action: 'load' }, date) as { digest: string; start: string }
  const repeat = { ...save, expectedRevision: 1, requestId: randomUUID(),
    mutation: { ...mutation, digest: next.digest, start: next.start } }
  await expect(routine(repeat, date)).rejects.toMatchObject({ code: 'failed-precondition' })
  await expect(routine({ ...repeat, mutation: { ...repeat.mutation, comfortable: true } }, date))
    .resolves.toMatchObject({ revision: 2, runs: mutation.runs, start: '2026-12-14' })
  const planRef = (await user.collection('plans').get()).docs[0].ref
  expect((await planRef.collection('workouts').get()).docs.map(row => row.id)).toEqual(['outing-2026-12-13', 'outing-2026-12-20'])
})
