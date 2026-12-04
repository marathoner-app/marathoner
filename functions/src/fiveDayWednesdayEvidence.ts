import type { DocumentReference, Transaction } from 'firebase-admin/firestore'
import { HttpsError } from 'firebase-functions/v2/https'
import { dateOnlyInTimeZone, isDateOnly, type DateOnly } from '../../src/domain/training/dates.js'
import { decodeSavedFiveDayAccountWeek } from '../../src/domain/training/fiveDayAccountWeek.js'
import {
  applyFiveDayWednesdayEvidence,
  decodeFiveDayWednesdayReport,
  isFiveDayWednesdayMutation,
  summarizeFiveDayWednesdayEvidence,
  type FiveDayWednesdayReport,
} from '../../src/domain/training/fiveDayWednesdayEvidence.js'
import { addDays } from '../../src/domain/training/rehearsalWeekCalendar.js'
import { adminTimestamp, completedRunFromAdminDocument } from './firestoreCompletedRunDocuments.js'
import {
  checkRehearsalSave, readRehearsalRecord, withRehearsalAccount, type RehearsalPlanCall,
} from './rehearsalPlanStore.js'

interface SavedFeedback {
  version: 'five-day-wednesday-feedback@1'
  revision: number
  weekStart: DateOnly
  report: FiveDayWednesdayReport | null
}

function decodeFeedback(value: unknown): SavedFeedback {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid Wednesday record.')
  const record = value as Record<string, unknown>
  if (Object.keys(record).length !== 4 || record.version !== 'five-day-wednesday-feedback@1' ||
    typeof record.revision !== 'number' || !Number.isSafeInteger(record.revision) || record.revision < 1 ||
    !isDateOnly(record.weekStart)) throw new Error('Unsupported Wednesday record.')
  const report = decodeFiveDayWednesdayReport(record.report)
  if (report && report.weekStart !== record.weekStart) throw new Error('The report belongs to another week.')
  return { version: record.version, revision: record.revision, weekStart: record.weekStart, report }
}

async function readWeekRuns(tx: Transaction, owner: DocumentReference, weekStart: DateOnly) {
  const end = addDays(weekStart, 7)
  // Track stores a UTC instant and the activity's own zone. Widen the UTC query by a day
  // on each side to include travelling runners, then use each activity's local calendar.
  const query = owner.collection('runs')
    .where('startedAt', '>=', adminTimestamp(addDays(weekStart, -1) + 'T00:00:00Z'))
    .where('startedAt', '<', adminTimestamp(addDays(end, 1) + 'T00:00:00Z'))
  const snapshot = await tx.get(query)
  return snapshot.docs.flatMap(document => {
    const run = completedRunFromAdminDocument(document.id, document.data())
    if (!run || run.userId !== owner.id) throw new HttpsError('failed-precondition', 'A recorded activity needs review.')
    const date = dateOnlyInTimeZone(new Date(run.startedAt), run.timeZone)
    return date >= weekStart && date < end ? [run] : []
  })
}

export async function executeFiveDayWednesdayEvidence(call: RehearsalPlanCall) {
  return withRehearsalAccount(call, isFiveDayWednesdayMutation, async (tx, owner, request) => {
    const rehearsals = owner.collection('internalRehearsals')
    const { record: plan } = await readRehearsalRecord(tx, rehearsals.doc('fiveDayWeek'), owner.id, 'plan', decodeSavedFiveDayAccountWeek)
    if (!plan?.accepted) {
      if (request.action === 'load') return { evidence: null }
      throw new HttpsError('failed-precondition', 'Accept your dated five-day week before reviewing Wednesday.')
    }
    const weekStart = plan.accepted.reviewedWeekStart
    const feedbackRef = rehearsals.doc('fiveDayWednesdayEvidence')
    const [{ record: saved, receipt }, runs] = await Promise.all([
      readRehearsalRecord(tx, feedbackRef, owner.id, 'feedback', decodeFeedback),
      readWeekRuns(tx, owner, weekStart),
    ])
    if (saved && saved.weekStart !== weekStart) {
      throw new HttpsError('failed-precondition', 'The Wednesday report belongs to another accepted week.')
    }
    let revision = saved?.revision ?? 0
    let report = saved?.report ?? null
    if (request.action === 'save') {
      const { digest, replay } = checkRehearsalSave(revision, receipt, request)
      if (!replay) {
        try {
          report = applyFiveDayWednesdayEvidence(plan, runs, report, request.mutation)
        } catch (error) {
          throw new HttpsError('invalid-argument', error instanceof Error ? error.message : 'Review the current Wednesday activities.')
        }
        revision++
        const feedback: SavedFeedback = { version: 'five-day-wednesday-feedback@1', revision, weekStart, report }
        tx.set(feedbackRef, { ownerId: owner.id, feedback, lastReceipt: { digest, revision, requestId: request.requestId } })
      }
    }
    // Fetch fresh measured values even for an idempotent replay. Only the runner's choice is stored.
    return { evidence: { ...summarizeFiveDayWednesdayEvidence(plan, runs, report), revision } }
  })
}
