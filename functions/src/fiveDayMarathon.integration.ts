import { randomUUID } from 'node:crypto'
import { deleteApp, initializeApp } from 'firebase-admin/app'
import { getFirestore, Timestamp } from 'firebase-admin/firestore'
import { afterAll, beforeAll, expect, it } from 'vitest'
import { createDateOnly, createIanaTimeZone, createUtcDateTime } from '../../src/domain/training/dates.js'
import { developmentWeekPlanIds as ids, developmentWeekWorkoutId } from '../../src/domain/training/developmentWeekIds.js'
import { createCompletedRunId, createUserId, type TrainingPlanId } from '../../src/domain/training/identifiers.js'
import { addDays, weekdays } from '../../src/domain/training/rehearsalWeekCalendar.js'
import { createDurationSeconds, milesToMeters } from '../../src/domain/training/units.js'
import { completedRunAdminDocument } from './firestoreCompletedRunDocuments.js'
import { initialFiveDayNextWeekAnswers } from '../../src/domain/training/fiveDayNextWeek.js'
import { createFiveDayNextWeekClient } from '../../src/services/fiveDayNextWeekClient.js'
import { createFiveDayWeekEvidenceClient } from '../../src/services/fiveDayWeekEvidenceClient.js'
import { executeFiveDayNextWeek } from './fiveDayNextWeek.js'
import { executeFiveDayWeekEvidence } from './fiveDayWeekEvidence.js'
import { executeFiveDayAccountWeek } from './fiveDayAccountWeek.js'
import { executeFiveDayMarathon } from './fiveDayMarathon.js'

const admin = initializeApp({ projectId: 'demo-marathoner' }, 'five-day-marathon')
const database = getFirestore(admin)
beforeAll(() => {
  if (!/^127\.0\.0\.1:\d+$/.test(process.env.FIRESTORE_EMULATOR_HOST ?? '')) throw new Error('Use the local emulator.')
})
afterAll(() => deleteApp(admin))
const date = (n: number) => addDays(createDateOnly('2026-01-05'), n)
const comparison = { weekly: 30, easy: 6, long: 12, weeklyLongRun: true, raceAvailable: true,
  raceDate: date(146), spacing: true, pace: 10, limits: {}, unavailable: [] }

async function setup() {
  const ownerId = createUserId(randomUUID())
  const owner = database.doc('users/' + ownerId)
  const call = (offset: number, data: object) => ({
    database, ownerId, enabled: true, appVerified: true, now: () => new Date(date(offset) + 'T18:00:00Z'),
    data: { expectedOwnerId: ownerId, trainingWeek: true, ...data },
  })
  const load = (offset: number) => executeFiveDayMarathon(call(offset, { action: 'load' }))
  const save = (offset: number, expectedRevision: number, mutation: object) =>
    call(offset, { action: 'save', expectedRevision, requestId: randomUUID(), mutation })
  await database.doc('betaMemberships/' + ownerId).set({ schemaVersion: 1, userId: ownerId, status: 'approved',
    approvedAt: Timestamp.now(), approvedBy: 'emulator' })
  await owner.set({ userId: ownerId, timeZone: 'UTC', experienceLevel: 'consistent',
    currentWeeklyDistanceMeters: milesToMeters(30), currentRunningFrequencyDaysPerWeek: 7,
    longestRecentRunDistanceMeters: milesToMeters(16), preferredLongRunDay: 'sunday', availableTrainingDays: weekdays })
  await executeFiveDayAccountWeek(save(0, 0, { kind: 'startTraining', reviewedWeekStart: date(0),
    weeklyMiles: 30, elapsedMinutesPerMile: 10 }))
  const plans = owner.collection('plans')
  const base = plans.doc(ids.fiveDay)
  const race = plans.doc(ids.fiveDayMarathon)
  const workouts = race.collection('workouts')
  async function log(planId: TrainingPlanId, offset: number, miles: number) {
    const startedAt = createUtcDateTime(date(offset) + 'T12:00:00Z')
    const plannedWorkoutId = developmentWeekWorkoutId(date(offset))
    const id = createCompletedRunId('run-' + offset)
    const ref = owner.collection('runs').doc(id)
    await ref.set(completedRunAdminDocument({ id, userId: ownerId, startedAt, timeZone: createIanaTimeZone('UTC'),
      createdAt: startedAt, updatedAt: startedAt, unusualPain: false,
      ...(offset === 0 ? {} : { plannedWorkoutPlanId: planId, plannedWorkoutId }),
      distance: milesToMeters(miles), duration: createDurationSeconds(miles * 600) }))
    return ref
  }
  const baseRuns = await Promise.all([1, 2, 3, 5, 6].map((d, i) => log(ids.fiveDay, d, [6, 4, 6, 5, 9][i])))
  const accept = async () => save(6, 0, { kind: 'accept', comfortable: true, comparison, digest: (await load(6)).facts!.digest })
  return { call, owner, load, save, log, base, race, workouts, baseRuns, accept }
}

