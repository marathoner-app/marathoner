// Run the normal development app against loopback services for the signed-in journey tests.
import { createServer } from 'vite'
import { fileURLToPath } from 'node:url'

const firestoreHost = process.env.FIRESTORE_EMULATOR_HOST ?? ''
if (!/^127\.0\.0\.1:\d+$/.test(firestoreHost) || process.env.FIREBASE_AUTH_EMULATOR_HOST !== '127.0.0.1:9099') {
  throw new Error('The signed-in app tests require local Auth, Functions and Firestore emulators.')
}
const client = fileURLToPath(new URL('../../src/services/firebaseClient.ts', import.meta.url))
const fixture = fileURLToPath(new URL('./trainingFirstFirebaseClient.ts', import.meta.url))
const server = await createServer({
  mode: ['closed-beta', 'ios-beta'].includes(process.env.TRAINING_TEST_BUILD)
    ? process.env.TRAINING_TEST_BUILD : 'internal-plan-rehearsal',
  cacheDir: 'node_modules/.vite-training-first-test',
  define: {
    __TRAINING_TEST_FIRESTORE_PORT__: JSON.stringify(Number(firestoreHost.split(':')[1])),
    __TRAINING_TEST_FUNCTIONS_PORT__: JSON.stringify(Number(process.env.TRAINING_TEST_FUNCTIONS_PORT ?? 5001)),
  },
  plugins: [{
    name: 'local-training-test-client',
    enforce: 'pre',
    async resolveId(source, importer, options) {
      if (!importer || !source.endsWith('/firebaseClient')) return
      const resolved = await this.resolve(source, importer, { ...options, skipSelf: true })
      return resolved?.id === client ? fixture : resolved
    },
  }],
  server: { host: '127.0.0.1', port: 4228, strictPort: true },
})
await server.listen()
server.printUrls()
