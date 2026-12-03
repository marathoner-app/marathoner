import { randomUUID } from 'node:crypto'
import { deleteApp as deleteAdminApp, initializeApp as initializeAdminApp } from 'firebase-admin/app'
import { getFirestore as getAdminFirestore, Timestamp } from 'firebase-admin/firestore'
import { deleteApp, initializeApp } from 'firebase/app'
import {
  connectAuthEmulator,
  createUserWithEmailAndPassword,
  getAuth,
  signInWithEmailAndPassword,
  signOut,
} from 'firebase/auth'
import { connectFirestoreEmulator, doc, getFirestore, setDoc } from 'firebase/firestore'
import { connectFunctionsEmulator, getFunctions, httpsCallable } from 'firebase/functions'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { FourDayMutation, SavedFourDayPlan } from '../../src/domain/training/fourDayAccountPlan.js'
import { restoreFourDayCalendar } from '../../src/domain/training/fourDayAccountPlan.js'

const projectId = 'demo-marathoner'
const admin = initializeAdminApp({ projectId }, 'four-day-integration')
const database = getAdminFirestore(admin)
const password = 'emulator-only-passphrase'

function client(name: string) {
  const app = initializeApp({ apiKey: 'demo-api-key', projectId }, name)
  const auth = getAuth(app)
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
  const functions = getFunctions(app, 'us-central1')
  connectFunctionsEmulator(functions, '127.0.0.1', 5001)
  const call = httpsCallable<unknown, { plan: SavedFourDayPlan | null }>(
    functions,
    'internalFourDayAccountPlan',
  )
  return { app, auth, call }
}
const primary = client('four-day-phone')
const fresh = client('four-day-new-client')
const other = client('four-day-other-client')
const email = `four-day-${randomUUID()}@example.test`
let uid: string
let otherUid: string

const race = new Date()
race.setUTCDate(race.getUTCDate() + 25 * 7 - race.getUTCDay())
const accept: FourDayMutation = {
  kind: 'accept',
  opening: '30/12',
  split: 'similar',
  priority: 'weeklyMiles',
  raceDate: race.toISOString().slice(0, 10),
  fit: {
    usualMiles: [6, 6, 6, 14],
    repeatableWeeklyMiles: 35,
    repeatableLongRunMiles: 14,
    repeatableEasyRunMiles: 7,
    weeklyRhythmConfirmed: true,
    spacingConfirmed: true,
    earliestStartDate: new Date().toISOString().slice(0, 10),
    elapsedSecondsPerMile: 600,
    dayLimitsMinutes: [null, null, null, null],
  },
}
const apply: FourDayMutation = {
  kind: 'apply',
  weekNumber: 6,
  minuteLimits: [60, 60, 60, 140],
  comfortableEasyMiles: [6, 6, 6],
  feelsRecovered: true,
  secondsPerMile: 600,
  proposedMiles: [6, 6, 6, 14],
}
const load = (expectedOwnerId: string) => ({ action: 'load', expectedOwnerId })
const save = (expectedOwnerId: string, expectedRevision: number, mutation: FourDayMutation) => ({
  action: 'save',
  expectedOwnerId,
  expectedRevision,
  mutation,
  requestId: randomUUID(),
})

async function approve(userId: string) {
  await database.doc(`betaMemberships/${userId}`).set({
    userId,
    schemaVersion: 1,
    status: 'approved',
    approvedAt: Timestamp.now(),
    approvedBy: 'emulator-operator',
  })
}

beforeAll(async () => {
  if (!process.env.FIRESTORE_EMULATOR_HOST || !process.env.FIREBASE_AUTH_EMULATOR_HOST) {
    throw new Error('Four-day integration requires the local Auth and Firestore emulators.')
  }
  uid = (await createUserWithEmailAndPassword(primary.auth, email, password)).user.uid
  otherUid = (await createUserWithEmailAndPassword(other.auth, `other-${email}`, password)).user.uid
  await approve(uid)
})
afterAll(async () => {
  await Promise.all([deleteApp(primary.app), deleteApp(fresh.app), deleteApp(other.app)])
  await deleteAdminApp(admin)
})

describe('authenticated four-day plan lifecycle', () => {
  it('reopens on another signed-in client, applies once and rejects stale or forged changes', async () => {
    expect((await primary.call(load(uid))).data.plan).toBeNull()
    const command = save(uid, 0, accept)
    const choice = (await primary.call(command)).data.plan
    expect(choice).toMatchObject({
      revision: 1,
      opening: '30/12',
      priority: 'weeklyMiles',
      weekChanges: [],
    })
    expect((await primary.call(command)).data.plan).toEqual(choice)
    await expect(
      primary.call({ ...command, mutation: { ...accept, priority: 'longRun' } }),
    ).rejects.toMatchObject({ code: 'functions/already-exists' })

    await signOut(primary.auth)
    await expect(primary.call(load(uid))).rejects.toMatchObject({ code: 'functions/unauthenticated' })
    await signInWithEmailAndPassword(fresh.auth, email, password)
    expect((await fresh.call(load(uid))).data.plan).toEqual(choice)
    await expect(
      fresh.call(save(uid, 1, { ...apply, proposedMiles: [8, 6, 6, 14] })),
    ).rejects.toMatchObject({ code: 'functions/invalid-argument' })

    const change = save(uid, 1, apply)
    const [a, b] = await Promise.all([fresh.call(change), fresh.call(change)])
    expect(a.data.plan).toEqual(b.data.plan)
    const amended = a.data.plan!
    expect(amended).toMatchObject({
      revision: 2,
      priority: 'weeklyMiles',
      weekChanges: [{ weekNumber: 6, miles: [6, 6, 6, 14] }],
    })
    const restored = restoreFourDayCalendar(amended)
    expect(restored.weeks[5].miles).toEqual([6, 6, 6, 14])
    expect(restored.weeks[6].miles.reduce((n, m) => n + m, 0)).toBe(34)
    await expect(fresh.call(command)).rejects.toMatchObject({ code: 'functions/aborted' })
    await expect(fresh.call(save(uid, 1, accept))).rejects.toMatchObject({ code: 'functions/aborted' })
    await signInWithEmailAndPassword(primary.auth, email, password)
    expect((await primary.call(load(uid))).data.plan).toEqual(amended)

    await expect(other.call(load(otherUid))).rejects.toMatchObject({
      code: 'functions/permission-denied',
    })
    await approve(otherUid)
    expect((await other.call(load(otherUid))).data.plan).toBeNull()
    await expect(other.call(load(uid))).rejects.toMatchObject({ code: 'functions/permission-denied' })
    await expect(other.call(save(uid, 2, accept))).rejects.toMatchObject({
      code: 'functions/permission-denied',
    })
    const direct = getFirestore(other.app)
    connectFirestoreEmulator(direct, '127.0.0.1', 8080)
    await expect(
      setDoc(doc(direct, `users/${otherUid}/internalRehearsals/fourDay`), { plan: choice }),
    ).rejects.toMatchObject({ code: 'permission-denied' })
    const corrupted = database.doc(`users/${otherUid}/internalRehearsals/fourDay`)
    await corrupted.set({ ownerId: otherUid, plan: { schemaVersion: 'unknown' } })
    await expect(other.call(load(otherUid))).rejects.toMatchObject({
      code: 'functions/failed-precondition',
    })
    await expect(other.call(save(otherUid, 0, accept))).rejects.toMatchObject({
      code: 'functions/failed-precondition',
    })
    expect((await primary.call(load(uid))).data.plan).toEqual(amended)
  })
})
