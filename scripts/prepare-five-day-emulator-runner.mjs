import { randomUUID } from 'node:crypto'
import { pathToFileURL } from 'node:url'
import { deleteApp, initializeApp } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { getFirestore, Timestamp } from 'firebase-admin/firestore'

// Dedicated, disposable demo accounts. Both services must be on loopback.
export async function prepareFiveDayEmulatorRunner() {
  if (process.env.FIREBASE_AUTH_EMULATOR_HOST !== '127.0.0.1:9099' ||
      !/^127\.0\.0\.1:\d+$/.test(process.env.FIRESTORE_EMULATOR_HOST ?? '')) {
    throw new Error('Start the local Auth and Firestore emulators and supply their loopback addresses.')
  }
  const runner = randomUUID()
  const app = initializeApp({ projectId: 'demo-marathoner' }, 'prepare-five-day-' + runner)
  try {
    const { uid } = await getAuth(app).createUser({
      email: `five-day-${runner}@example.test`, password: 'local-five-day-practice',
    })
    await getFirestore(app).doc('betaMemberships/' + uid).set({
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
