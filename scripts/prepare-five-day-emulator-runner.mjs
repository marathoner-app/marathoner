import { randomUUID } from 'node:crypto'
import { pathToFileURL } from 'node:url'
import { deleteApp, initializeApp } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { getFirestore, Timestamp } from 'firebase-admin/firestore'

import { ACTIVATION_CONTROL_PATH, createInitialActivationControl } from './manage-minimum-client-version.mjs'

// Track checks the minimum supported protocol even when every methodology capability is off.
// Add the default only to an empty demo emulator; preserve any existing operator settings.
export async function prepareFiveDayTrackEmulator(store) {
  if (store.projectId !== 'demo-marathoner' || !/^127\.0\.0\.1:\d+$/.test(process.env.FIRESTORE_EMULATOR_HOST ?? '')) {
    throw new Error('Track examples require the local demo Firestore emulator.')
  }
  const ref = store.doc(ACTIVATION_CONTROL_PATH)
  await store.runTransaction(async tx => {
    if (!(await tx.get(ref)).exists) tx.create(ref, createInitialActivationControl(new Date().toISOString()))
  })
}

// Dedicated, disposable demo accounts. Both services must be on loopback.
export async function prepareFiveDayEmulatorRunner(verified = false) {
  if (process.env.FIREBASE_AUTH_EMULATOR_HOST !== '127.0.0.1:9099' ||
      !/^127\.0\.0\.1:\d+$/.test(process.env.FIRESTORE_EMULATOR_HOST ?? '')) {
    throw new Error('Start the local Auth and Firestore emulators and supply their loopback addresses.')
  }
  const runner = randomUUID()
  const app = initializeApp({ projectId: 'demo-marathoner' }, 'prepare-five-day-' + runner)
  try {
    const { uid } = await getAuth(app).createUser({
      emailVerified: verified, email: `five-day-${runner}@example.test`, password: 'local-five-day-practice',
    })
    const store = getFirestore(app)
    await prepareFiveDayTrackEmulator(store)
    await store.doc('betaMemberships/' + uid).set({
      schemaVersion: 1, userId: uid, status: 'approved',
      approvedAt: Timestamp.now(), approvedBy: 'emulator-operator',
    })
    return `/tests/viewport/fiveDayAccountWeek.html?runner=${runner}`
  } finally {
    await deleteApp(app)
  }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  console.log(await prepareFiveDayEmulatorRunner())
}
