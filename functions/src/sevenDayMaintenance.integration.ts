import { randomUUID } from 'node:crypto'
import { deleteApp, initializeApp } from 'firebase-admin/app'
import { getFirestore, Timestamp } from 'firebase-admin/firestore'
import { afterAll, beforeAll, expect, it } from 'vitest'
import { createDateOnly, createIanaTimeZone, createUtcDateTime } from '../../src/domain/training/dates.js'
import { developmentWeekPlanIds, developmentWeekWorkoutId } from '../../src/domain/training/developmentWeekIds.js'
import { createCompletedRunId, createUserId } from '../../src/domain/training/identifiers.js'
import { addDays, weekdays } from '../../src/domain/training/rehearsalWeekCalendar.js'
import { maintenanceOutings, type SevenDayChoice } from '../../src/domain/training/sevenDayMaintenance.js'
import { createDurationSeconds, milesToMeters } from '../../src/domain/training/units.js'
import { completedRunAdminDocument } from './firestoreCompletedRunDocuments.js'
import { executeSevenDayMaintenance as execute } from './sevenDayMaintenance.js'

const admin = initializeApp({ projectId: 'demo-marathoner' }, 'seven-day-training')
const database = getFirestore(admin)
beforeAll(() => {
  if (!/^127\.0\.0\.1:\d+$/.test(process.env.FIRESTORE_EMULATOR_HOST ?? '')) throw new Error('Use the local emulator.')
})
afterAll(() => deleteApp(admin))
const monday = createDateOnly('2026-01-05')
const planId = developmentWeekPlanIds.sevenDay

async function setup() {
  const ownerId = createUserId(randomUUID())
  const owner = database.doc('users/' + ownerId)
  const member = database.doc('betaMemberships/' + ownerId)
  await member.set({ schemaVersion: 1, userId: ownerId, status: 'approved', approvedAt: Timestamp.now(), approvedBy: 'emulator' })
  await owner.set({ userId: ownerId, timeZone: 'UTC', experienceLevel: 'consistent', consistentRunningWeeks: 4,
    currentWeeklyDistanceMeters: milesToMeters(30), currentRunningFrequencyDaysPerWeek: 7,
    longestRecentRunDistanceMeters: milesToMeters(16), preferredLongRunDay: 'sunday', availableTrainingDays: weekdays })
  const call = (day: number, data: object) => ({
    database, ownerId, enabled: true, appVerified: true, now: () => new Date(addDays(monday, day) + 'T18:00:00Z'),
    data: { trainingWeek: true, expectedOwnerId: ownerId, ...data },
  })
  const load = async (day: number) => {
    const result = await execute(call(day, { action: 'load' }))
    if (!('digest' in result)) throw new Error('Expected the week review.')
    return result
  }
  const approve = async (day: number, changes: Partial<SevenDayChoice> = {}) => {
    const { plan, digest, start } = await load(day)
    return call(day, { action: 'save', expectedRevision: plan?.revision ?? 0, requestId: randomUUID(),
      mutation: { digest, start, confirmed: true, recovery: 'comfortable', missedForTravel: false, pace: 11, limits: {}, ...changes } })
  }
  const workouts = owner.collection('plans').doc(planId).collection('workouts')
  async function log(index: number) {
    const { date, miles } = maintenanceOutings(monday)[index]
    const startedAt = createUtcDateTime(date + 'T12:00:00Z')
    const id = createCompletedRunId('run-' + index)
    const plannedWorkoutId = developmentWeekWorkoutId(date)
    const ref = owner.collection('runs').doc(id)
    await ref.set(completedRunAdminDocument({ id, userId: ownerId, startedAt, timeZone: createIanaTimeZone('UTC'),
      createdAt: startedAt, updatedAt: startedAt, unusualPain: false, plannedWorkoutPlanId: planId, plannedWorkoutId,
      distance: milesToMeters(miles), duration: createDurationSeconds(miles * 660) }))
    await workouts.doc(plannedWorkoutId).update({ status: 'completed' })
    return ref
  }
  return { owner, member, call, approve, load, workouts, log }
}

