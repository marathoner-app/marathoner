import { preparePersonalBase } from '../../tests/fixtures/personalThreeDayBase'
import { developmentWeekPlanIds, developmentWeekWorkoutId } from '../../src/domain/training/developmentWeekIds.js'
import { randomUUID } from 'node:crypto'
import { deleteApp, initializeApp } from 'firebase-admin/app'
import { getFirestore, Timestamp } from 'firebase-admin/firestore'
import { afterAll, beforeAll, expect, it } from 'vitest'
import { readyThreeDayBase } from '../../src/test/threeDayCalendarBase.js'
import { savedBaseBlock } from '../../src/domain/training/baseWeekProgress.js'
import { createDateOnly } from '../../src/domain/training/dates.js'
import { addDays } from '../../src/domain/training/rehearsalWeekCalendar.js'
import { RETURN_WEEK_VERSION } from '../../src/domain/training/returnWeek.js'
import { evaluateThreeDayCalendar, THREE_DAY_CALENDAR_VERSION, type ThreeDayCalendarInput } from '../../src/domain/training/threeDayCalendar.js'
import { applyThreeDayCalendarCheck, earliestThreeDayCalendarStart, type ThreeDaySource } from '../../src/domain/training/threeDayCalendarAccount.js'
import { THREE_DAY_CHECK_VERSION, replayThreeDayTraining, type ThreeDayTrainingAction, type ThreeDayTrainingReport } from '../../src/domain/training/threeDayTrainingCheck.js'
import { executeThreeDayCalendar } from './threeDayCalendar.js'

const admin = initializeApp({ projectId: 'demo-marathoner' }, 'three-day-calendar')
const database = getFirestore(admin)
beforeAll(() => {
  if (!process.env.FIRESTORE_EMULATOR_HOST) throw new Error('This test needs the Firestore emulator.')
})
afterAll(() => deleteApp(admin))

async function fixture(source: ThreeDaySource, missingPair = false, initialSundayMinutes = 20) {
  const ownerId = 'three-day-' + randomUUID()
  const saved = readyThreeDayBase(createDateOnly('2025-09-03'), initialSundayMinutes)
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
    growingDay: 'thursday', longDay: 'sunday', familiarLongMinutes: block.completionBridge!.longCycle!.familiarMinutes, dayLimitsMinutes: {}, cutoffMinutes: 360 }
  const request = { action:'save', expectedOwnerId: ownerId, expectedRevision: 0, requestId: randomUUID(),
    mutation: { version: THREE_DAY_CALENDAR_VERSION, input, sourceRevision: base.revision, source, deviceTimeZone:'UTC' } }
  const load = { action:'load', expectedOwnerId: ownerId }
  const execute = (data: unknown, date = today, utcTime = '20:00:00') => executeThreeDayCalendar({
    database, ownerId, appVerified: true, enabled: true, data, now: () => new Date(date + 'T' + utcTime + 'Z'),
  })
  return { request, input, execute, load, owner, seed, baseRef, raceRef, today }
}

it('restores the exact lighter timer and intervals after approving the marathon schedule', async () => {
  const { execute, load, request } = await fixture('firstBaseWeek', false, 1552 / 60)
  await execute(request)
  const { plan } = await execute(load)
  expect(plan?.mode).toEqual({ kind: 'run_walk', runSeconds: 180, walkSeconds: 60 })
  expect(plan?.input.familiarLongMinutes).toBe(2152 / 60)
  expect(evaluateThreeDayCalendar(plan!.input).weeks[1].workouts[2].minutes).toBe(2152 / 60)
})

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

