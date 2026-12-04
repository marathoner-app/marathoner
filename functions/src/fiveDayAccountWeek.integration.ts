import { prepareFiveDayTrackEmulator } from '../../scripts/prepare-five-day-emulator-runner.mjs'
import { randomUUID } from 'node:crypto'
import { initializeApp as initializeAdminApp, deleteApp as deleteAdminApp } from 'firebase-admin/app'
import { getFirestore as getAdminFirestore, Timestamp } from 'firebase-admin/firestore'
import { initializeApp, deleteApp } from 'firebase/app'
import { getAuth, connectAuthEmulator, createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut } from 'firebase/auth'
import { getFirestore, connectFirestoreEmulator, doc, getDocFromServer, setDoc } from 'firebase/firestore'
import { getFunctions, connectFunctionsEmulator, httpsCallable } from 'firebase/functions'
import { afterAll, beforeAll, expect, it } from 'vitest'
import { addDays } from '../../src/domain/training/rehearsalWeekCalendar.js'
import { evaluateFiveDayAccountWednesday, restoreFiveDayAccountWeek, type FiveDayAccountMutation } from '../../src/domain/training/fiveDayAccountWeek.js'
import { createFiveDayAccountWeekClient, type FiveDayAccountWeekRequest } from '../../src/services/fiveDayAccountWeekClient.js'

import { createFiveDayWednesdayEvidenceClient, type FiveDayWednesdayEvidenceRequest } from '../../src/services/fiveDayWednesdayEvidenceClient.js'
import { isMaterialCommandResult } from '../../src/domain/materialCommands/contract.js'
import { fiveDayTrackCommand } from '../../tests/support/fiveDayTrackCommand.js'

const projectId = 'demo-marathoner'
const admin = initializeAdminApp({ projectId }, 'five-day-store')
const store = getAdminFirestore(admin)
const password = 'local-emulator-passphrase'

function device(name: string) {
  const app = initializeApp({ projectId, apiKey: 'demo-api-key' }, name)
  const auth = getAuth(app)
  connectAuthEmulator(auth, 'http://' + process.env.FIREBASE_AUTH_EMULATOR_HOST, { disableWarnings: true })
  const functions = getFunctions(app, 'us-central1')
  connectFunctionsEmulator(functions, '127.0.0.1', 5001)
  const send = httpsCallable<FiveDayAccountWeekRequest, unknown>(functions, 'internalFiveDayAccountWeek')
  const client = (uid: string) => createFiveDayAccountWeekClient(uid, {
    currentOwner: () => auth.currentUser?.uid ?? null,
    call: async request => (await send(request)).data,
  })
  const review = httpsCallable<FiveDayWednesdayEvidenceRequest, unknown>(functions, 'internalFiveDayWednesdayEvidence')
  const evidence = (uid: string) => createFiveDayWednesdayEvidenceClient(uid, {
    currentOwner: () => auth.currentUser?.uid ?? null,
    call: async request => (await review(request)).data,
  })
  const record = httpsCallable<ReturnType<typeof fiveDayTrackCommand>, unknown>(functions, 'submitMaterialCommand')
  return { app, auth, send, client, review, evidence, record }
}
let first: ReturnType<typeof device>, fresh: ReturnType<typeof device>, other: ReturnType<typeof device>
beforeAll(() => {
  if (!process.env.FIREBASE_AUTH_EMULATOR_HOST || !process.env.FIRESTORE_EMULATOR_HOST) {
    throw new Error('This rehearsal requires the local Auth, Functions and Firestore emulators.')
  }
  first = device('five-day-first')
  fresh = device('five-day-reopened')
  other = device('five-day-other')
})
afterAll(async () => {
  await Promise.all([first, fresh, other].filter(Boolean).map(d => deleteApp(d.app)))
  await deleteAdminApp(admin)
})

async function enroll(d: ReturnType<typeof device>) {
  const email = randomUUID() + '@example.test'
  const uid = (await createUserWithEmailAndPassword(d.auth, email, password)).user.uid
  await store.doc('betaMemberships/' + uid).set({ schemaVersion: 1, userId: uid, status: 'approved',
    approvedAt: Timestamp.now(), approvedBy: 'emulator-operator' })
  return { uid, email, client: d.client(uid) }
}

