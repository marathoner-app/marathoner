import { describe, expect, it } from 'vitest'
import type { Firestore } from 'firebase-admin/firestore'
import { executeFourDayAccountPlan } from './fourDayAccountPlan.js'
import { accountPlanStorageEnabled } from './rehearsalPlanStore.js'

describe('four-day account plan activation', () => {
  it.each([
    ['marathoner-d9bf9', false, false, false, false],
    ['marathoner-d9bf9', false, false, true, true],
    ['marathonerapp-beta', false, false, true, false],
    ['demo-marathoner', true, true, false, true],
    ['marathoner-d9bf9', true, false, true, false],
    ['marathonerapp-beta', true, true, true, false],
  ] as const)(
    'handles project %s, functions emulator %s, Firestore emulator %s, opt-in %s',
    (projectId, functionsEmulator, firestoreEmulator, optedIn, expected) => {
      expect(
        accountPlanStorageEnabled({ projectId, functionsEmulator, firestoreEmulator, optedIn }),
      ).toBe(expected)
    },
  )

  it.each([
    { ownerId: null, appVerified: true, enabled: true, code: 'unauthenticated' },
    { ownerId: 'runner', appVerified: false, enabled: true, code: 'permission-denied' },
    { ownerId: 'runner', appVerified: true, enabled: false, code: 'permission-denied' },
  ])('checks the caller before storage access', async ({ code, ...caller }) => {
    await expect(
      executeFourDayAccountPlan({
        ...caller,
        database: {} as Firestore,
        data: { action: 'load', expectedOwnerId: 'runner' },
      }),
    ).rejects.toMatchObject({ code })
  })
})