it.each([['travel_miss', 60, 75], ['travel_miss', 60, 60], ['difficult', 75, 95], ['difficult', 75, 75]] as const)(
  'saves a repeat after %s, a %i-minute follow-up, then a separate %i-minute week 9 choice',
  async (outcome, minutes, weekNineMinutes) => {
  const { execute, request, input, today, baseRef, seed, owner, load } = await fixture('firstBaseWeek')
  const proposed = { ...input, ordinarySwapWeeks: [3] }
  const { weeks } = evaluateThreeDayCalendar(proposed)
  const accepted = await execute({ ...request, mutation: { ...request.mutation, input: proposed } })
  expect(accepted.plan?.revision).toBe(1)
  const send = (action: ThreeDayTrainingAction, expectedRevision: number) => ({
    action: 'save', expectedOwnerId: request.expectedOwnerId, requestId: randomUUID(), expectedRevision,
    mutation: { version: THREE_DAY_CHECK_VERSION, deviceTimeZone: 'UTC', action },
  })
  function report(week: number): ThreeDayTrainingReport {
    return { week, safety: 'clear', results: weeks[week - 1].workouts.map(run => ({
      date: run.date, outcome: week === 3 && run.role === 'long' ? outcome : 'comfortable',
    })) }
  }
  const check = (week: number) => send({kind:'report', report:report(week)}, week)
  await expect(execute(check(1), today)).rejects.toMatchObject({ code: 'invalid-argument' })
  // Sunday in the request's UTC fallback is still Saturday in the runner's saved zone.
  await expect(execute(check(1), weeks[0].workouts[2].date, '01:00:00')).rejects.toMatchObject({ code: 'invalid-argument' })
  for (const week of [1, 2, 3]) {
    const checked = await execute(check(week), weeks[week - 1].workouts[2].date)
    expect(checked.plan!.revision).toBe(week + 1)
  }
  const judged = (await execute(load)).plan!
  expect(judged.trainingChecks).toHaveLength(3)
  const before = replayThreeDayTraining(judged.input, judged.trainingChecks).calendar
  expect(before.weeks).toEqual(weeks)
  const target = weeks[4].workouts.find(run => run.role === 'long')!
  const hard = outcome === 'difficult'
  const reviewedWeek = hard ? 4 : 3
  const when = weeks[reviewedWeek - 1].workouts[2].date
  const action = { kind:'repeat' as const, week:reviewedWeek, targetDate:target.date, minutes:60 }
  if (hard) {
    await expect(execute(send({...action, week:3}, 4), weeks[2].workouts[2].date)).rejects.toMatchObject({ code:'invalid-argument' })
    await execute(send({kind:'report', report:{...report(4), recovered:true}}, 4), when)
  }
  const revision = hard ? 5 : 4
  const beforeRepeat = (await execute(load)).plan!
  await expect(execute(send({...action, minutes:61}, revision), when)).rejects.toMatchObject({ code: 'invalid-argument' })
  await expect(execute(send({...action, targetDate:weeks[3].workouts[2].date}, revision), when)).rejects.toMatchObject({ code: 'invalid-argument' })
  await expect(execute(send(action, revision - 1), when)).rejects.toMatchObject({ code:'aborted' })
  expect((await execute(load)).plan).toEqual(beforeRepeat)
  const repeat = send(action, revision)
  const applied = (await execute(repeat, when)).plan!
  expect((await execute(repeat, target.date)).plan).toEqual(applied)
  await expect(execute({...repeat, mutation:{...repeat.mutation, action:{...action,minutes:62}}}, when))
    .rejects.toMatchObject({code:'already-exists'})
  await expect(execute({...repeat, requestId:randomUUID()}, when)).rejects.toMatchObject({code:'aborted'})
  const reloaded = (await execute(load)).plan!
  expect(reloaded).toEqual(applied)
  expect(reloaded.revision).toBe(revision + 1)
  expect(reloaded.input).toEqual(proposed)
  expect(reloaded.mode).toEqual(accepted.plan!.mode)
  const projection = replayThreeDayTraining(reloaded.input, reloaded.trainingChecks)
  expect(projection.calendar.weeks.filter(week => week.week !== 5)).toEqual(weeks.filter(week => week.week !== 5))
  expect(projection.calendar.weeks[4].workouts.find(run => run.date === target.date)?.minutes).toBe(60)

  // A comfortable approved repeat and a separate lighter-week recovery check justify
  // reviewing week 7. Neither report by itself changes that week's original 115 minutes.
  const followUp = { kind:'resume' as const, week:6, targetDate:weeks[6].workouts[2].date, minutes }
  for (const number of hard ? [5] : [4, 5]) {
    await execute(send({kind:'report', report:report(number)}, number + 1), weeks[number - 1].workouts[2].date)
  }
  const recoveredWeek = weeks[5].workouts[2].date
  await expect(execute(send(followUp, 7), recoveredWeek)).rejects.toMatchObject({code:'invalid-argument'})
  await execute(send({kind:'report', report:{...report(6), recovered:false}}, 7), recoveredWeek)
  await expect(execute(send(followUp, 8), recoveredWeek)).rejects.toMatchObject({code:'invalid-argument'})
  const recovered = (await execute(send({kind:'report', report:{...report(6), recovered:true}}, 8), recoveredWeek)).plan!
  expect(replayThreeDayTraining(proposed, recovered.trainingChecks).calendar.weeks).toEqual(projection.calendar.weeks)
  await expect(execute(send({...followUp, minutes:90}, 9), recoveredWeek)).rejects.toMatchObject({code:'invalid-argument'})
  await expect(execute(send(followUp, 8), recoveredWeek)).rejects.toMatchObject({code:'aborted'})
  const approve = send(followUp, 9)
  const changed = (await execute(approve, recoveredWeek)).plan!
  expect((await execute(approve, followUp.targetDate)).plan).toEqual(changed)
  await expect(execute({...approve, requestId:randomUUID()}, recoveredWeek)).rejects.toMatchObject({code:'aborted'})
  expect((await execute(load)).plan).toEqual(changed)
  expect(changed.revision).toBe(10)
  expect(changed.input).toEqual(proposed)
  const finalWeeks = replayThreeDayTraining(proposed, changed.trainingChecks).calendar.weeks
  expect(finalWeeks.filter(w => w.week !== 7)).toEqual(projection.calendar.weeks.filter(w => w.week !== 7))
  expect(finalWeeks[6].workouts).toEqual(weeks[6].workouts.map(run => run.date === followUp.targetDate ? {...run, minutes} : run))
  // Accepting the new target does not establish that the runner completed it.
  const weekSevenEnd = weeks[6].workouts[2].date
  const weekEightEnd = weeks[7].workouts[2].date
  const ninth = weeks[8]
  const nextLong = ninth.workouts.find(run => run.role === 'long')!
  const remaining = { kind:'remaining' as const, week:8, targetDate:nextLong.date, minutes:weekNineMinutes }
  const weekEight = (recovered: boolean) => ({ kind:'report' as const, report:{ ...report(8), recovered } })
  await expect(execute(send(weekEight(true), 10), weekEightEnd)).rejects.toMatchObject({code:'invalid-argument'})
  await execute(send({kind:'report', report:report(7)}, 10), weekSevenEnd)
  await expect(execute(send(remaining, 11), weekEightEnd)).rejects.toMatchObject({code:'invalid-argument'})
  await execute(send(weekEight(false), 11), weekEightEnd)
  const afterRecovery = (await execute(load)).plan!
  expect(afterRecovery.trainingChecks!.at(-1)?.action).toEqual(weekEight(false))
  expect(replayThreeDayTraining(proposed, afterRecovery.trainingChecks).calendar.weeks).toEqual(finalWeeks)
  await expect(execute(send(remaining, 12), weekEightEnd)).rejects.toMatchObject({code:'invalid-argument'})
  expect((await execute(load)).plan).toEqual(afterRecovery)
  const ready = (await execute(send(weekEight(true), 12), weekEightEnd)).plan!
  expect(replayThreeDayTraining(proposed, ready.trainingChecks).calendar.weeks).toEqual(finalWeeks)
  for (const invalid of [{...remaining, week:7}, {...remaining, minutes:90},
    {...remaining, targetDate:ninth.workouts.find(run => run.role === 'fixed')!.date},
    {...remaining, targetDate:weeks[10].workouts.find(run => run.role === 'long')!.date}]) {
    await expect(execute(send(invalid, 13), weekEightEnd)).rejects.toMatchObject({code:'invalid-argument'})
  }
  await expect(execute(send(remaining, 13), nextLong.date)).rejects.toMatchObject({code:'invalid-argument'})
  await expect(execute(send(remaining, 12), weekEightEnd)).rejects.toMatchObject({code:'aborted'})
  expect((await execute(load)).plan).toEqual(ready)

  const approved = send(remaining, 13)
  const [weekNine, retry] = await Promise.all([execute(approved, weekEightEnd), execute(approved, weekEightEnd)])
  const reopened = (await execute(load)).plan!
  expect(weekNine.plan).toEqual(reopened)
  expect(retry.plan).toEqual(reopened)
  expect((await execute(approved, nextLong.date)).plan).toEqual(reopened)
  await expect(execute({...approved, mutation:{...approved.mutation, action:{...remaining, minutes:90}}}, weekEightEnd))
    .rejects.toMatchObject({code:'already-exists'})
  await expect(execute(send(remaining, reopened.revision), weekEightEnd)).rejects.toMatchObject({code:'invalid-argument'})
  expect(reopened).toEqual({...ready, revision:14, trainingChecks:[...ready.trainingChecks!,
    {version:THREE_DAY_CHECK_VERSION, reviewDate:weekEightEnd, action:remaining}]})
  const savedWeeks = replayThreeDayTraining(reopened.input, reopened.trainingChecks).calendar.weeks
  expect(savedWeeks).toEqual(finalWeeks.map(w => w.week !== ninth.week ? w : {...ninth,
    totalMinutes:ninth.totalMinutes - nextLong.minutes! + weekNineMinutes,
    workouts:ninth.workouts.map(run => run.date === nextLong.date ? {...run, minutes:weekNineMinutes} : run),
  }))
  expect((await owner.get()).get('raceGoal')).toBe('Keep my original goal')
  expect((await baseRef.get()).data()).toEqual(seed)
})