it('restores the original week after cancellation and exactly one approved Wednesday on a fresh sign-in', async () => {
  const { uid, email, client } = await enroll(first)
  const existingRun = store.doc('users/' + uid + '/runs/prior-run')
  await existingRun.set({ distanceMiles: 6, source: 'existing training record' })
  const beforeRun = await existingRun.get()
  expect(await client.load()).toBeNull()
  const original = await client.save(0, { kind: 'start' }, randomUUID())
  const held = restoreFiveDayAccountWeek(original)
  expect(held.totalMiles).toBe(24)
  const wednesday = addDays(held.startDate, 2)
  const sunday = addDays(held.startDate, 6)
  expect(held.days).toContainEqual(expect.objectContaining({ day: 'wednesday', date: wednesday, miles: 3 }))
  const change: FiveDayAccountMutation = { kind: 'acceptWednesday', feel: 'manageable', wouldRepeat: true,
    wednesdayAvailable: true, wednesdayLimitMinutes: 45, reviewedWeekStart: held.startDate }

  // Preview/cancel is entirely local. Reload from a distinct signed-in device and
  // verify that even the transaction write time did not move.
  const planRef = store.doc('users/' + uid + '/internalRehearsals/fiveDayWeek')
  const before = await planRef.get()
  expect(evaluateFiveDayAccountWednesday(original, change).change?.totalMiles).toBe(25)
  await signInWithEmailAndPassword(fresh.auth, email, password)
  const reopened = fresh.client(uid)
  expect(await reopened.load()).toEqual(original)
  expect((await planRef.get()).updateTime).toEqual(before.updateTime)
  await expect(reopened.save(1, { ...change, wednesdayLimitMinutes: 35 }, randomUUID()))
    .rejects.toMatchObject({ code: 'functions/invalid-argument' })
  expect((await planRef.get()).updateTime).toEqual(before.updateTime)

  const requestId = randomUUID()
  const [one, duplicate] = await Promise.all([client.save(1, change, requestId), reopened.save(1, change, requestId)])
  expect(duplicate).toEqual(one)
  const after = await planRef.get()
  await expect(reopened.save(1, change, randomUUID())).rejects.toMatchObject({ code: 'functions/aborted' })
  await expect(reopened.save(1, { ...change, wednesdayLimitMinutes: 60 }, requestId))
    .rejects.toMatchObject({ code: 'functions/already-exists' })
  await expect(reopened.save(2, change, randomUUID())).rejects.toMatchObject({ code: 'functions/invalid-argument' })
  await signOut(first.auth)
  await signInWithEmailAndPassword(first.auth, email, password)
  const saved = await first.client(uid).load()
  expect(saved).toEqual(one)
  expect(saved).toMatchObject({ revision: 2, raceDate: null, goalWeeklyMiles: 30, reports: original.reports,
    openingStartDate: original.openingStartDate })
  const next = restoreFiveDayAccountWeek(saved!)
  expect(next.totalMiles).toBe(25)
  expect(next.days.filter(d => d.deltaMiles !== 0)).toEqual([expect.objectContaining({ day: 'wednesday', date: wednesday, previousMiles: 3, miles: 4 })])
  expect(next.days).toContainEqual(expect.objectContaining({ day: 'sunday', date: sunday, miles: 9 }))
  expect((await planRef.get()).updateTime).toEqual(after.updateTime)
  const afterRun = await existingRun.get()
  expect(afterRun.updateTime).toEqual(beforeRun.updateTime)
  expect(afterRun.data()).toEqual(beforeRun.data())
})

it('isolates two approved runners and denies direct client access to rehearsal storage', async () => {
  const a = await enroll(first)
  const b = await enroll(other)
  const savedA = await a.client.save(0, { kind: 'start' }, randomUUID())
  expect(await b.client.load()).toBeNull()
  await expect(other.send({ action: 'load', expectedOwnerId: a.uid }))
    .rejects.toMatchObject({ code: 'functions/permission-denied' })
  await expect(other.send({ action: 'save', expectedOwnerId: a.uid, expectedRevision: 1, requestId: randomUUID(), mutation: { kind: 'start' } }))
    .rejects.toMatchObject({ code: 'functions/permission-denied' })
  const direct = getFirestore(other.app)
  const { hostname, port } = new URL('http://' + process.env.FIRESTORE_EMULATOR_HOST)
  connectFirestoreEmulator(direct, hostname, Number(port))
  const own = doc(direct, 'users/' + b.uid + '/internalRehearsals/fiveDayWeek')
  await expect(getDocFromServer(own)).rejects.toMatchObject({ code: 'permission-denied' })
  await expect(setDoc(own, { plan: savedA })).rejects.toMatchObject({ code: 'permission-denied' })
  expect(await b.client.load()).toBeNull()
  expect(await a.client.load()).toEqual(savedA)
  await signOut(other.auth)
  await expect(other.send({ action: 'load', expectedOwnerId: b.uid }))
    .rejects.toMatchObject({ code: 'functions/unauthenticated' })
})

