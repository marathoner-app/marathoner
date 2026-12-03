import { randomUUID } from 'node:crypto'
import { deleteApp, initializeApp } from 'firebase-admin/app'
import { getFirestore, Timestamp } from 'firebase-admin/firestore'
import { afterAll, beforeAll, expect, it } from 'vitest'
import { BASE_BLOCK_VERSION, BASE_COMPLETION_BRIDGE_VERSION, BASE_SECOND_DAY_VERSION } from '../../src/domain/training/baseBlock.js'
import { BASE_WEEK_CHECK_VERSION, type BaseWeekCheckAction, type BaseWeekOpening } from '../../src/domain/training/baseWeekCheck.js'
import { savedBaseBlock } from '../../src/domain/training/baseWeekProgress.js'
import { createDateOnly, type DateOnly } from '../../src/domain/training/dates.js'
import { FIRST_BASE_WEEK_VERSION } from '../../src/domain/training/firstBaseWeek.js'
import { acceptedFirstBaseWeek, acceptedFirstBaseWeekCheck, baseCheckMutationVersion } from '../../src/domain/training/firstBaseWeekAccount.js'
import { RETURN_WEEK_VERSION } from '../../src/domain/training/returnWeek.js'
import { executeFirstBaseWeek } from './firstBaseWeek.js'
import { executeReturnWeek } from './returnWeek.js'

const admin = initializeApp({ projectId: 'demo-marathoner' }, 'second-base-day')
const database = getFirestore(admin)
beforeAll(() => {
  if (!process.env.FIRESTORE_EMULATOR_HOST) throw new Error('This test requires a Firestore emulator.')
})
afterAll(() => deleteApp(admin))

function comfortableWeek(week: BaseWeekOpening) {
  return week.workouts.map(({ date }) => ({ date, outcome: 'comfortable' as const }))
}

function legacyMilestone() {
  const date = createDateOnly('2026-12-07')
  let direct = acceptedFirstBaseWeek({
    version: FIRST_BASE_WEEK_VERSION, reviewDate: date, weekStart: date,
    input: {
      outings: [{ day: 'monday', minutes: 20 }, { day: 'wednesday', minutes: 20 }, { day: 'saturday', minutes: 20 }],
      mode: { kind: 'run_walk', runSeconds: 180, walkSeconds: 60 }, longerDay: 'wednesday',
      weeks: ['comfortable_full', 'travel_miss', 'comfortable_full'], safety: 'clear', repeatable: true, ready: true,
    },
  }, 1)
  for (const choice of ['build', 'build', 'repeat', 'build', 'build'] as const) {
    const week = savedBaseBlock(direct.week, direct)?.week ?? direct.week
    direct = acceptedFirstBaseWeekCheck(direct, {
      choice, safety: 'clear', repeatable: true, results: comfortableWeek(week),
    }, week.workouts[2].date)
  }
  expect(direct.baseReviews?.every(review => review.version === BASE_BLOCK_VERSION)).toBe(true)
  return direct
}