// Continue from saved W9 examples on both account paths with the same
// recovery report and account-loading command used by the app.
it.each(['firstBaseWeek','returnWeek'] as const)('holds or steps one dated long outing at a time through taper from %s', async source => {
  const { execute, request, input, baseRef, seed, owner, raceRef, load } = await fixture(source)
  const proposed = {...input, dayLimitsMinutes: {thursday:50}, ordinarySwapWeeks:[15,17]}
  const { weeks } = evaluateThreeDayCalendar(proposed)
  const end = (n: number) => weeks[n - 1].workouts[2].date
  const longer = (n: number) => weeks[n - 1].workouts.find(run => run.role === 'long')!
  const progressing = source === 'firstBaseWeek'
  const weekSeven = progressing ? 75 : 60
  const weekNine = progressing ? 95 : 60
  function report(n: number, extra: Partial<ThreeDayTrainingReport> = {}): ThreeDayTrainingAction {
    return {kind:'report', report:{ week:n, safety:'clear',
      results:weeks[n - 1].workouts.map(run => ({date:run.date, outcome:'comfortable'})), ...extra }}
  }
  let plan = (await execute({...request, mutation:{...request.mutation, input:proposed}})).plan!
  const seedAction = (action: ThreeDayTrainingAction, n: number) => { plan = applyThreeDayCalendarCheck(plan, action, end(n)) }
  for (const n of [1,2,3]) seedAction(report(n, n === 3 ? {results:weeks[2].workouts.map(run => ({
    date:run.date, outcome:run.role === 'long' ? 'travel_miss' : 'comfortable',
  }))} : {}), n)
  seedAction({kind:'repeat',week:3,targetDate:longer(5).date,minutes:60}, 3)
  for (const n of [4,5,6]) seedAction(report(n,n === 6 ? {recovered:true} : {}), n)
  seedAction({kind:'resume',week:6,targetDate:longer(7).date,minutes:weekSeven}, 6)
  seedAction(report(7), 7)
  seedAction(report(8,{recovered:true}), 8)
  seedAction({kind:'remaining',week:8,targetDate:longer(9).date,minutes:weekNine}, 8)
  const oldVersion = 'three-day-training-check@1' as const
  if (!progressing) plan = {...plan,trainingChecks:plan.trainingChecks!.map(review => ({...review,version:oldVersion}))}
  await raceRef.set({ownerId:request.expectedOwnerId, plan,
    lastReceipt:{revision:plan.revision,digest:'f'.repeat(64),requestId:randomUUID()}})
  const command = (action: ThreeDayTrainingAction) => ({
    action:'save', expectedOwnerId:request.expectedOwnerId, requestId:randomUUID(), expectedRevision:plan.revision,
    mutation:{version:progressing ? THREE_DAY_CHECK_VERSION : oldVersion, deviceTimeZone:'UTC', action},
  })
  let expectedWeeks = replayThreeDayTraining(proposed, plan.trainingChecks).calendar.weeks
  const persist = async (action: ThreeDayTrainingAction, n: number) => {
    const revision = plan.revision
    plan = (await execute(command(action),end(n))).plan!
    expect(plan.revision).toBe(revision + 1)
    expect(plan.trainingChecks!.at(-1)?.version).toBe(THREE_DAY_CHECK_VERSION)
  }
  const reopen = async () => {
    const {plan:restored} = await execute(load)
    expect(restored).toEqual(plan)
    expect(replayThreeDayTraining(restored!.input, restored!.trainingChecks).calendar.weeks).toEqual(expectedWeeks)
  }

  for (const [i, n] of [11,13,15,17].entries()) {
    const day = longer(n)
    const newMinutes = progressing ? [115,135,155,175][i] : 60
    const action = {kind:'remaining' as const,week:n - 1,targetDate:day.date,minutes:newMinutes}
    await persist(report(n - 2),n - 2)
    await persist(report(n - 1),n - 1)
    await expect(execute(command(action),end(n - 1))).rejects.toMatchObject({code:'invalid-argument'})
    await persist(report(n - 1,{recovered:false}),n - 1)
    await expect(execute(command(action),end(n - 1))).rejects.toMatchObject({code:'invalid-argument'})
    await persist(report(n - 1,{recovered:true}),n - 1)
    // Declining to choose leaves the original printed duration in place. Merely
    // reporting comfort and recovery also leaves every date and duration intact.
    await reopen()
    expect(expectedWeeks[n - 1].workouts).toEqual(weeks[n - 1].workouts)

    if (n === 11) {
      expect((await execute(load,end(18))).plan).toEqual(plan)
      expect(expectedWeeks.slice(9)).toEqual(weeks.slice(9))
      await expect(execute(command(action),end(18))).rejects.toMatchObject({code:'invalid-argument'})
      for (const outcome of ['difficult','travel_miss'] as const) {
        await persist(report(9,{results:weeks[8].workouts.map(run => ({
          date:run.date, outcome:run.role === 'long' ? outcome : 'comfortable',
        }))}),10)
        await expect(execute(command({...action,minutes:progressing ? 115 : 75}),end(10)))
          .rejects.toMatchObject({code:'invalid-argument'})
        await expect(execute(command({...action,kind:'repeat',week:9}),end(10)))
          .rejects.toMatchObject({code:'invalid-argument'})
        await reopen()
      }
      await persist(report(9,{safety:'concern'}),10)
      await expect(execute(command(action),end(10))).rejects.toMatchObject({code:'invalid-argument'})
      await reopen()
      await persist(report(9),10)
    }
    await expect(execute(command(action),day.date)).rejects.toMatchObject({code:'invalid-argument'})
    await expect(execute(command({...action,targetDate:weeks[n].workouts[2].date}),end(n - 1)))
      .rejects.toMatchObject({code:'invalid-argument'})
    await expect(execute(command({...action,minutes:day.minutes!}),end(n - 1)))
      .rejects.toMatchObject({code:'invalid-argument'})
    const save = command(action)
    plan = (await execute(save,end(n - 1))).plan!
    expect(plan.trainingChecks!.at(-1)).toMatchObject({version:THREE_DAY_CHECK_VERSION, action})
    expect((await execute(save,end(n))).plan).toEqual(plan)
    await expect(execute({...save,requestId:randomUUID()},end(n - 1))).rejects.toMatchObject({code:'aborted'})
    await expect(execute({...save,mutation:{...save.mutation,action:{...action,minutes:day.minutes!}}},end(n - 1)))
      .rejects.toMatchObject({code:'already-exists'})
    expectedWeeks = expectedWeeks.map(w => w.week !== n ? w : {...w,totalMinutes:w.totalMinutes - day.minutes! + newMinutes,
      workouts:w.workouts.map(run => run.date === day.date ? {...run,minutes:newMinutes} : run),
    })
    await reopen()
  }
  const lastMinutes = progressing ? 175 : 60
  await persist(report(17),17)
  await persist(report(18),18)
  for (const n of [18,19,20]) {
    await expect(execute(command({kind:'remaining',week:17,targetDate:end(n),minutes:lastMinutes}),end(18)))
      .rejects.toMatchObject({code:'invalid-argument'})
  }
  await reopen()
  expect(expectedWeeks.slice(17)).toEqual(weeks.slice(17))
  expect((await owner.get()).get('raceGoal')).toBe('Keep my original goal')
  expect((await baseRef.get()).data()).toEqual(seed)
})