it('rechecks the actual personal week and profile, keeping practice, stale decisions and prior links separate', async () => {
  const { call, owner, load, log, base, race, workouts, baseRuns, accept } = await setup()
  await expect(executeFiveDayMarathon(call(6, { action: 'load', trainingWeek: undefined }))).rejects.toThrow()
  await expect(executeFiveDayMarathon(call(6, { action: 'load', expectedOwnerId: randomUUID() }))).rejects.toThrow()
  expect((await load(6)).facts).toMatchObject({ completed: 5, optionalMiles: 0, blocked: null })
  const original = await accept()
  const prior = (await baseRuns[0].get()).data()
  await log(ids.fiveDay, 0, 2)
  await expect(executeFiveDayMarathon(original)).rejects.toThrow(/changed/)
  expect((await load(6)).facts!.optionalMiles).toBeCloseTo(2)
  await baseRuns[0].update({ unusualPain: true })
  await expect(executeFiveDayMarathon(await accept())).rejects.toThrow(/symptoms/)
  await baseRuns[0].update({ unusualPain: false })
  await owner.update({ longestRecentRunDistanceMeters: milesToMeters(9) })
  await expect(executeFiveDayMarathon(await accept())).rejects.toThrow(/12-mile/)
  await owner.update({ longestRecentRunDistanceMeters: milesToMeters(16) })
  expect((await race.get()).exists).toBe(false)
  expect((await base.get()).get('status')).toBe('active')
  const approval = await accept()
  const result = await executeFiveDayMarathon(approval)
  expect(await executeFiveDayMarathon(approval)).toEqual(result)
  expect((await load(7)).plan).toEqual(result.plan)
  expect((await base.get()).get('status')).toBe('archived')
  expect((await race.get()).get('status')).toBe('active')
  expect((await workouts.get()).size).toBe(100)
  expect((await baseRuns[0].get()).data()).toEqual(prior)
  expect((await base.collection('workouts').get()).size).toBe(5)
})

it('saves a report without editing workouts and only changes a still-planned Tuesday after separate consent', async () => {
  const { load, log, save, workouts, accept } = await setup()
  await executeFiveDayMarathon(await accept())
  await Promise.all([8, 9, 10, 12, 13].map((d, i) => log(ids.fiveDayMarathon, d, [4, 2, 6, 6, 12][i])))
  const snapshot = async () => (await workouts.get()).docs.map(doc => doc.data())
  const before = await snapshot()
  const { facts } = await load(13)
  expect(facts).toMatchObject({ completed: 5, blocked: null })
  const digest = facts!.digest
  const report = save(13, 1, { kind: 'report', week: 1, feel: 'comfortable', repeatable: true, digest })
  const result = await executeFiveDayMarathon(report)
  expect(await executeFiveDayMarathon(report)).toEqual(result)
  expect(await snapshot()).toEqual(before)
  const choice = save(13, 2, { kind: 'choice', pickups: true, digest })
  const tuesday = workouts.doc(developmentWeekWorkoutId(date(15)))
  await tuesday.update({ status: 'completed' })
  await expect(executeFiveDayMarathon(choice)).rejects.toThrow(/Tuesday/)
  expect((await tuesday.get()).get('status')).toBe('completed')
  await tuesday.update({ status: 'planned' })
  const saved = await executeFiveDayMarathon(choice)
  expect(await executeFiveDayMarathon(choice)).toEqual(saved)
  expect((await tuesday.get()).data()).toMatchObject({ purpose: 'intervals', targetDistanceMeters: milesToMeters(4) })
  expect((await snapshot()).slice(0, 5)).toEqual(before.slice(0, 5))
  expect((await snapshot()).slice(6)).toEqual(before.slice(6))
  expect((await load(20)).facts!.start).toBe(date(14))
})