async function seededRehearsal(route: 'firstBaseWeek' | 'returnWeek', direct = legacyMilestone()) {
  const ownerId = 'balance-' + randomUUID()
  const seed = route === 'firstBaseWeek' ? direct : {
    version: RETURN_WEEK_VERSION, revision: direct.revision + 3, history: ['shorter', 'comfortable_full', 'comfortable_full'],
    mode: direct.week.mode, followUp: direct.followUp, baseReviews: direct.baseReviews,
    week: { kind: 'base', start: direct.week.weekStart, workouts: direct.week.workouts.map(({ date, day, minutes }) =>
      ({ date, day, minutes, credited: false })) },
  }
  const document = database.doc(`users/${ownerId}/internalRehearsals/${route}`)
  await database.doc(`betaMemberships/${ownerId}`).set({
    userId: ownerId, status: 'approved', schemaVersion: 1, approvedAt: Timestamp.now(), approvedBy: 'emulator',
  })
  await document.set({ ownerId, plan: seed, lastReceipt: { revision: seed.revision, digest: 'f'.repeat(64), requestId: 'seed-legacy-week' } })
  const before = savedBaseBlock(direct.week, direct)!.week
  const reviewDate = before.workouts[2].date
  const handle = route === 'firstBaseWeek' ? executeFirstBaseWeek : executeReturnWeek
  const execute = (data: unknown, today: DateOnly = reviewDate) => handle({
    database, ownerId, appVerified: true, enabled: true, data, now: () => new Date(today + 'T20:00:00Z'),
  })
  function save(check: BaseWeekCheckAction, expectedRevision: number, date: DateOnly) {
    const metadata = { reviewDate: date, deviceTimeZone: 'UTC' }
    return {
      action: 'save', expectedOwnerId: ownerId, expectedRevision, requestId: randomUUID(),
      mutation: route === 'firstBaseWeek'
        ? { ...metadata, version: baseCheckMutationVersion(check), check }
        : { ...metadata, version: RETURN_WEEK_VERSION, action: { kind: 'base_check', check } },
    }
  }
  const load = { action: 'load', expectedOwnerId: ownerId }
  return { direct, seed, before, reviewDate, execute, save, load }
}

it.each([
  ['firstBaseWeek', 'monday'], ['returnWeek', 'saturday'],
] as const)('reopens the chosen ordinary day on %s and applies a repeated request once', async (route, secondDay) => {
  const { direct, seed, before, reviewDate, execute, save, load } = await seededRehearsal(route)
  const check: BaseWeekCheckAction = { choice: 'build_second', secondDay, safety: 'clear', repeatable: true, results: comfortableWeek(before) }
  const request = save(check, seed.revision, reviewDate)
  if (route === 'firstBaseWeek') {
    await expect(execute({ ...request, mutation: { ...request.mutation, version: BASE_WEEK_CHECK_VERSION } }))
      .rejects.toMatchObject({ code: 'invalid-argument' })
  }
  await expect(execute(save({ ...check, secondDay: 'wednesday' }, seed.revision, reviewDate))).rejects.toMatchObject({ code: 'invalid-argument' })
  expect((await execute(load)).plan).toEqual(seed)

  const [accepted, retry] = await Promise.all([execute(request), execute(request)])
  expect(retry.plan).toEqual(accepted.plan)
  const reopened = (await execute(load)).plan
  expect(reopened).toEqual(accepted.plan)
  expect(reopened?.revision).toBe(seed.revision + 1)
  expect(reopened?.baseReviews).toEqual([...direct.baseReviews!, { version: BASE_SECOND_DAY_VERSION, reviewDate, action: check }])
  const next = savedBaseBlock(direct.week, reopened!)!.week
  expect(next.totalMinutes).toBe(72)
  expect(next.mode).toEqual(direct.week.mode)
  expect(next.workouts.map(run => run.minutes)).toEqual(secondDay === 'monday' ? [22, 30, 20] : [20, 30, 22])
  await expect(execute({ ...request, requestId: randomUUID() })).rejects.toMatchObject({ code: 'aborted' })

  const nextReviewDate = next.workouts[2].date
  const missedNewOuting = route === 'returnWeek'
  const followUp: BaseWeekCheckAction = {
    choice: missedNewOuting ? 'ease_second' : 'repeat', safety: 'clear', repeatable: true,
    results: next.workouts.map(({ date, day }) => ({
      date, outcome: missedNewOuting && day === secondDay ? 'travel_miss' : 'comfortable',
    })),
  }
  await execute(save(followUp, reopened!.revision, nextReviewDate), nextReviewDate)
  const checked = (await execute(load, nextReviewDate)).plan!
  expect(checked.baseReviews?.at(-1)).toEqual({ version: BASE_SECOND_DAY_VERSION, reviewDate: nextReviewDate, action: followUp })
  expect(savedBaseBlock(direct.week, checked)?.week.totalMinutes).toBe(missedNewOuting ? 70 : 72)
  expect(checked.followUp).toEqual(direct.followUp)
})