it.each(['trainingReturnWeek', 'trainingFirstBaseWeek'] as const)(
  'publishes and adjusts the personal marathon schedule from %s independently of practice', async source => {
    const { owner, execute, request, load, raceRef } = await fixture('firstBaseWeek')
    const { today, start, race, planId, revision } = await preparePersonalBase(owner, source)
    const base = owner.collection('plans').doc(planId)
    const oldRuns = await base.collection('workouts').get()
    const plan = owner.collection('plans').doc(developmentWeekPlanIds.threeDay)
    const workouts = plan.collection('workouts')
    const state = owner.collection('planState').doc('active')
    const input = { ...request.mutation.input, earliestStartDate: start, raceDate: race }
    const mutation = { ...request.mutation, input, source, sourceRevision: revision }
    const accept = { ...request, trainingWeek: true, mutation }
    for (const change of [
      { source: 'firstBaseWeek' }, { sourceRevision: revision - 1 },
      { input: { ...input, dayLimitsMinutes: { sunday: 180 } } },
      { input: { ...input, raceDate: addDays(race, 14) } },
    ]) await expect(execute({ ...accept, mutation: { ...mutation, ...change } }, today)).rejects.toThrow()
    expect((await base.get()).get('status')).toBe('active')
    expect((await plan.get()).exists).toBe(false)
    const first = await execute(accept, today)
    const retry = await execute(accept, today)
    expect(retry).toEqual(first)
    expect((await execute({ ...load, trainingWeek: true }, today))).toEqual(first)
    expect((await execute(load, today)).plan).toBeNull()
    expect((await raceRef.get()).exists).toBe(false)
    expect((await base.get()).get('status')).toBe('archived')
    expect((await base.collection('workouts').get()).docs.map(doc => doc.data())).toEqual(oldRuns.docs.map(doc => doc.data()))
    expect((await state.get()).data()).toMatchObject({ activePlanId: plan.id, activePlanRevision: 2 })
    expect((await plan.get()).data()).toMatchObject({ status: 'active', startDate: start, targetRaceDate: race })
    const initial = await workouts.get()
    expect(initial.size).toBe(60)
    expect((await workouts.doc(developmentWeekWorkoutId(race)).get()).data()).toMatchObject({ purpose: 'race', targetDistanceMeters: 42195 })
    const weeks = evaluateThreeDayCalendar(input).weeks
    const send = (action: ThreeDayTrainingAction, expectedRevision: number) => ({
      action: 'save', expectedOwnerId: owner.id, requestId: randomUUID(), trainingWeek: true, expectedRevision,
      mutation: { version: THREE_DAY_CHECK_VERSION, deviceTimeZone: 'UTC', action },
    })
    const target = weeks[4].workouts[2].date
    const ref = workouts.doc(developmentWeekWorkoutId(target))
    for (const { week, workouts: dates } of weeks.slice(0, 4)) {
      const report: ThreeDayTrainingReport = { week, safety: 'clear', ...(week === 4 && { recovered: true }),
        results: dates.map(run => ({ date: run.date, outcome: week === 3 && run.role === 'long' ? 'difficult' : 'comfortable' })) }
      await execute(send({ kind: 'report', report }, week), dates[2].date)
      expect((await ref.get()).get('targetDurationSeconds')).toBe(95 * 60)
    }
    const change = send({ kind: 'repeat', week: 4, targetDate: target, minutes: 60 }, 5)
    const when = weeks[3].workouts[2].date
    for (const status of ['completed', 'skipped']) {
      await ref.update({ status })
      await expect(execute(change, when)).rejects.toMatchObject({ code: 'failed-precondition' })
    }
    await ref.update({ status: 'planned' })
    const applied = await execute(change, when)
    expect(await execute(change, when)).toEqual(applied)
    expect((await ref.get()).get('targetDurationSeconds')).toBe(3600)
    expect((await state.get()).get('activePlanRevision')).toBe(3)
    const unchanged = (doc: { id: string }) => doc.id !== ref.id
    expect((await workouts.get()).docs.filter(unchanged).map(doc => doc.data())).toEqual(initial.docs.filter(unchanged).map(doc => doc.data()))

    for (const { week, workouts: dates } of weeks.slice(4, 6)) {
      const report: ThreeDayTrainingReport = { week, safety: 'clear', ...(week === 6 && { recovered: true }),
        results: dates.map(run => ({ date: run.date, outcome: 'comfortable' })) }
      await execute(send({ kind: 'report', report }, week + 1), dates[2].date)
    }
    const weekSeven = weeks[6].workouts[2].date
    const recovered = weeks[5].workouts[2].date
    const resume = (minutes: number) => send({ kind: 'resume', week: 6, targetDate: weekSeven, minutes }, 8)
    await expect(execute(resume(95), recovered)).rejects.toMatchObject({ code: 'invalid-argument' })
    const longer = workouts.doc(developmentWeekWorkoutId(weekSeven))
    expect((await longer.get()).get('targetDurationSeconds')).toBe(115 * 60)
    const chosen = source === 'trainingReturnWeek' ? 75 : 60
    await execute(resume(chosen), recovered)
    expect((await longer.get()).get('targetDurationSeconds')).toBe(chosen * 60)
    expect((await ref.get()).get('targetDurationSeconds')).toBe(3600)
  })

