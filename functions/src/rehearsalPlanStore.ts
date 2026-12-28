import { withPlanRestart, type PlanRestart, type RestartRequest } from './planRestart.js'
import { createHash } from 'node:crypto'
import type { DocumentData, DocumentReference, Firestore, Transaction } from 'firebase-admin/firestore'
import { HttpsError } from 'firebase-functions/v2/https'
import { canonicalJson } from '../../src/domain/materialCommands/contract.js'
import {
  createIanaTimeZone,
  dateOnlyInTimeZone,
  isIanaTimeZone,
  type DateOnly,
  type IanaTimeZone,
} from '../../src/domain/training/dates.js'
import { approvedBetaMembershipPath, isApprovedBetaMembership } from './approvedBetaMembership.js'
import { DEVELOPMENT_INTERNAL_ADAPTATION_PROJECT_ID } from './internalAdaptationRecommendationActivation.js'

export function accountPlanStorageEnabled(options: {
  projectId: string
  functionsEmulator: boolean
  firestoreEmulator: boolean
  optedIn: boolean
}): boolean {
  if (options.functionsEmulator) {
    return (
      options.firestoreEmulator &&
      (options.projectId === DEVELOPMENT_INTERNAL_ADAPTATION_PROJECT_ID ||
        options.projectId === 'demo-marathoner')
    )
  }
  return options.projectId === DEVELOPMENT_INTERNAL_ADAPTATION_PROJECT_ID && options.optedIn
}

export interface RehearsalPlanCall {
  database: Firestore
  ownerId: string | null
  appVerified: boolean
  enabled: boolean
  data: unknown
  // Installed only by the attested beta callable. Recheck access on each transaction retry.
  authorizeTraining?: (transaction: Transaction) => Promise<void>
  now?: () => Date
  restart?: RestartRequest
}

export function personalCalendarEnabled(call: RehearsalPlanCall, demoOnly = false) {
  return Boolean(call.authorizeTraining) || ((!demoOnly || process.env.GCLOUD_PROJECT === 'demo-marathoner') &&
    /^127\.0\.0\.1:\d+$/.test(process.env.FIRESTORE_EMULATOR_HOST ?? ''))
}

export function trainingWeekScope(call: RehearsalPlanCall) {
  const value = call.data
  if (!value || typeof value !== 'object' || !('trainingWeek' in value)) return { training: false, request: call }
  const { trainingWeek, ...data } = value
  if (trainingWeek !== true) throw new HttpsError('invalid-argument', 'Invalid training week selector.')
  return { training: true, request: { ...call, data } }
}

type RehearsalDocument = 'trainingFiveDayWeek' | 'fiveDayWeek' | 'fourDay' | 'firstBaseWeek' | 'trainingFirstBaseWeek' | 'learnToRun' | 'twoDayFoundation' | 'trainingTwoDayWeek' | 'returnWeek' | 'trainingReturnWeek' | 'threeDayCalendar' | 'trainingThreeDayCalendar'
type ReadSource = <P extends { revision: number }>(document: RehearsalDocument, decode: (value: unknown) => P) => Promise<P | null>

type Save<Mutation> = {
  action: 'save'
  expectedRevision: number
  requestId: string
  mutation: Mutation
}

function parseRequest<Mutation>(
  value: unknown,
  ownerId: string,
  isMutation: (input: unknown) => input is Mutation,
): Save<Mutation> | { action: 'load' } {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new HttpsError('invalid-argument', 'Invalid rehearsal plan request.')
  }
  const data = value as Record<string, unknown>
  if (data.expectedOwnerId !== ownerId) {
    throw new HttpsError('permission-denied', 'The signed-in account changed. Reopen the plan.')
  }
  const count = Object.keys(data).length
  if (data.action === 'load' && count === 2) return { action: 'load' }
  if (
    data.action === 'save' &&
    count === 5 &&
    typeof data.requestId === 'string' &&
    /^[a-zA-Z0-9_-]{8,128}$/.test(data.requestId) &&
    typeof data.expectedRevision === 'number' &&
    Number.isSafeInteger(data.expectedRevision) &&
    data.expectedRevision >= 0 &&
    isMutation(data.mutation)
  ) {
    return {
      action: 'save',
      requestId: data.requestId,
      expectedRevision: data.expectedRevision,
      mutation: data.mutation,
    }
  }
  throw new HttpsError('invalid-argument', 'Invalid rehearsal plan request.')
}

export function withRehearsalAccount<Mutation, Result>(
  { database, ownerId, appVerified, enabled, data, authorizeTraining, restart, now }: RehearsalPlanCall,
  isMutation: (value: unknown) => value is Mutation,
  work: (tx: Transaction, owner: DocumentReference, request: Save<Mutation> | { action: 'load' }, restart?: PlanRestart) => Promise<Result>,
): Promise<Result> {
  if (!ownerId) throw new HttpsError('unauthenticated', 'Sign in to open your rehearsal plan.')
  if (!enabled || !appVerified || ownerId.includes('/')) {
    throw new HttpsError('permission-denied', 'Account-backed plan rehearsal is unavailable.')
  }
  const request = parseRequest(data, ownerId, isMutation)
  const owner = database.collection('users').doc(ownerId)
  return database.runTransaction(async (tx) => {
    if (authorizeTraining) {
      await authorizeTraining(tx)
      if (restart) return withPlanRestart(tx, owner, restart, request, now?.() ?? new Date(),
        context => work(tx, owner, request, context))
      return work(tx, owner, request)
    }
    const member = await tx.get(database.doc(approvedBetaMembershipPath(ownerId)))
    if (!isApprovedBetaMembership(member.data(), ownerId)) {
      throw new HttpsError('permission-denied', 'An approved development membership is required.')
    }
    return work(tx, owner, request)
  })
}

