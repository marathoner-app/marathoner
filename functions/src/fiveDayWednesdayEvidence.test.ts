import type { Firestore } from 'firebase-admin/firestore'
import { describe, expect, it, vi } from 'vitest'
import { executeFiveDayWednesdayEvidence } from './fiveDayWednesdayEvidence.js'

describe('Wednesday account evidence gate', () => {
  it.each([
    { ownerId: null, appVerified: true, enabled: true, code: 'unauthenticated' },
    { ownerId: 'owner', appVerified: false, enabled: true, code: 'permission-denied' },
    { ownerId: 'owner', appVerified: true, enabled: false, code: 'permission-denied' },
    { ownerId: 'another', appVerified: true, enabled: true, code: 'permission-denied' },
  ])('rejects an unavailable or foreign request before opening a Firestore path', async ({ code, ...caller }) => {
    const collection = vi.fn()
    await expect(executeFiveDayWednesdayEvidence({
      ...caller,
      database: { collection } as unknown as Firestore,
      data: { action: 'load', expectedOwnerId: 'owner' },
    })).rejects.toMatchObject({ code })
    expect(collection).not.toHaveBeenCalled()
  })
})