it('keeps the original walk/run link on a one-week move and guards the planned skip against stale saves', async () => {
  const { owner, execute, request, load } = await fixture('firstBaseWeek')
  const source = 'trainingFirstBaseWeek'
  const { today, start, race, revision } = await preparePersonalBase(owner, source)
  const input = { ...request.mutation.input, earliestStartDate: start, raceDate: race }
  const mutation = { ...request.mutation, input, source, sourceRevision: revision }
  await execute({ ...request, trainingWeek: true, mutation }, today)
  const date = (n: number) => addDays(start, n)
  const plan = owner.collection('plans').doc(developmentWeekPlanIds.threeDay)
  const workouts = plan.collection('workouts')
  const slot = (n: number) => workouts.doc(developmentWeekWorkoutId(date(n)))
  const initial = await workouts.get()
  const send = (expectedRevision: number, action: ThreeDayTrainingAction) => ({
    action: 'save', expectedOwnerId: owner.id, requestId: randomUUID(), trainingWeek: true, expectedRevision,
    mutation: { version: THREE_DAY_CHECK_VERSION, deviceTimeZone: 'UTC', action },
  })
  const move = send(1, { kind: 'date', version: 1, change: { kind: 'move', date: date(3), to: date(4), confirmed: true } })
  const skip = send(1, { kind: 'date', version: 1, change: { kind: 'skip', date: date(1) } })
  await slot(6).update({ scheduledDate: date(4) })
  await expect(execute(move, start)).rejects.toMatchObject({ code: 'failed-precondition' })
  await slot(6).update({ scheduledDate: date(6) })
  const late = owner.collection('runs').doc('late-link')
  await late.set({ plannedWorkoutPlanId: plan.id, plannedWorkoutId: slot(3).id })
  await expect(execute(move, start)).rejects.toMatchObject({ code: 'failed-precondition' })
  await late.delete()
  const moved = await execute(move, start)
  expect(await execute(move, start)).toEqual(moved)
  await expect(execute(skip, start)).rejects.toThrow()
  expect((await slot(3).get()).data()).toMatchObject({ scheduledDate: date(4), kind: 'walk_run',
    targetDurationSeconds: 1800, notes: expect.stringContaining('180 seconds') })
  expect((await slot(4).get()).exists).toBe(false)
  await slot(1).update({ status: 'completed' })
  await expect(execute({ ...skip, expectedRevision: 2 }, start)).rejects.toMatchObject({ code: 'failed-precondition' })
  await slot(1).update({ status: 'planned' })
  const approved = await execute({ ...skip, expectedRevision: 2 }, start)
  expect((await slot(1).get()).get('status')).toBe('skipped')
  const restored = await execute({ ...load, trainingWeek: true }, start)
  expect(restored.plan).toEqual(approved.plan)
  const week = replayThreeDayTraining(input, restored.plan!.trainingChecks).calendar.weeks[0]
  expect(week.totalMinutes).toBe(90)
  expect(week.workouts[1].date).toBe(date(4))
  const stable = (doc: { id: string }) => ![slot(3).id, slot(1).id].includes(doc.id)
  expect((await workouts.get()).docs.filter(stable).map(doc => doc.data())).toEqual(initial.docs.filter(stable).map(doc => doc.data()))
  expect((await owner.collection('planState').doc('active').get()).get('activePlanRevision')).toBe(4)
})

