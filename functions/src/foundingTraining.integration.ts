import { createRunnerProfileDraft } from '../../src/onboarding/runnerProfileDraft.js'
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

describe('replace a calendar from Plan', () => {
  const updated = '2026-12-01T12:00:00.000Z'
  const date = Timestamp.fromDate(new Date(updated))
  const draft = { ...createRunnerProfileDraft(null), experienceLevel: 'inconsistent',
    currentRunningFrequencyDaysPerWeek: '1', currentWeeklyDistance: '2', longestRecentRunDistance: '2',
    preferredLongRunDay: 'saturday', availableTrainingDays: ['monday','wednesday','saturday'] }

  async function existing() {
    const uid = randomUUID()
    const runner = database.doc('users/' + uid)
    const state = runner.collection('planState').doc('active')
    const legacy = runner.collection('plans').doc('original')
    const stamp = { userId: uid, schemaVersion: 1, updatedAt: date, createdAt: date }
    await Promise.all([
      database.doc('betaMemberships/' + uid).set({ schemaVersion: 1, userId: uid, approvedAt: date, approvedBy: 'test', status: 'approved' }),
      database.doc(closedBetaMethodologyConsentPath(uid)).set({ ...acceptance, userId: uid }),
      runner.set({ ...stamp, timeZone: 'UTC', preferredDistanceUnit: 'mile', defaultShoeId: 'shoe',
        experienceLevel: 'consistent', consistentRunningWeeks: 20, targetRace: { kind: 'date', date: '2027-04-04' } }),
      legacy.set({ ...stamp, status: 'active', name: 'Original', startDate: '2026-12-01' }),
      state.set({ schemaVersion: 1, trainingSchemaVersion: 1, userId: uid, activePlanId: legacy.id,
        activePlanRevision: 3, approvedAt: date, updatedAt: date }),
    ])
    const restart = { planId: legacy.id, revision: 3, profileUpdatedAt: updated, draft, today: '2026-12-07' }
    const request = { ...opening, expectedOwnerId: uid, requestId: randomUUID(), restart }
    const send = (input: object, operation = 'firstRuns', time = '2026-12-07T16:00:00Z') =>
      run({ version, operation, request: input }, { ownerId: uid, now: () => new Date(time) })
    return { runner, state, legacy, restart, request, send, uid }
  }

  it('previews without writes, rejects stale and cross-account saves and accepts one of two competing approvals', async () => {
    const { runner, state, legacy, request, send, restart, uid } = await existing()
    await expect(send({ action: 'load', expectedOwnerId: uid, restart })).resolves.toEqual({ plan: null })
    for (const input of [{ ...request, expectedOwnerId: ownerId }, { ...request, restart: { ...restart, revision: 2 } },
      { ...request, restart: { ...restart, profileUpdatedAt: 'old' } }, { ...request, restart: { ...restart, draft: { ...draft, userId: ownerId } } },
      { ...request, restart: { ...restart, draft: { ...draft, availableTrainingDays: ['saturday'] } } }]) {
      await expect(send(input)).rejects.toBeDefined()
    }
    expect((await runner.get()).get('consistentRunningWeeks')).toBe(20)
    expect((await legacy.get()).get('status')).toBe('active')
    const attempts = await Promise.allSettled([send(request), send({ ...request, requestId: randomUUID() })])
    expect(attempts.filter(x => x.status === 'fulfilled')).toHaveLength(1)
    expect((await state.get()).get('activePlanRevision')).toBe(4)
    expect((await legacy.get()).get('status')).toBe('archived')
    const data = (await runner.get()).data()!
    expect(data).toMatchObject({ experienceLevel: 'inconsistent', defaultShoeId: 'shoe', currentRunningFrequencyDaysPerWeek: 1 })
    expect(data).not.toHaveProperty('consistentRunningWeeks')
    expect(data).not.toHaveProperty('targetRace')
  })

  it('refuses to overwrite orphaned workouts and keeps the profile and legacy plan active', async () => {
    const { runner, request, legacy, send, state } = await existing()
    const orphan = runner.collection('plans').doc('development-learn-to-run').collection('workouts').doc('outing-2026-12-07')
    await orphan.set({ status: 'completed' })
    await expect(send(request)).rejects.toMatchObject({ code: 'failed-precondition' })
    expect((await orphan.get()).data()).toEqual({ status: 'completed' })
    expect((await state.get()).get('activePlanRevision')).toBe(3)
    expect((await legacy.get()).get('status')).toBe('active')
    expect((await runner.get()).get('experienceLevel')).toBe('consistent')
  })

  it('switches from a five-day plan to the newly reported schedule, with no inherited check-in', async () => {
    const { runner, state, request, send, restart, uid } = await existing()
    const established = { ...draft, experienceLevel: 'consistent', consistentRunningWeeks: '12',
      currentRunningFrequencyDaysPerWeek: '5', currentWeeklyDistance: '30', longestRecentRunDistance: '10',
      preferredLongRunDay: 'sunday', availableTrainingDays: ['tuesday', 'wednesday', 'thursday', 'saturday', 'sunday'] }
    await send({ ...request, restart: { ...restart, draft: established }, mutation: {
      kind: 'startTraining', reviewedWeekStart: '2026-12-07', weeklyMiles: 25, elapsedMinutesPerMile: null,
    } }, 'fiveDay')
    const planId = (await state.get()).get('activePlanId')
    const changed = { ...restart, planId, revision: 4, profileUpdatedAt: '2026-12-07T16:00:00.000Z',
      draft: { ...established, availableTrainingDays: ['monday','tuesday','wednesday','friday','sunday'],
        currentWeeklyDistance: '15', longestRecentRunDistance: '3' } }
    const routine = { routine: true, expectedOwnerId: uid, restart: changed }
    const when = '2026-12-07T18:00:00Z'
    const review = await send({ ...routine, action: 'load' }, 'base', when) as { start: string; digest: string; previous: unknown }
    expect(review.previous).toBeNull()
    const runs = changed.draft.availableTrainingDays.map(day => ({ day, meters: 4828 }))
    await send({ ...request, ...routine, requestId: randomUUID(), mutation: {
      start: review.start, digest: review.digest, confirmed: true, comfortable: false, runs,
    } }, 'base', when)
    const active = (await state.get()).get('activePlanId')
    expect(active).not.toBe(planId)
    const workouts = await runner.collection('plans').doc(active).collection('workouts').get()
    expect(workouts.docs.map(d => d.get('scheduledDate')).sort()).toEqual([
      '2026-12-07','2026-12-08','2026-12-09','2026-12-11','2026-12-13',
    ])
    expect((await runner.collection('internalRehearsals').doc('trainingFiveDayWeek').get()).exists).toBe(false)
    expect((await runner.get()).get('defaultShoeId')).toBe('shoe')
  })

  it('restarts the same path across overlapping dates, preserves the completed link and rejects the previous check-in', async () => {
    const { runner, state, request, send, restart, uid } = await existing()
    const saved = await send(request)
    await expect(send(request)).resolves.toEqual(saved)
    const planId = (await state.get()).get('activePlanId')
    const workoutId = 'outing-2026-12-07'
    const workout = runner.collection('plans').doc(planId).collection('workouts').doc(workoutId)
    const logged = runner.collection('runs').doc('prior')
    await workout.update({ status: 'completed' })
    await workout.collection('completionState').doc('current').set({ planId, userId: uid, plannedWorkoutId: workoutId, completedRunId: logged.id })
    const recorded = { userId: uid, plannedWorkoutId: workoutId, distanceMeters: 3000, shoeId: 'shoe',
      averageHeartRateBpm: 146, importSource: 'garmin' }
    await logged.set({ ...recorded, plannedWorkoutPlanId: planId })
    const replacement = { ...request, requestId: randomUUID(), restart: { ...restart, revision: 4, planId,
      profileUpdatedAt: '2026-12-07T16:00:00.000Z' } }
    await send(replacement, 'firstRuns', '2026-12-07T17:00:00Z')
    expect((await workout.get()).get('status')).toBe('planned')
    const historical = await logged.get()
    expect(historical.data()).toMatchObject(recorded)
    const archive = historical.get('plannedWorkoutPlanId')
    expect(archive).not.toBe(planId)
    const old = runner.collection('plans').doc(archive)
    expect((await old.get()).get('status')).toBe('archived')
    const prior = old.collection('workouts').doc(workoutId)
    expect((await prior.get()).get('status')).toBe('completed')
    expect((await prior.collection('completionState').doc('current').get()).get('completedRunId')).toBe('prior')
    const check = { ...opening, requestId: randomUUID(), expectedOwnerId: uid, expectedRevision: 1, mutation: {
      ...opening.mutation, reviewDate: '2026-12-12', action: { kind: 'check', choice: 'repeat',
        feedback: { completion: 'all', feeling: 'comfortable', repeatable: true, safety: 'clear' } } } }
    const later = '2026-12-12T19:00:00Z'
    await expect(send(check, 'firstRuns', later)).rejects.toMatchObject({ code: 'aborted' })
    await expect(send({ ...check, approval: '2026-12-07T16:00:00.000Z' }, 'firstRuns', later)).rejects.toMatchObject({ code: 'aborted' })
    await expect(send({ ...check, approval: '2026-12-07T17:00:00.000Z' }, 'firstRuns', later)).resolves.toMatchObject({ plan: { revision: 2 } })
    expect((await state.get()).get('activePlanRevision')).toBe(6)
  })
})