it('saves the 30-minute goal and restores the previous comfortable second-day duration after a hard outing', async () => {
  const legacy = legacyMilestone()
  const before = savedBaseBlock(legacy.week, legacy)!.week
  const secondDay = 'monday'
  const direct = acceptedFirstBaseWeekCheck(legacy, {
    choice: 'build_second', secondDay, safety: 'clear', repeatable: true, results: comfortableWeek(before),
  }, before.workouts[2].date)
  const { before: heldWeek, save, execute, load } = await seededRehearsal('firstBaseWeek', direct)
  const optIn: BaseWeekCheckAction = {
    choice: 'build_second_toward_30', safety: 'clear', repeatable: true, results: comfortableWeek(heldWeek),
  }
  const goalReview = heldWeek.workouts[2].date
  await execute(save(optIn, direct.revision, goalReview), goalReview)
  const withGoal = (await execute(load, goalReview)).plan!
  expect(withGoal.baseReviews?.at(-1)).toEqual({ version: BASE_SECOND_DAY_VERSION, reviewDate: goalReview, action: optIn })
  const state = savedBaseBlock(direct.week, withGoal)!
  expect(state.secondDayTargetMinutes).toBe(30)
  const at24 = state.week
  expect(at24.workouts.map(run => run.minutes)).toEqual([24, 30, 20])

  const hardDay: BaseWeekCheckAction = {
    choice: 'ease_second', safety: 'clear', repeatable: true,
    results: at24.workouts.map(({ date, day }) => ({ date, outcome: day === secondDay ? 'difficult' : 'comfortable' })),
  }
  const hardDayReview = at24.workouts[2].date
  await execute(save(hardDay, withGoal.revision, hardDayReview), hardDayReview)
  const afterHardDay = (await execute(load, hardDayReview)).plan!
  expect(afterHardDay.baseReviews?.at(-1)?.action).toEqual(hardDay)
  const recovered = savedBaseBlock(direct.week, afterHardDay)!
  expect(recovered.secondDayTargetMinutes).toBe(30)
  expect(recovered.week.workouts.map(run => run.minutes)).toEqual([22, 30, 20])
})

// The final schedule calls for 30 on Monday. The most recent report is still for 28.
function firstScheduledThirty() {
  let plan = legacyMilestone()
  for (const choice of ['build_second', 'build_second_toward_30', 'build_second_toward_30',
    'repeat', 'build_second_toward_30', 'build_second_toward_30'] as const) {
    const week = savedBaseBlock(plan.week, plan)!.week
    plan = acceptedFirstBaseWeekCheck(plan, {
      choice, ...(choice === 'build_second' ? { secondDay: 'monday' } as const : {}),
      safety: 'clear', repeatable: true, results: comfortableWeek(week),
    }, week.workouts[2].date)
  }
  return plan
}

