import type { Firestore } from 'firebase-admin/firestore'
import { describe, expect, it, vi } from 'vitest'
import { executeFiveDayNextWeek } from './fiveDayNextWeek.js'
import { decodeSavedFiveDayFeedback, executeFiveDayWednesdayEvidence, executeFiveDayWeekEvidence } from './fiveDayWeekEvidence.js'

describe.each([executeFiveDayWeekEvidence, executeFiveDayWednesdayEvidence, executeFiveDayNextWeek])('five-day account evidence gate', execute => {
  it.each([
    { ownerId: null, appVerified: true, enabled: true, code: 'unauthenticated' },
    { ownerId: 'owner', appVerified: false, enabled: true, code: 'permission-denied' },
    { ownerId: 'owner', appVerified: true, enabled: false, code: 'permission-denied' },
    { ownerId: 'another', appVerified: true, enabled: true, code: 'permission-denied' },
  ])('rejects an unavailable or foreign request before opening a Firestore path', async ({ code, ...caller }) => {
    const collection = vi.fn()
    await expect(execute({
      ...caller,
      database: { collection } as unknown as Firestore,
      data: { action: 'load', expectedOwnerId: 'owner' },
    })).rejects.toMatchObject({ code })
    expect(collection).not.toHaveBeenCalled()
  })
})

describe('restoring stored five-day feedback', () => {
  const weekStart = '2027-01-11'
  const old = { version: 'five-day-wednesday-feedback@1', weekStart, revision: 3 }
  const hard = { weekStart, resolution: { kind: 'confirmed', runId: 'track-run' }, effort: 'unusually_hard', recovery: null }

  it('retains the original date, run, recovery and revision of a Wednesday report', () => {
    expect(decodeSavedFiveDayFeedback({ ...old, report: hard })).toEqual({ weekStart, revision: 3, reports: { '2027-01-13': hard } })
    expect(decodeSavedFiveDayFeedback({ ...old, report: null }).reports).toEqual({})
    expect(() => decodeSavedFiveDayFeedback({ ...old, report: { ...hard, weekStart: '2027-01-18' } })).toThrow()
  })

  it('only restores dated reports belonging to that accepted week', () => {
    const record = { weekStart, revision: 4, version: 'five-day-week-feedback@2' }
    const reports = { '2027-01-13': hard }
    expect(decodeSavedFiveDayFeedback({ ...record, reports })).toEqual({ weekStart, revision: 4, reports })
    expect(() => decodeSavedFiveDayFeedback({ ...record, reports: { '2027-01-20': hard } })).toThrow()
    expect(() => decodeSavedFiveDayFeedback({ ...record, reports, version: 'unsupported' })).toThrow()
  })
})
