import { randomUUID } from 'node:crypto'
import { deleteApp, initializeApp } from 'firebase-admin/app'
import { getFirestore, Timestamp } from 'firebase-admin/firestore'
import { afterAll, beforeAll, expect, it } from 'vitest'
import { readyThreeDayBase } from '../../src/test/threeDayCalendarBase.js'
import { savedBaseBlock } from '../../src/domain/training/baseWeekProgress.js'
import { createDateOnly } from '../../src/domain/training/dates.js'
import { addDays } from '../../src/domain/training/rehearsalWeekCalendar.js'
import { RETURN_WEEK_VERSION } from '../../src/domain/training/returnWeek.js'
import { THREE_DAY_CALENDAR_VERSION, type ThreeDayCalendarInput } from '../../src/domain/training/threeDayCalendar.js'
import { earliestThreeDayCalendarStart, type ThreeDaySource } from '../../src/domain/training/threeDayCalendarAccount.js'
import { executeThreeDayCalendar } from './threeDayCalendar.js'

const admin = initializeApp({ projectId: 'demo-marathoner' }, 'three-day-calendar')
const database = getFirestore(admin)
beforeAll(() => {
  if (!process.env.FIRESTORE_EMULATOR_HOST) throw new Error('This test needs the Firestore emulator.')
})
afterAll(() => deleteApp(admin))

async function fixture(source: ThreeDaySource, missingPair = false) {
  const ownerId = 'three-day-' + randomUUID()
  const saved = readyThreeDayBase(createDateOnly('2025-09-03'))
  // The preceding revision has scheduled the lighter week but has not recorded its three outcomes.
  const direct = missingPair ? { ...saved, revision:saved.revision - 1, baseReviews:saved.baseReviews!.slice(0, -1) } : saved
  const block = savedBaseBlock(direct.week, direct)!
  const today = block.week.workouts[2].date
  const base = source === 'firstBaseWeek' ? direct : {
    version: RETURN_WEEK_VERSION, revision: direct.revision + 3,
    history: ['shorter', 'comfortable_full', 'comfortable_full'], mode: direct.week.mode,
    followUp: direct.followUp, baseReviews: direct.baseReviews,
    week: { kind: 'base', start: direct.week.weekStart, workouts: direct.week.workouts.map(({date, day, minutes}) =>
      ({ date, day, minutes, credited: false })) },
  }
  const owner = database.doc('users/' + ownerId)
  const baseRef = owner.collection('internalRehearsals').doc(source)
  const raceRef = owner.collection('internalRehearsals').doc('threeDayCalendar')
  const seed = { ownerId, plan: base, lastReceipt: { revision: base.revision, digest: 'f'.repeat(64), requestId: 'seed-for-rehearsal' } }
  await Promise.all([
    database.doc('betaMemberships/' + ownerId).set({schemaVersion: 1, userId: ownerId, status: 'approved', approvedAt: Timestamp.now(), approvedBy:'emulator'}),
    owner.set({ timeZone: 'America/Los_Angeles', raceGoal: 'Keep my original goal' }),
    baseRef.set(seed),
  ])
  const start = earliestThreeDayCalendarStart(block, today)
  const input: ThreeDayCalendarInput = { earliestStartDate: start, raceDate: addDays(start, 139), fixedDay: 'tuesday',
    growingDay: 'thursday', longDay: 'sunday', familiarLongMinutes: 30, dayLimitsMinutes: {}, cutoffMinutes: 360 }
  const request = { action:'save', expectedOwnerId: ownerId, expectedRevision: 0, requestId: randomUUID(),
    mutation: { version: THREE_DAY_CALENDAR_VERSION, input, sourceRevision: base.revision, source, deviceTimeZone:'UTC' } }
  const load = { action:'load', expectedOwnerId: ownerId }
  const execute = (data: unknown, date = today) => executeThreeDayCalendar({
    database, ownerId, appVerified: true, enabled: true, data, now: () => new Date(date + 'T20:00:00Z'),
  })
  return { request, input, execute, load, owner, seed, baseRef, raceRef, today }
}

it.each(['firstBaseWeek','returnWeek'] as const)('saves a separate race schedule only after checking the full calendar and saved %s', async source => {
  const { request, input, execute, load, owner, seed, baseRef, raceRef, today } = await fixture(source)
  expect((await execute(load)).plan).toBeNull()
  for (const change of [{ raceDate: null }, { raceDate: addDays(today, 21) }, { dayLimitsMinutes: { sunday: 180 } },
    { earliestStartDate: addDays(today, -28) }, { growingDay: 'friday' }, { familiarLongMinutes: 20 }]) {
    await expect(execute({ ...request, mutation: { ...request.mutation, input: { ...input, ...change } } }))
      .rejects.toMatchObject({ code: 'invalid-argument' })
  }
  await expect(execute({ ...request, mutation: { ...request.mutation, sourceRevision: seed.plan.revision - 1 } }))
    .rejects.toMatchObject({ code: 'aborted' })
  expect((await raceRef.get()).exists).toBe(false)
  const [first, retry] = await Promise.all([execute(request), execute(request)])
  expect(first.plan).toMatchObject({ version: THREE_DAY_CALENDAR_VERSION, input, source, acceptedOn: today,
    sourceRevision: seed.plan.revision, mode: { kind: 'run_walk', runSeconds:180, walkSeconds:60 } })
  expect(first.plan).toEqual(retry.plan)
  expect((await execute(load)).plan).toEqual(first.plan)
  expect((await execute(request, addDays(today, 8))).plan).toEqual(first.plan)
  await expect(execute({ ...request, requestId:randomUUID() })).rejects.toMatchObject({code:'aborted'})
  await expect(execute({ ...request, mutation: { ...request.mutation, input: { ...input, cutoffMinutes: null } } }))
    .rejects.toMatchObject({ code:'already-exists' })
  expect((await owner.get()).get('raceGoal')).toBe('Keep my original goal')
  expect((await baseRef.get()).data()).toEqual(seed)
})

it('declines an unconfirmed lighter week and rejects a completed opening from a stale routine', async () => {
  const unconfirmed = await fixture('firstBaseWeek', true)
  await expect(unconfirmed.execute(unconfirmed.request)).rejects.toThrow(/comfortable longer week/)
  expect((await unconfirmed.raceRef.get()).exists).toBe(false)
  const current = await fixture('firstBaseWeek')
  const future = addDays(current.today, 14)
  await expect(current.execute({ ...current.request, mutation: { ...current.request.mutation,
    input: { ...current.input, earliestStartDate:future, raceDate:addDays(future, 140) } } }, future)).rejects.toThrow(/week has passed/)
})
