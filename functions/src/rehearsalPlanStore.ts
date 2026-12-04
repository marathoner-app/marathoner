import { createHash } from 'node:crypto'
import type { Firestore } from 'firebase-admin/firestore'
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
  now?: () => Date
}

type RehearsalDocument = 'fiveDayWeek' | 'fourDay' | 'firstBaseWeek' | 'learnToRun' | 'twoDayFoundation' | 'returnWeek' | 'threeDayCalendar'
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

export async function executeRehearsalPlan<Plan extends { revision: number }, Mutation>(
  { database, ownerId, appVerified, enabled, data, now = () => new Date() }: RehearsalPlanCall,
  rules: {
    document: RehearsalDocument
    decode(value: unknown): Plan
    isMutation(value: unknown): value is Mutation
    fallbackTimeZone?(mutation: Mutation): IanaTimeZone
    next(current: Plan | null, mutation: Mutation, today: DateOnly, readSource: ReadSource): Plan | Promise<Plan>
  },
): Promise<{ plan: Plan | null }> {
  if (!ownerId) throw new HttpsError('unauthenticated', 'Sign in to open your rehearsal plan.')
  if (!enabled || !appVerified || ownerId.includes('/')) {
    throw new HttpsError('permission-denied', 'Account-backed plan rehearsal is unavailable.')
  }
  const request = parseRequest(data, ownerId, rules.isMutation)
  const owner = database.collection('users').doc(ownerId)
  const planRef = owner.collection('internalRehearsals').doc(rules.document)
  const membershipRef = database.doc(approvedBetaMembershipPath(ownerId))

  return database.runTransaction(async (tx) => {
    const member = await tx.get(membershipRef)
    if (!isApprovedBetaMembership(member.data(), ownerId)) {
      throw new HttpsError('permission-denied', 'An approved development membership is required.')
    }
    // Dependent rehearsals can verify source evidence within this same transaction.
    async function read<P extends { revision: number }>(document: RehearsalDocument, decode: (value: unknown) => P) {
      const snapshot = await tx.get(owner.collection('internalRehearsals').doc(document))
      if (!snapshot.exists) return { plan: null, receipt: null }
      const stored = snapshot.data()
      let plan: P
      try {
        plan = decode(stored?.plan)
      } catch {
        throw new HttpsError('failed-precondition', 'The saved rehearsal plan requires a newer version or review.')
      }
      const receipt = stored?.lastReceipt
      if (
        stored?.ownerId !== ownerId ||
        receipt?.revision !== plan.revision ||
        typeof receipt.requestId !== 'string' ||
        typeof receipt.digest !== 'string' ||
        !/^[a-f0-9]{64}$/.test(receipt.digest)
      ) {
        throw new HttpsError('failed-precondition', 'The saved rehearsal plan revision needs review.')
      }
      return { plan, receipt }
    }
    const { plan, receipt } = await read(rules.document, rules.decode)
    if (request.action === 'load') return { plan }

    const digest = createHash('sha256')
      .update(canonicalJson([request.expectedRevision, request.mutation]))
      .digest('hex')
    if (plan && receipt.requestId === request.requestId) {
      if (receipt.digest !== digest) {
        throw new HttpsError(
          'already-exists',
          'That request ID has already been used for different plan changes.',
        )
      }
      if (plan.revision !== request.expectedRevision + 1) {
        throw new HttpsError('failed-precondition', 'The saved rehearsal plan revision needs review.')
      }
      return { plan }
    }
    if ((plan?.revision ?? 0) !== request.expectedRevision) {
      throw new HttpsError('aborted', 'Your plan changed. Reload it before reviewing another change.')
    }

    const profile = await tx.get(owner)
    const profileZone = profile.get('timeZone')
    const zone = isIanaTimeZone(profileZone)
      ? profileZone
      : rules.fallbackTimeZone?.(request.mutation) ?? createIanaTimeZone('UTC')
    const today = dateOnlyInTimeZone(now(), zone)
    let next: Plan
    try {
      next = await rules.next(plan, request.mutation, today, async (document, decode) => (await read(document, decode)).plan)
    } catch (error) {
      // Preserve original Firestore read errors so the SDK can retry a contended transaction.
      if (error instanceof HttpsError || (error instanceof Error && 'code' in error && typeof error.code === 'number')) throw error
      throw new HttpsError(
        'invalid-argument',
        error instanceof Error ? error.message : 'The requested rehearsal plan change does not fit.',
      )
    }
    tx.set(planRef, {
      ownerId,
      plan: next,
      lastReceipt: { digest, revision: next.revision, requestId: request.requestId },
    })
    return { plan: next }
  })
}