it('requires the signed-in owner, training scope and an approved membership', async () => {
  const { call, member, approve, workouts } = await setup()
  const request = await approve(0)
  await expect(execute(call(0, { action: 'load', expectedOwnerId: randomUUID() }))).rejects.toThrow(/account changed/)
  await expect(execute(call(0, { action: 'load', trainingWeek: false }))).rejects.toThrow()
  await expect(execute({ ...request, enabled: false })).rejects.toThrow()
  await member.delete()
  await expect(execute(request)).rejects.toThrow(/membership/)
  expect((await workouts.get()).empty).toBe(true)
})

it('rejects a conflicting day, stale profile, unsupported routine and unconfirmed recovery without publishing', async () => {
  const { owner, approve, workouts } = await setup()
  const stale = await approve(0)
  for (const changes of [{ limits: { sunday: 95 } }, { confirmed: false }, { recovery: 'hard' as const }, { start: addDays(monday, 7) }]) {
    await expect(execute(await approve(0, changes))).rejects.toThrow()
  }
  await owner.update({ availableTrainingDays: weekdays.filter(d => d !== 'friday') })
  await expect(execute(stale)).rejects.toThrow()
  await expect(execute(await approve(0))).rejects.toThrow()
  await owner.update({ availableTrainingDays: weekdays, currentRunningFrequencyDaysPerWeek: 5 })
  await expect(execute(await approve(0))).rejects.toThrow()
  await owner.update({ currentRunningFrequencyDaysPerWeek: 7, longestRecentRunDistanceMeters: milesToMeters(17) })
  await expect(execute(stale)).rejects.toThrow()
  expect((await workouts.get()).empty).toBe(true)
})

it('replays an approval once, keeps a travel miss separate from poor recovery and preserves the run links', async () => {
  const { owner, approve, workouts, log, load } = await setup()
  const start = await approve(0)
  const result = await execute(start)
  expect(await execute(start)).toEqual(result)
  const first = await workouts.get()
  expect(first.docs.map(doc => doc.get('targetDistanceMeters'))).toEqual([3, 4, 3, 4, 3, 4, 9].map(milesToMeters))
  expect(first.docs[6].get('purpose')).toBe('long')
  const links = await Promise.all([0, 1, 3, 4, 5, 6].map(log))
  const previous = (await links[0].get()).data()
  expect((await load(6)).actualMiles).toBe(27)
  expect((await load(6)).completed).toHaveLength(6)
  await expect(execute(await approve(6))).rejects.toThrow()
  await expect(execute(await approve(6, { recovery: 'hard', missedForTravel: true }))).rejects.toThrow()
  const repeat = await approve(6, { missedForTravel: true })
  const accepted = await execute(repeat)
  expect(await execute(repeat)).toEqual(accepted)
  await expect(execute(start)).rejects.toThrow()
  const after = await workouts.get()
  expect(after.docs.slice(7).map(doc => doc.get('targetDistanceMeters'))).toEqual(first.docs.map(doc => doc.get('targetDistanceMeters')))
  expect((await links[0].get()).data()).toEqual(previous)
  expect((await owner.get()).get('currentRunningFrequencyDaysPerWeek')).toBe(7)
  expect((await owner.collection('planState').doc('active').get()).get('activePlanRevision')).toBe(2)
})

it('rechecks new Track evidence, ambiguous links and reported symptoms before a repeat', async () => {
  const { approve, load, log, owner, workouts } = await setup()
  await execute(await approve(0))
  await Promise.all([0, 1, 2, 3, 4, 5].map(log))
  const stale = await approve(6, { missedForTravel: true })
  const last = await log(6)
  await expect(execute(stale)).rejects.toThrow()
  expect((await load(6)).completed).toHaveLength(7)
  const request = await approve(6)
  await last.update({ unusualPain: true })
  await expect(execute(request)).rejects.toThrow()
  expect((await load(6)).hold).toMatch(/symptoms/)
  await last.update({ unusualPain: false })
  await owner.collection('runs').doc('extra').set((await last.get()).data()!)
  expect((await load(6)).hold).toMatch(/links/)
  expect((await workouts.get()).size).toBe(7)
})