it('uses the accepted repeat week, even when an earlier base week would qualify', async () => {
  const { owner, call, load, save, log, base, race } = await setup()
  const currentOwner = () => owner.id
  const feedback = createFiveDayWeekEvidenceClient(owner.id, {
    currentOwner, call: request => executeFiveDayWeekEvidence(call(6, request)),
  })
  const next = createFiveDayNextWeekClient(owner.id, {
    currentOwner, call: request => executeFiveDayNextWeek(call(6, request)),
  })
  const evidence = await feedback.load()
  const answers = { ...initialFiveDayNextWeekAnswers, weekFeel: 'comfortable' as const, wouldRepeat: true }
  await next.save(evidence!, answers, 'repeat', randomUUID())
  expect((await next.load())?.week.totalMiles).toBe(30)
  const compare = async () => save(13, 0, { kind: 'accept', comfortable: true, comparison: { ...comparison, raceDate: date(153) },
    digest: (await load(13)).facts!.digest })
  await expect(executeFiveDayMarathon(await compare())).rejects.toThrow(/five prescribed/)
  await Promise.all([8, 9, 10, 12, 13].map((d, i) => log(ids.fiveDay, d, [6, 4, 6, 5, 9][i])))
  await executeFiveDayMarathon(await compare())
  expect((await race.get()).get('startDate')).toBe(date(14))
  expect((await base.collection('workouts').get()).size).toBe(10)
})

it('protects an accepted date change from concurrent edits, hidden links and late arrivals', async () => {
  const { load, save, log, workouts, accept } = await setup()
  await executeFiveDayMarathon(await accept())
  const digest = (await load(7)).facts!.digest
  const move = save(7, 1, { kind: 'date', digest, change: { kind: 'move', date: date(17), to: date(18), confirmed: true } })
  const skip = save(7, 1, { kind: 'date', digest, change: { kind: 'skip', date: date(17) } })
  const thursday = workouts.doc(developmentWeekWorkoutId(date(17)))
  const neighbor = workouts.doc(developmentWeekWorkoutId(date(19)))
  await neighbor.update({ scheduledDate: date(18) })
  await expect(executeFiveDayMarathon(move)).rejects.toThrow(/changed/)
  await neighbor.update({ scheduledDate: date(19) })
  const late = await log(ids.fiveDayMarathon, 18, 6)
  await expect(executeFiveDayMarathon(move)).rejects.toThrow(/already recorded/)
  await late.update({ startedAt: Timestamp.fromDate(new Date(date(24) + 'T12:00:00Z')), plannedWorkoutId: thursday.id })
  await expect(executeFiveDayMarathon(move)).rejects.toThrow(/already recorded/)
  await late.delete()
  const saves = await Promise.allSettled([executeFiveDayMarathon(move), executeFiveDayMarathon(skip)])
  expect(saves.filter(result => result.status === 'fulfilled')).toHaveLength(1)
  const moved = saves[0].status === 'fulfilled'
  const replay = await executeFiveDayMarathon(moved ? move : skip)
  expect(replay.plan?.revision).toBe(2)
  expect((await load(7)).plan).toEqual(replay.plan)
  expect((await thursday.get()).data()).toMatchObject(moved ? { scheduledDate: date(18), status: 'planned' }
    : { scheduledDate: date(17), status: 'skipped' })
  expect((await workouts.get()).size).toBe(100)
  expect((await workouts.doc(developmentWeekWorkoutId(date(24))).get()).get('scheduledDate')).toBe(date(24))
})