it('uses actual Track receipts, preserves the approved week and restores private feedback on a second device', async () => {
  await prepareFiveDayTrackEmulator(store)
  const a = await enroll(first)
  const b = await enroll(other)
  const evidence = first.evidence(a.uid)
  const original = await a.client.save(0, { kind: 'start' }, randomUUID())
  const weekStart = restoreFiveDayAccountWeek(original).startDate
  const date = addDays(weekStart, 2)
  expect(await evidence.load()).toBeNull()
  const accepted = await a.client.save(1, { kind: 'acceptWednesday', reviewedWeekStart: weekStart,
    feel: 'manageable', wouldRepeat: true, wednesdayAvailable: true, wednesdayLimitMinutes: 45 }, randomUUID())
  const planRef = store.doc('users/' + a.uid + '/internalRehearsals/fiveDayWeek')
  const before = await planRef.get()
  expect(await evidence.load()).toMatchObject({ weekStart, wednesdayDate: date, revision: 0, status: 'unreported',
    plannedWeekMiles: 25, plannedWednesdayMiles: 4, plannedSundayMiles: 9, actualMiles: 0, candidates: [] })

  const skipped = await evidence.save(0, { kind: 'skip', weekStart }, randomUUID())
  expect(skipped).toMatchObject({ status: 'skipped', creditedRunId: null })
  const wednesday = fiveDayTrackCommand(date, 4, randomUUID())
  const commandReceipt = (await first.record(wednesday)).data
  if (!isMaterialCommandResult(commandReceipt) || commandReceipt.status !== 'run_completed') {
    throw new Error('Expected Track to record the Wednesday outing. Got ' + JSON.stringify(commandReceipt))
  }
  const runId = commandReceipt.completedRunId
  // A retry of Track's original command returns the same canonical activity.
  expect((await first.record(wednesday)).data).toEqual(commandReceipt)
  const runRef = store.doc('users/' + a.uid + '/runs/' + runId)
  const beforeRun = await runRef.get()
  expect(beforeRun.exists).toBe(true)
  const monday = (await first.record(fiveDayTrackCommand(weekStart, 2, randomUUID()))).data
  if (!isMaterialCommandResult(monday) || monday.status !== 'run_completed') throw new Error('Missing optional run')
  const withRuns = await evidence.load()
  expect(withRuns).toMatchObject({ status: 'skipped', revision: 1, creditedRunId: null,
    candidates: [{ runId, eligible: true }], optionalRuns: [{ runId: monday.completedRunId }] })
  expect(withRuns!.actualMiles).toBeCloseTo(6, 2)
  expect(withRuns!.optionalMiles).toBeCloseTo(2, 2)
  await expect(evidence.save(1, { kind: 'confirm', weekStart, runId: monday.completedRunId }, randomUUID()))
    .rejects.toMatchObject({ code: 'functions/invalid-argument' })
  const requestId = randomUUID()
  const match = { kind: 'confirm', weekStart, runId } as const
  const confirmed = await evidence.save(1, match, requestId)
  expect(await evidence.save(1, match, requestId)).toEqual(confirmed)
  expect(confirmed).toMatchObject({ revision: 2, status: 'completed', creditedRunId: runId, effort: null, recovery: null })
  await expect(evidence.save(1, { kind: 'skip', weekStart }, randomUUID())).rejects.toMatchObject({ code: 'functions/aborted' })
  const hard = { kind: 'feedback', weekStart, runId, effort: 'unusually_hard', recovery: null } as const
  expect(await evidence.save(2, hard, randomUUID())).toMatchObject({ status: 'completed_unusually_hard', recovery: null })

  // A second real Wednesday activity arriving later contributes distance, never a second credit.
  expect((await first.record(fiveDayTrackCommand(date, 1, randomUUID()))).data).toMatchObject({ status: 'run_completed' })
  await signInWithEmailAndPassword(fresh.auth, a.email, password)
  const reopened = fresh.evidence(a.uid)
  const refreshed = await reopened.load()
  expect(refreshed).toMatchObject({ revision: 3, creditedRunId: runId, status: 'completed_unusually_hard', recovery: null })
  expect(refreshed?.candidates).toHaveLength(2)
  expect(refreshed!.actualMiles).toBeCloseTo(7, 2)
  expect(await reopened.save(3, { ...hard, recovery: 'recovered' }, randomUUID())).toMatchObject({
    status: 'completed_unusually_hard', effort: 'unusually_hard', recovery: 'recovered', creditedRunId: runId })
  expect(await fresh.client(a.uid).load()).toEqual(accepted)
  expect(accepted).toMatchObject({ goalWeeklyMiles: 30, raceDate: null, reports: original.reports })
  expect((await planRef.get()).updateTime).toEqual(before.updateTime)
  expect((await runRef.get()).updateTime).toEqual(beforeRun.updateTime)
  expect(await other.evidence(b.uid).load()).toBeNull()
  await expect(other.review({ action: 'load', expectedOwnerId: a.uid })).rejects.toMatchObject({ code: 'functions/permission-denied' })
  await expect(other.review({ action: 'save', expectedOwnerId: a.uid, expectedRevision: 4, requestId: randomUUID(),
    mutation: { kind: 'clear', weekStart } })).rejects.toMatchObject({ code: 'functions/permission-denied' })
}, 60_000)