it.each(['finished', 'partial', 'missed'] as const)('persists one %s marathon result and leaves the schedule intact', async outcome => {
  const { execute, load, request, input } = await fixture('firstBaseWeek')
  const accepted = await execute(request)
  const week = evaluateThreeDayCalendar(input).weeks[19]
  const race = week.workouts.find(run => run.role === 'race')!
  const report: ThreeDayTrainingReport = { week: 20, safety: 'clear',
    results: week.workouts.map(run => ({ date: run.date, outcome: run === race ? outcome : 'comfortable' })) }
  const command = { action: 'save', expectedOwnerId: request.expectedOwnerId, requestId: randomUUID(), expectedRevision: 1,
    mutation: { version: THREE_DAY_CHECK_VERSION, deviceTimeZone: 'UTC', action: { kind: 'report', report } } }
  await expect(execute(command, addDays(race.date, -1))).rejects.toMatchObject({ code: 'invalid-argument' })
  const saved = await execute(command, race.date)
  expect(await execute(command, race.date)).toEqual(saved)
  const result = await execute(load, race.date)
  expect(result.plan).toMatchObject({ revision: 2, input: accepted.plan!.input, mode: accepted.plan!.mode })
  expect(result.plan?.trainingChecks?.[0].action).toEqual(command.mutation.action)
})

