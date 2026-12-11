import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Firestore } from 'firebase-admin/firestore'
import { betaIosRegistration, executeTestFlightRunnerWeek } from './testFlightRunnerWeek.js'
import { executeTwoDayFoundation } from './twoDayFoundation.js'
import { executeLearnToRun } from './learnToRun.js'
import { executeFirstBaseWeek } from './firstBaseWeek.js'
import { executeFiveDayAccountWeek } from './fiveDayAccountWeek.js'
import { executeFiveDayWeekEvidence } from './fiveDayWeekEvidence.js'
import { executeFiveDayNextWeek } from './fiveDayNextWeek.js'

vi.mock('./twoDayFoundation.js', () => ({ executeTwoDayFoundation: vi.fn() }))
vi.mock('./learnToRun.js', () => ({ executeLearnToRun: vi.fn() }))
vi.mock('./firstBaseWeek.js', () => ({ executeFirstBaseWeek: vi.fn() }))
vi.mock('./fiveDayAccountWeek.js', () => ({ executeFiveDayAccountWeek: vi.fn() }))
vi.mock('./fiveDayWeekEvidence.js', () => ({ executeFiveDayWeekEvidence: vi.fn() }))
vi.mock('./fiveDayNextWeek.js', () => ({ executeFiveDayNextWeek: vi.fn() }))

describe('paired TestFlight access', () => {
  const ownerId = 'beta-959-beginner'
  const project = 'marathonerapp-beta'
  const request = { expectedOwnerId: ownerId, action: 'load' }
  const call = { database: {} as Firestore, ownerId, enabled: true, appVerified: true, data: { operation: 'firstRuns', request } }
  const eligible = vi.fn(async () => true)
  beforeEach(() => vi.clearAllMocks())

  it.each(['other-approved-runner', '', null])('denies other identities before reading any data', async uid => {
    await expect(executeTestFlightRunnerWeek({ ...call, ownerId: uid }, project, betaIosRegistration, true, eligible)).rejects.toMatchObject({ code: 'permission-denied' })
    expect(eligible).not.toHaveBeenCalled()
  })
  it.each([[project, 'web', true], ['development', betaIosRegistration, true], [project, betaIosRegistration, false]] as const)(
    'checks the environment, attestation and verified email', async (projectId, appId, verified) => {
      await expect(executeTestFlightRunnerWeek(call, projectId, appId, verified, eligible)).rejects.toMatchObject({ code: 'permission-denied' })
    })
  it('checks consent and membership and rejects an owner switch', async () => {
    await expect(executeTestFlightRunnerWeek(call, project, betaIosRegistration, true, async () => false)).rejects.toMatchObject({ code: 'permission-denied' })
    await expect(executeTestFlightRunnerWeek({ ...call, ownerId: 'beta-959-established' }, project, betaIosRegistration, true, eligible)).rejects.toMatchObject({ code: 'invalid-argument' })
    expect(executeLearnToRun).not.toHaveBeenCalled()
  })
  it('opens the personal two-day calendar only for the dedicated tester', async () => {
    const uid = 'beta-967-two-day'
    const envelope = { action: 'load', expectedOwnerId: uid }
    const twoDay = { ...call, ownerId: uid, data: { operation: 'twoDay', request: envelope } }
    await executeTestFlightRunnerWeek(twoDay, project, betaIosRegistration, true, eligible)
    expect(eligible).toHaveBeenCalledWith('plan')
    expect(executeTwoDayFoundation).toHaveBeenCalledWith({ ...twoDay, data: { ...envelope, trainingWeek: true } })
    await expect(executeTestFlightRunnerWeek({ ...twoDay, data: { operation: 'fiveDay', request: envelope } }, project, betaIosRegistration, true, eligible)).rejects.toMatchObject({ code: 'permission-denied' })
    for (const id of [ownerId, 'beta-959-established', 'other-approved-runner']) {
      await expect(executeTestFlightRunnerWeek({ ...call, ownerId: id, data: { operation: 'twoDay', request: { ...envelope, expectedOwnerId: id } } }, project, betaIosRegistration, true, eligible)).rejects.toMatchObject({ code: 'permission-denied' })
    }
    expect(executeTwoDayFoundation).toHaveBeenCalledTimes(1)
  })
  it('requires adaptation access to accept a two-day check-in', async () => {
    const uid = 'beta-967-two-day'
    const denied = vi.fn(async () => false)
    const envelope = { action: 'save', expectedOwnerId: uid, mutation: { action: { kind: 'check' } } }
    await expect(executeTestFlightRunnerWeek({ ...call, ownerId: uid, data: { operation: 'twoDay', request: envelope } }, project, betaIosRegistration, true, denied)).rejects.toMatchObject({ code: 'permission-denied' })
    expect(denied).toHaveBeenCalledWith('adaptation')
    expect(executeTwoDayFoundation).not.toHaveBeenCalled()
  })
  it.each([
    ['firstRuns', executeLearnToRun], ['base', executeFirstBaseWeek], ['fiveDay', executeFiveDayAccountWeek],
    ['weeklyCheck', executeFiveDayWeekEvidence], ['nextWeek', executeFiveDayNextWeek],
  ] as const)('routes %s to the signed-in runner’s personal calendar', async (operation, execute) => {
    for (const uid of [ownerId, 'beta-959-established']) {
      const envelope = { ...request, expectedOwnerId: uid }
      await executeTestFlightRunnerWeek({ ...call, ownerId: uid, data: { operation, request: envelope } }, project, betaIosRegistration, true, eligible)
      expect(execute).toHaveBeenCalledWith(expect.objectContaining({ ownerId: uid, data: operation === 'firstRuns' ? envelope : { ...envelope, trainingWeek: true } }))
    }
  })
})
