import { chmod, readFile, unlink, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import {
  LIVE_BETA_OPERATOR_EMAIL,
  LIVE_BETA_PROJECT_ID,
  firebaseCliTokenScopes,
} from './verify-live-beta-boundary.mjs'

const require = createRequire(import.meta.url)
const { getAccessToken, getGlobalDefaultAccount } = require(
  'firebase-tools/lib/auth.js',
)

export const ACTIVATION_CONTROL_PATH =
  'operatorControls/recommendationActivation'
export const MINIMUM_VERSION_BACKUP_FILE =
  '.minimum-client-version-backup.local'
export const RESTORE_CONFIRMATION = 'RESTORE-BETA-MINIMUM-APP-PROTOCOL'
export const PREPARE_CONFIRMATION =
  'CREATE-BETA-MINIMUM-CLIENT-VERSION-CONTROL'
const FIRESTORE_DATABASE_ID = '(default)'
const CURRENT_APP_PROTOCOL_VERSION = 2
const repositoryRoot = path.dirname(
  path.dirname(fileURLToPath(import.meta.url)),
)
const backupPath = path.join(repositoryRoot, MINIMUM_VERSION_BACKUP_FILE)

function isRecord(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isPositiveWholeNumber(value) {
  return Number.isSafeInteger(value) && value > 0
}

function isUtcTimestamp(value) {
  return (
    typeof value === 'string' &&
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?Z$/u.test(value) &&
    !Number.isNaN(Date.parse(value))
  )
}

function hasExactKeys(value, keys) {
  if (!isRecord(value)) return false
  const actual = Object.keys(value).sort()
  const expected = [...keys].sort()
  return (
    actual.length === expected.length &&
    actual.every((key, index) => key === expected[index])
  )
}

export function assertActivationControl(value) {
  const capabilityNames = ['adaptation', 'generation', 'guidance']
  if (
    !hasExactKeys(value, [
      'capabilities',
      'minimumAppProtocolVersion',
      'minimumCommandProtocolVersion',
      'revision',
      'schemaVersion',
      'updatedAt',
    ]) ||
    value.schemaVersion !== 'operator-activation-control@1' ||
    !isPositiveWholeNumber(value.revision) ||
    !isPositiveWholeNumber(value.minimumAppProtocolVersion) ||
    !isPositiveWholeNumber(value.minimumCommandProtocolVersion) ||
    !isUtcTimestamp(value.updatedAt) ||
    !hasExactKeys(value.capabilities, capabilityNames)
  ) {
    throw new Error('The operator activation control is invalid.')
  }
  for (const capabilityName of capabilityNames) {
    const capability = value.capabilities[capabilityName]
    if (
      !hasExactKeys(capability, ['approvedArtifactVersions', 'enabled']) ||
      typeof capability.enabled !== 'boolean' ||
      !Array.isArray(capability.approvedArtifactVersions) ||
      !capability.approvedArtifactVersions.every(
        (version) => typeof version === 'string' && version.length > 0,
      )
    ) {
      throw new Error('The operator activation control is invalid.')
    }
  }
  return value
}

export function raiseMinimumAppProtocol(control, minimum, updatedAt) {
  assertActivationControl(control)
  if (!isPositiveWholeNumber(minimum)) {
    throw new Error('The minimum app protocol must be a positive whole number.')
  }
  if (minimum <= control.minimumAppProtocolVersion) {
    throw new Error('The new minimum must be greater than the current minimum.')
  }
  if (!isUtcTimestamp(updatedAt) || Date.parse(updatedAt) <= Date.parse(control.updatedAt)) {
    throw new Error('The control update time must increase.')
  }
  return {
    ...control,
    minimumAppProtocolVersion: minimum,
    revision: control.revision + 1,
    updatedAt,
  }
}

export function createInitialActivationControl(updatedAt) {
  if (!isUtcTimestamp(updatedAt)) {
    throw new Error('The control update time must be a UTC timestamp.')
  }
  return {
    schemaVersion: 'operator-activation-control@1',
    revision: 1,
    updatedAt,
    minimumAppProtocolVersion: 1,
    minimumCommandProtocolVersion: 1,
    capabilities: {
      generation: { enabled: false, approvedArtifactVersions: [] },
      guidance: { enabled: false, approvedArtifactVersions: [] },
      adaptation: { enabled: false, approvedArtifactVersions: [] },
    },
  }
}

export function restoreMinimumAppProtocol(control, backup, updatedAt) {
  assertActivationControl(control)
  assertActivationControl(backup)
  if (!isUtcTimestamp(updatedAt) || Date.parse(updatedAt) <= Date.parse(control.updatedAt)) {
    throw new Error('The control update time must increase.')
  }
  return {
    ...backup,
    revision: control.revision + 1,
    updatedAt,
  }
}

export function raiseConfirmation(minimum) {
  return `RAISE-BETA-MINIMUM-APP-PROTOCOL-TO-${minimum}`
}

export function parseMinimumVersionArguments(argv) {
  const [action, ...pairs] = argv
  if (!['prepare', 'raise', 'restore', 'status', 'verify'].includes(action)) {
    throw new Error('Use status, prepare, raise, verify, or restore.')
  }
  if (pairs.length % 2 !== 0) {
    throw new Error('Every minimum-version option requires a value.')
  }
  const values = new Map()
  for (let index = 0; index < pairs.length; index += 2) {
    const name = pairs[index]
    const value = pairs[index + 1]
    if (!name?.startsWith('--') || value === undefined || values.has(name)) {
      throw new Error('Minimum-version options must be unique --name value pairs.')
    }
    values.set(name, value)
  }
  const allowed = new Set([
    '--project',
    ...(action === 'prepare' ? ['--confirm'] : []),
    ...(action === 'raise' ? ['--confirm', '--minimum-app'] : []),
    ...(action === 'restore' ? ['--confirm'] : []),
    ...(action === 'verify' ? ['--expected-minimum-app'] : []),
  ])
  for (const name of values.keys()) {
    if (!allowed.has(name)) throw new Error(`Unexpected option ${name}.`)
  }
  const projectId = values.get('--project')
  if (projectId !== LIVE_BETA_PROJECT_ID) {
    throw new Error(
      `Refusing minimum-version controls for project "${projectId ?? ''}"; expected "${LIVE_BETA_PROJECT_ID}".`,
    )
  }
  const minimumText =
    action === 'raise'
      ? values.get('--minimum-app')
      : values.get('--expected-minimum-app')
  const minimum = minimumText === undefined ? undefined : Number(minimumText)
  if (
    (action === 'raise' || action === 'verify') &&
    !isPositiveWholeNumber(minimum)
  ) {
    throw new Error(`${action} requires a positive whole-number minimum.`)
  }
  if (action === 'raise' && minimum !== CURRENT_APP_PROTOCOL_VERSION) {
    throw new Error(
      `raise currently supports only app protocol ${CURRENT_APP_PROTOCOL_VERSION}.`,
    )
  }
  if (action === 'verify' && minimum > CURRENT_APP_PROTOCOL_VERSION) {
    throw new Error(
      `verify cannot name an app protocol above ${CURRENT_APP_PROTOCOL_VERSION}.`,
    )
  }
  const expectedConfirmation =
    action === 'prepare'
      ? PREPARE_CONFIRMATION
      : action === 'raise'
      ? raiseConfirmation(minimum)
      : action === 'restore'
        ? RESTORE_CONFIRMATION
        : undefined
  if (
    expectedConfirmation !== undefined &&
    values.get('--confirm') !== expectedConfirmation
  ) {
    throw new Error(
      `${action} requires --confirm ${expectedConfirmation}.`,
    )
  }
  return { action, minimum, projectId }
}

function encodeFirestoreValue(value) {
  if (typeof value === 'string') return { stringValue: value }
  if (typeof value === 'boolean') return { booleanValue: value }
  if (Number.isSafeInteger(value)) return { integerValue: String(value) }
  if (Array.isArray(value)) {
    return {
      arrayValue: { values: value.map((entry) => encodeFirestoreValue(entry)) },
    }
  }
  if (isRecord(value)) {
    return { mapValue: { fields: encodeFirestoreFields(value) } }
  }
  throw new Error('The control contains an unsupported Firestore value.')
}

function encodeFirestoreFields(value) {
  return Object.fromEntries(
    Object.entries(value).map(([key, entry]) => [
      key,
      encodeFirestoreValue(entry),
    ]),
  )
}

function decodeFirestoreValue(value) {
  if (typeof value?.stringValue === 'string') return value.stringValue
  if (typeof value?.booleanValue === 'boolean') return value.booleanValue
  if (typeof value?.integerValue === 'string') {
    const parsed = Number(value.integerValue)
    if (Number.isSafeInteger(parsed)) return parsed
  }
  if (isRecord(value?.mapValue)) {
    return decodeFirestoreFields(value.mapValue.fields ?? {})
  }
  if (isRecord(value?.arrayValue)) {
    return (value.arrayValue.values ?? []).map(decodeFirestoreValue)
  }
  throw new Error('Firestore returned an unsupported control field.')
}

function decodeFirestoreFields(fields) {
  return Object.fromEntries(
    Object.entries(fields).map(([key, value]) => [
      key,
      decodeFirestoreValue(value),
    ]),
  )
}

function documentName(projectId) {
  return `projects/${projectId}/databases/${FIRESTORE_DATABASE_ID}/documents/${ACTIVATION_CONTROL_PATH}`
}

function documentUrl(projectId) {
  return `https://firestore.googleapis.com/v1/${documentName(projectId)}`
}

async function readControl(accessToken, projectId) {
  const response = await fetch(documentUrl(projectId), {
    headers: {
      Accept: 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
  })
  if (response.status === 404) return null
  const payload = await response.json()
  if (!response.ok) {
    throw new Error(
      `Read minimum-version control failed with HTTP ${response.status}: ${String(payload?.error?.message ?? 'request failed')}.`,
    )
  }
  if (!isRecord(payload.fields) || !isUtcTimestamp(payload.updateTime)) {
    throw new Error('Firestore returned an invalid minimum-version control.')
  }
  return {
    data: assertActivationControl(decodeFirestoreFields(payload.fields)),
    updateTime: payload.updateTime,
  }
}

export function createControlWrite(projectId, snapshot, nextControl) {
  if (projectId !== LIVE_BETA_PROJECT_ID) {
    throw new Error('Control writes require the exact live beta project.')
  }
  assertActivationControl(nextControl)
  if (snapshot !== null && !isUtcTimestamp(snapshot?.updateTime)) {
    throw new Error('A valid current Firestore update time is required.')
  }
  return {
    update: {
      name: documentName(projectId),
      fields: encodeFirestoreFields(nextControl),
    },
    currentDocument:
      snapshot === null
        ? { exists: false }
        : { updateTime: snapshot.updateTime },
  }
}

async function commitControl(accessToken, projectId, snapshot, nextControl) {
  const response = await fetch(
    `https://firestore.googleapis.com/v1/projects/${projectId}/databases/${FIRESTORE_DATABASE_ID}/documents:commit`,
    {
      body: JSON.stringify({
        writes: [createControlWrite(projectId, snapshot, nextControl)],
      }),
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      method: 'POST',
    },
  )
  const payload = await response.json()
  if (!response.ok) {
    throw new Error(
      `Commit minimum-version control failed with HTTP ${response.status}: ${String(payload?.error?.message ?? 'request failed')}.`,
    )
  }
}

async function operatorAccessToken(projectId) {
  const account = getGlobalDefaultAccount()
  if (account?.user?.email !== LIVE_BETA_OPERATOR_EMAIL) {
    throw new Error(
      `Refusing controls as "${account?.user?.email ?? ''}"; expected "${LIVE_BETA_OPERATOR_EMAIL}".`,
    )
  }
  const token = await getAccessToken(
    account.tokens.refresh_token,
    firebaseCliTokenScopes(account.tokens),
  )
  if (typeof token.access_token !== 'string') {
    throw new Error('Firebase CLI did not provide an operator access token.')
  }
  if (projectId !== LIVE_BETA_PROJECT_ID) {
    throw new Error('The live beta project changed during authorization.')
  }
  return token.access_token
}

async function writeBackup(snapshot, projectId) {
  const artifact = JSON.stringify(
    {
      projectId,
      documentPath: ACTIVATION_CONTROL_PATH,
      capturedAt: new Date().toISOString(),
      control: snapshot.data,
    },
    null,
    2,
  )
  await writeFile(backupPath, `${artifact}\n`, { flag: 'wx', mode: 0o600 })
  await chmod(backupPath, 0o600)
}

async function readBackup(projectId) {
  const artifact = JSON.parse(await readFile(backupPath, 'utf8'))
  if (
    artifact.projectId !== projectId ||
    artifact.documentPath !== ACTIVATION_CONTROL_PATH
  ) {
    throw new Error('The local minimum-version backup targets another control.')
  }
  return assertActivationControl(artifact.control)
}

async function run() {
  const options = parseMinimumVersionArguments(process.argv.slice(2))
  const accessToken = await operatorAccessToken(options.projectId)
  const snapshot = await readControl(accessToken, options.projectId)

  if (options.action === 'status') {
    if (snapshot === null) {
      console.log(`${ACTIVATION_CONTROL_PATH}: missing`)
      return
    }
    console.log(
      `${ACTIVATION_CONTROL_PATH}: revision ${snapshot.data.revision}, minimum app protocol ${snapshot.data.minimumAppProtocolVersion}, minimum command protocol ${snapshot.data.minimumCommandProtocolVersion}`,
    )
    return
  }
  if (options.action === 'prepare') {
    if (snapshot !== null) {
      throw new Error('The activation control already exists.')
    }
    const initial = createInitialActivationControl(new Date().toISOString())
    await commitControl(accessToken, options.projectId, null, initial)
    const verified = await readControl(accessToken, options.projectId)
    if (
      verified === null ||
      verified.data.revision !== 1 ||
      verified.data.minimumAppProtocolVersion !== 1
    ) {
      throw new Error('The initial minimum-version control could not be verified.')
    }
    console.log('Created the disabled minimum-version control at protocol 1.')
    return
  }
  if (snapshot === null) {
    throw new Error('Prepare the activation control before this action.')
  }
  if (options.action === 'verify') {
    if (snapshot.data.minimumAppProtocolVersion !== options.minimum) {
      throw new Error(
        `Expected minimum app protocol ${options.minimum}; found ${snapshot.data.minimumAppProtocolVersion}.`,
      )
    }
    console.log(`Verified minimum app protocol ${options.minimum}.`)
    return
  }

  const updatedAt = new Date().toISOString()
  if (options.action === 'raise') {
    const nextControl = raiseMinimumAppProtocol(
      snapshot.data,
      options.minimum,
      updatedAt,
    )
    await writeBackup(snapshot, options.projectId)
    await commitControl(accessToken, options.projectId, snapshot, nextControl)
    const verified = await readControl(accessToken, options.projectId)
    if (verified.data.minimumAppProtocolVersion !== options.minimum) {
      throw new Error('The raised minimum could not be verified.')
    }
    console.log(
      `Raised minimum app protocol to ${options.minimum}; restore backup retained at ${MINIMUM_VERSION_BACKUP_FILE}.`,
    )
    return
  }

  const backup = await readBackup(options.projectId)
  const restored = restoreMinimumAppProtocol(snapshot.data, backup, updatedAt)
  await commitControl(accessToken, options.projectId, snapshot, restored)
  const verified = await readControl(accessToken, options.projectId)
  if (
    verified.data.minimumAppProtocolVersion !==
      backup.minimumAppProtocolVersion ||
    verified.data.minimumCommandProtocolVersion !==
      backup.minimumCommandProtocolVersion
  ) {
    throw new Error('The restored minimum could not be verified.')
  }
  await unlink(backupPath)
  console.log(
    `Restored minimum app protocol ${backup.minimumAppProtocolVersion} and removed the local backup.`,
  )
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  run().catch((error) => {
    console.error(error instanceof Error ? error.message : String(error))
    process.exitCode = 1
  })
}