it.each([
  ['firstBaseWeek', 'build_bridge_easy', [30, 30, 22]],
  ['returnWeek', 'build_bridge_long', [30, 32, 20]],
] as const)('keeps the confirmed three-day bridge choice and dates on %s', async (route, choice, expectedMinutes) => {
  const { direct, seed, before, reviewDate, execute, save, load } = await seededRehearsal(route, firstScheduledThirty())
  expect(before.workouts.map(run => run.minutes)).toEqual([30, 30, 20])
  const check: BaseWeekCheckAction = { choice, safety: 'clear', repeatable: true, results: comfortableWeek(before) }
  const incomplete: BaseWeekCheckAction = {
    ...check, results: check.results.map((result, i) => i === 0 ? { ...result, outcome: 'partial' } : result),
  }
  await expect(execute(save(incomplete, seed.revision, reviewDate))).rejects.toMatchObject({ code: 'invalid-argument' })
  expect((await execute(load)).plan).toEqual(seed)

  const request = save(check, seed.revision, reviewDate)
  const [accepted, retry] = await Promise.all([execute(request), execute(request)])
  expect(accepted.plan).toEqual(retry.plan)
  const reopened = (await execute(load)).plan!
  expect(reopened.revision).toBe(seed.revision + 1)
  expect(reopened.followUp).toEqual(seed.followUp)
  expect(reopened.baseReviews).toEqual([...seed.baseReviews!, { version: BASE_COMPLETION_BRIDGE_VERSION, reviewDate, action: check }])
  const next = savedBaseBlock(direct.week, reopened)!.week
  expect(next.mode).toEqual(before.mode)
  expect(next.workouts.map(run => run.minutes)).toEqual(expectedMinutes)
  expect(next.totalMinutes).toBe(expectedMinutes.reduce((total, minutes) => total + minutes, 0))
  await expect(execute(save({ ...check, choice: 'repeat' }, seed.revision, reviewDate))).rejects.toMatchObject({ code: 'aborted' })
  expect((await execute(load)).plan).toEqual(reopened)

  const nextReview = next.workouts[2].date
  const followUp: BaseWeekCheckAction = {
    ...check, choice: choice === 'build_bridge_long' ? 'return_bridge_familiar' : 'repeat', results: comfortableWeek(next),
  }
  const acceptedFollowUp = (await execute(save(followUp, reopened.revision, nextReview), nextReview)).plan
  const reopenedFollowUp = (await execute(load, nextReview)).plan!
  expect(reopenedFollowUp).toEqual(acceptedFollowUp)
  expect(reopenedFollowUp.baseReviews?.at(-1)).toMatchObject({ version: BASE_COMPLETION_BRIDGE_VERSION, action: followUp })
  const following = savedBaseBlock(direct.week, reopenedFollowUp)!.week
  if (choice === 'build_bridge_easy') {
    expect(following.workouts.map(run => run.minutes)).toEqual(expectedMinutes)
  } else {
    expect(following.workouts.map(run => run.minutes)).toEqual([30, 30, 20])
    const longerTurn = following.workouts[2].date
    const growAgain: BaseWeekCheckAction = { ...check, results: comfortableWeek(following) }
    await execute(save(growAgain, reopenedFollowUp.revision, longerTurn), longerTurn)
    const reopenedLonger = (await execute(load, longerTurn)).plan!
    expect(savedBaseBlock(direct.week, reopenedLonger)!.week.workouts.map(run => run.minutes)).toEqual([30, 34, 20])
  }
})

it.each(['difficult', 'travel_miss'] as const)('preserves the lighter slot on reload after a %s longer outing', async outcome => {
  const { direct, seed, before, reviewDate, execute, save, load } = await seededRehearsal('returnWeek', firstScheduledThirty())
  const grow: BaseWeekCheckAction = { choice: 'build_bridge_long', safety: 'clear', repeatable: true, results: comfortableWeek(before) }
  const built = (await execute(save(grow, seed.revision, reviewDate))).plan!
  const at32 = savedBaseBlock(direct.week, built)!.week
  const checkIn = at32.workouts[2].date
  const lighter: BaseWeekCheckAction = {
    ...grow, choice: 'return_bridge_familiar',
    results: at32.workouts.map(run => ({ date: run.date, outcome: run.longer ? outcome : 'comfortable' })),
  }
  await execute(save(lighter, built.revision, checkIn), checkIn)
  const after32 = (await execute(load, checkIn)).plan!
  expect(after32.baseReviews?.at(-1)?.action.results).toEqual(lighter.results)
  const at30 = savedBaseBlock(direct.week, after32)!.week
  expect(at30.workouts.map(run => run.minutes)).toEqual([30, 30, 20])

  const afterLighter = at30.workouts[2].date
  const nextLong: BaseWeekCheckAction = { ...grow, choice: 'repeat_bridge_long', results: comfortableWeek(at30) }
  await expect(execute(save({ ...nextLong, choice: 'build_bridge_long' }, after32.revision, afterLighter), afterLighter))
    .rejects.toMatchObject({ code: 'invalid-argument' })
  await execute(save(nextLong, after32.revision, afterLighter), afterLighter)
  const reopened = (await execute(load, afterLighter)).plan!
  expect(savedBaseBlock(direct.week, reopened)!.week.workouts.map(run => run.minutes)).toEqual([30, 30, 20])
})