it.each(['finished', 'partial', 'missed'] as const)('publishes one three-day %s without creating a run or editing a workout', async outcome => {
  const { owner, execute, request, load } = await fixture('firstBaseWeek')
  const source = 'trainingFirstBaseWeek'
  const { today, start, race, revision } = await preparePersonalBase(owner, source)
  const input = { ...request.mutation.input, earliestStartDate: start, raceDate: race }
  const mutation = { ...request.mutation, input, source, sourceRevision: revision }
  await execute({ ...request, trainingWeek: true, mutation }, today)
  const plan = owner.collection('plans').doc(developmentWeekPlanIds.threeDay)
  const snapshot = async () => (await plan.collection('workouts').get()).docs.map(doc => doc.data())
  const before = await snapshot()
  const report = (result: typeof outcome, expectedRevision: number) => ({
    action: 'save', trainingWeek: true, expectedOwnerId: owner.id, requestId: randomUUID(), expectedRevision,
    mutation: { version: THREE_DAY_CHECK_VERSION, deviceTimeZone: 'UTC', action: { kind: 'report', report: {
      week: 20, safety: 'clear', results: evaluateThreeDayCalendar(input).weeks[19].workouts.map(run =>
        ({ date: run.date, outcome: run.role === 'race' ? result : 'comfortable' })),
    } } },
  })
  const save = report(outcome, 1)
  await expect(execute(save, addDays(race, -1))).rejects.toThrow()
  const result = await execute(save, race)
  expect(await execute(save, race)).toEqual(result)
  expect(await execute({ ...load, trainingWeek: true }, addDays(race, 1))).toEqual(result)
  await expect(execute(report(outcome === 'missed' ? 'finished' : 'missed', 2), race)).rejects.toThrow()
  expect((await plan.get()).get('raceOutcome')).toBe(outcome)
  expect(await snapshot()).toEqual(before)
  expect((await owner.collection('runs').get()).empty).toBe(true)
})