interface RehearsalReceipt {
  requestId: string
  digest: string
  revision: number
}

export async function readRehearsalRecord<P extends { revision: number }>(
  tx: Transaction, ref: DocumentReference, ownerId: string, field: 'plan' | 'feedback' | 'goal',
  decode: (value: unknown) => P,
): Promise<{ record: P | null; receipt: RehearsalReceipt | null }> {
  const snapshot = await tx.get(ref)
  if (!snapshot.exists) return { record: null, receipt: null }
  const stored = snapshot.data()
  let record: P
  try {
    record = decode(stored?.[field])
  } catch {
    throw new HttpsError('failed-precondition', 'The saved rehearsal record requires a newer version or review.')
  }
  const receipt = stored?.lastReceipt
  if (stored?.ownerId !== ownerId || receipt?.revision !== record.revision ||
    typeof receipt.requestId !== 'string' || typeof receipt.digest !== 'string' ||
    !/^[a-f0-9]{64}$/.test(receipt.digest)) {
    throw new HttpsError('failed-precondition', 'The saved rehearsal revision needs review.')
  }
  return { record, receipt }
}

export function checkRehearsalSave<Mutation>(
  revision: number, receipt: RehearsalReceipt | null, request: Save<Mutation>,
) {
  const digest = createHash('sha256')
    .update(canonicalJson([request.expectedRevision, request.mutation]))
    .digest('hex')
  if (receipt?.requestId === request.requestId) {
    if (receipt.digest !== digest) {
      throw new HttpsError('already-exists', 'That request ID has already been used for different plan changes.')
    }
    if (revision !== request.expectedRevision + 1) {
      throw new HttpsError('failed-precondition', 'The saved rehearsal revision needs review.')
    }
    return { digest, replay: true }
  }
  if (revision !== request.expectedRevision) {
    throw new HttpsError('aborted', 'Your plan changed. Reload it before reviewing another change.')
  }
  return { digest, replay: false }
}

export async function executeRehearsalPlan<Plan extends { revision: number }, Mutation>(
  call: RehearsalPlanCall,
  rules: {
    document: RehearsalDocument
    decode(value: unknown): Plan
    isMutation(value: unknown): value is Mutation
    publish?(tx: Transaction, owner: DocumentReference, next: Plan, now: Date, mutation: Mutation, previous: Plan | null, requestId: string, restart?: PlanRestart): Promise<void>
    fallbackTimeZone?(mutation: Mutation): IanaTimeZone
    next(current: Plan | null, mutation: Mutation, today: DateOnly, readSource: ReadSource, profile: DocumentData | undefined): Plan | Promise<Plan>
  },
): Promise<{ plan: Plan | null }> {
  return withRehearsalAccount(call, rules.isMutation, async (tx, owner, request, restart) => {
    const rehearsals = owner.collection('internalRehearsals')
    const planRef = rehearsals.doc(rules.document)
    const { record: plan, receipt } = restart ? { record: null, receipt: null } : await readRehearsalRecord(tx, planRef, owner.id, 'plan', rules.decode)
    if (request.action === 'load') return { plan }
    const { digest, replay } = checkRehearsalSave(plan?.revision ?? 0, receipt, request)
    if (replay) return { plan }

    const profile = restart?.profile ?? (await tx.get(owner)).data()
    const profileZone = profile?.timeZone
    const zone = isIanaTimeZone(profileZone)
      ? profileZone
      : rules.fallbackTimeZone?.(request.mutation) ?? createIanaTimeZone('UTC')
    const now = call.now?.() ?? new Date()
    const today = dateOnlyInTimeZone(now, zone)
    let next: Plan
    try {
      next = await rules.next(plan, request.mutation, today, async (document, decode) =>
        restart ? null : (await readRehearsalRecord(tx, rehearsals.doc(document), owner.id, 'plan', decode)).record, profile)
    } catch (error) {
      // Preserve original Firestore read errors so the SDK can retry a contended transaction.
      if (error instanceof HttpsError || (error instanceof Error && 'code' in error && typeof error.code === 'number')) throw error
      throw new HttpsError(
        'invalid-argument',
        error instanceof Error ? error.message : 'The requested rehearsal plan change does not fit.',
      )
    }
    await rules.publish?.(tx, owner, next, now, request.mutation, plan, request.requestId, restart)
    tx.set(planRef, {
      ownerId: owner.id,
      plan: next,
      lastReceipt: { digest, revision: next.revision, requestId: request.requestId },
    })
    return { plan: next }
  })
}