it('uses current linked efforts, requires a separate choice and never overwrites a started week', async () => {
  const { load, save, log, workouts, accept } = await setup()
  await executeFiveDayMarathon(await accept())
  await executeFiveDayMarathon(save(13, 1, { kind: 'report', week: 1, feel: 'hard', repeatable: false, digest: (await load(13)).facts!.digest }))
  const runs = await Promise.all([15, 16, 17, 19, 20].map(async (n, i) => {
    const ref = await log(ids.fiveDayMarathon, n, [4, 2, 6, 6, 12][i])
    await workouts.doc(developmentWeekWorkoutId(date(n))).update({ status: 'completed' })
    return ref
  }))
  const attempt = async () => save(20, 2, { kind: 'report', week: 2, feel: 'hard', repeatable: false,
    digest: (await load(20)).facts!.digest, hold: { version: 1, miles: [4, 2, 6, 6, 12] } })
  await runs[2].update({ perceivedEffort: 'harder_than_expected' })
  await runs[4].update({ perceivedEffort: 'much_harder_than_expected' })
  await expect(executeFiveDayMarathon(await attempt())).rejects.toThrow(/Reopen/)
  await Promise.all([0, 1, 3].map(i => runs[i].update({ perceivedEffort: 'about_right' })))
  expect((await load(20)).facts?.difficultDates).toEqual([date(17), date(20)])
  const duplicate = await log(ids.fiveDayMarathon, 37, 6)
  await duplicate.update({ plannedWorkoutId: developmentWeekWorkoutId(date(17)) })
  expect((await load(20)).facts!.difficultDates).toEqual([])
  await duplicate.delete()
  const original = await attempt()
  await runs[4].update({ perceivedEffort: 'about_right' })
  await expect(executeFiveDayMarathon(original)).rejects.toThrow(/changed/)
  await expect(executeFiveDayMarathon(await attempt())).rejects.toThrow(/Reopen/)
  await runs[4].update({ unusualPain: true, perceivedEffort: 'harder_than_expected' })
  await expect(executeFiveDayMarathon(await attempt())).rejects.toThrow(/Reopen/)
  await runs[4].update({ unusualPain: false })
  const approval = await attempt()
  const wednesday = workouts.doc(developmentWeekWorkoutId(date(23)))
  const sunday = workouts.doc(developmentWeekWorkoutId(date(27)))
  await sunday.update({ status: 'completed' })
  await expect(executeFiveDayMarathon(approval)).rejects.toThrow(/changed/)
  expect((await wednesday.get()).get('targetDistanceMeters')).toBe(milesToMeters(3))
  await sunday.update({ status: 'planned' })
  const saved = await executeFiveDayMarathon(approval)
  expect(await executeFiveDayMarathon(approval)).toEqual(saved)
  expect((await wednesday.get()).get('targetDistanceMeters')).toBe(milesToMeters(2))
  expect((await sunday.get()).get('targetDistanceMeters')).toBe(milesToMeters(12))
  expect((await load(27)).facts!.targets.map(t => t.miles)).toEqual([4, 2, 6, 6, 12])
})

it('counts a planned travel skip separately and keeps the next build after four ordinary efforts', async () => {
  const { load, save, log, workouts, accept } = await setup()
  await executeFiveDayMarathon(await accept())
  await executeFiveDayMarathon(save(13, 1, { kind: 'report', week: 1, feel: 'hard', repeatable: false, digest: (await load(13)).facts!.digest }))
  const travel = save(14, 2, { kind: 'date', digest: (await load(14)).facts!.digest, change: { kind: 'skip', date: date(19) } })
  await executeFiveDayMarathon(travel)
  await Promise.all([15, 16, 17, 20].map(async (n, i) => {
    const ref = await log(ids.fiveDayMarathon, n, [4, 2, 6, 12][i])
    await ref.update({ perceivedEffort: 'about_right' })
    await workouts.doc(developmentWeekWorkoutId(date(n))).update({ status: 'completed' })
  }))
  const { facts } = await load(20)
  expect(facts).toMatchObject({ completed: 4, difficultDates: [], blocked: null })
  expect(facts!.targets).toHaveLength(4)
  expect(facts!.actualMiles).toBeCloseTo(24)
  const report = { kind: 'report', week: 2, feel: 'comfortable', repeatable: true, digest: facts!.digest }
  await expect(executeFiveDayMarathon(save(20, 3, { ...report, feel: 'hard', hold: { version: 1, miles: [4, 2, 6, 6, 12] } }))).rejects.toThrow(/Reopen/)
  await executeFiveDayMarathon(save(20, 3, report))
  expect((await load(21)).facts!.targets.map(t => t.miles)).toEqual([4, 3, 6, 6, 13])
  expect((await workouts.doc(developmentWeekWorkoutId(date(19))).get()).get('status')).toBe('skipped')
})

it.each([5, 2, null])('saves pickup feedback with %s approved repetitions against current linked runs', async count => {
  const { load, save, log, workouts, owner, accept } = await setup()
  await executeFiveDayMarathon(await accept())
  const slot = (n: number) => workouts.doc(developmentWeekWorkoutId(date(n)))
  const complete = (start: number) => Promise.all([1, 2, 3, 5, 6].map(async (offset, i) => {
    const run = await log(ids.fiveDayMarathon, start + offset, [4, 2, 6, 6, 12][i])
    await slot(start + offset).update({ status: 'completed' })
    return run
  }))
  await complete(7)
  const digest = (await load(13)).facts!.digest
  const report = { kind: 'report', week: 1, feel: 'comfortable', repeatable: true, digest }
  await executeFiveDayMarathon(save(13, 1, report))
  await executeFiveDayMarathon(save(13, 2, { kind: 'choice', pickups: true, digest }))
  const runs = await complete(14)
  const feedback = { version: 1, feel: count === 2 ? 'hard' : 'controlled', repeatable: count !== 2 }
  const request = async () => save(20, 3, { ...report, week: 2, digest: (await load(20)).facts!.digest,
    pickup: count ? { ...feedback, approved: count } : feedback })
  const stale = await request()
  await runs[0].update({ perceivedEffort: 'harder_than_expected' })
  expect((await load(20)).facts?.pickupEvidence).toBe('hard_tuesday')
  await expect(executeFiveDayMarathon(stale)).rejects.toThrow(/changed/)
  if (count === 5) {
    await expect(executeFiveDayMarathon(await request())).rejects.toThrow(/pickups/)
    await runs[0].update({ perceivedEffort: 'about_right' })
    await runs[1].update({ unusualPain: true })
    await expect(executeFiveDayMarathon(await request())).rejects.toThrow(/pickups/)
    await runs[1].update({ unusualPain: false })
    const preview = await request()
    const hidden = owner.collection('runs').doc('late-pickup')
    await hidden.set({ plannedWorkoutId: slot(15).id, plannedWorkoutPlanId: ids.fiveDayMarathon })
    await expect(executeFiveDayMarathon(preview)).rejects.toThrow(/pickups/)
    await hidden.delete()
    await slot(27).update({ status: 'completed' })
    await expect(executeFiveDayMarathon(preview)).rejects.toThrow(/changed/)
    expect((await slot(22).get()).get('purpose')).toBe('easy')
    await slot(27).update({ status: 'planned' })
  }
  const snapshot = async () => (await workouts.get()).docs.map(d => d.data())
  const before = await snapshot()
  const approval = await request()
  const result = await executeFiveDayMarathon(approval)
  expect(await executeFiveDayMarathon(approval)).toEqual(result)
  const restored = await load(21)
  expect(restored.plan).toEqual(result.plan)
  expect(restored.plan?.reports[1].pickup).toMatchObject(feedback)
  const after = await snapshot()
  if (!count) {
    expect(after).toEqual(before)
    return
  }
  expect((await slot(22).get()).data()).toMatchObject({ purpose: 'intervals', targetDistanceMeters: milesToMeters(4),
    notes: expect.stringContaining(count + ' × 20 seconds') })
  expect((await slot(23).get()).get('targetDistanceMeters')).toBe(milesToMeters(2))
  expect((await slot(27).get()).get('targetDistanceMeters')).toBe(milesToMeters(12))
  expect(restored.facts?.targets.map(t => t.miles)).toEqual([4, 2, 6, 6, 12])
  const unchanged = (_: unknown, i: number) => ![10, 11, 14].includes(i)
  expect(after.filter(unchanged)).toEqual(before.filter(unchanged))
})

it.each([5, 9])('holds week %s distances through a later introduction and a reviewed follow-up', async week => {
  const { load, save, log, workouts, accept } = await setup()
  await executeFiveDayMarathon(await accept())
  const slot = (n: number) => workouts.doc(developmentWeekWorkoutId(date(n)))
  const report = { kind: 'report', feel: 'comfortable', repeatable: true }
  for (let n = 1; n < week; n++) {
    const end = n * 7 + 6
    const digest = (await load(end)).facts!.digest
    await executeFiveDayMarathon(save(end, n, { ...report, week: n, digest }))
  }
  const miles = week === 5 ? [4, 3, 6, 6, 13] : [5, 3, 7, 5, 15]
  const offsets = [1, 2, 3, 5, 6]
  for (const n of [week, week + 1]) {
    const start = n * 7
    const runs = await Promise.all(offsets.map(async (d, i) => {
      const run = await log(ids.fiveDayMarathon, start + d, miles[i])
      await slot(start + d).update({ status: 'completed' })
      return run
    }))
    const digest = (await load(start + 6)).facts!.digest
    const decision = n === week ? { intro: { version: 1 } }
      : { pickup: { version: 1, feel: 'controlled', repeatable: true, approved: 5 } }
    const request = save(start + 6, n, { ...report, week: n, digest, ...decision })
    await runs[2].update({ unusualPain: true })
    await expect(executeFiveDayMarathon(request)).rejects.toThrow(/changed/)
    await runs[2].update({ unusualPain: false })
    const result = await executeFiveDayMarathon(request)
    expect(await executeFiveDayMarathon(request)).toEqual(result)
    expect((await load(start + 7)).plan).toEqual(result.plan)
    const next = await Promise.all(offsets.map(d => slot(start + 7 + d).get()))
    expect(next.map(doc => doc.get('targetDistanceMeters'))).toEqual(miles.map(m => milesToMeters(m)))
    expect(next[0].data()).toMatchObject({ purpose: 'intervals', notes: expect.stringContaining(n === week ? '4 × 20' : '5 × 20') })
  }
})

it.each(['finished', 'partial', 'missed'] as const)('records a five-day %s without requiring missing weekly reports', async outcome => {
  const { owner, accept, load, save, race, workouts } = await setup()
  await executeFiveDayMarathon(await accept())
  const snapshot = async () => (await workouts.get()).docs.map(doc => doc.data())
  const before = await snapshot()
  const runIds = async () => (await owner.collection('runs').get()).docs.map(doc => doc.id)
  const prior = await runIds()
  const decision = { kind: 'raceResult', raceDate: date(146), outcome, digest: (await load(146)).facts!.digest }
  await expect(executeFiveDayMarathon(save(145, 1, decision))).rejects.toThrow(/race day/)
  await expect(executeFiveDayMarathon(save(146, 1, { ...decision, outcome: 'unknown' }))).rejects.toThrow()
  const request = save(146, 1, decision)
  const result = await executeFiveDayMarathon(request)
  expect(await executeFiveDayMarathon(request)).toEqual(result)
  expect((await load(147)).plan).toMatchObject({ revision: 2, reports: [], raceOutcome: outcome })
  await expect(executeFiveDayMarathon(save(147, 2, { ...decision, outcome: outcome === 'missed' ? 'finished' : 'missed' }))).rejects.toThrow(/closed/)
  expect((await race.get()).get('raceOutcome')).toBe(outcome)
  expect(await snapshot()).toEqual(before)
  expect(await runIds()).toEqual(prior)
})
