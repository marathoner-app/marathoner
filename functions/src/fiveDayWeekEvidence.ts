import type { DocumentReference, Transaction } from 'firebase-admin/firestore'
import { HttpsError } from 'firebase-functions/v2/https'
import { dateOnlyInTimeZone, isDateOnly, type DateOnly } from '../../src/domain/training/dates.js'
import {
  decodeFiveDayWednesdayReport, isFiveDayWednesdayMutation, wednesdayEvidenceFromWeek,
  type FiveDayWednesdayMutation,
} from '../../src/domain/training/fiveDayWednesdayEvidence.js'
import {
  updateFiveDayReports, summarizeScheduledFiveDays, decodeFiveDayWeekReports, isFiveDayWeekMutation, summarizeFiveDayWeekEvidence,
  type FiveDayWeekMutation, type FiveDayWeekReports,
} from '../../src/domain/training/fiveDayWeekEvidence.js'
import { addDays } from '../../src/domain/training/rehearsalWeekCalendar.js'
import { developmentWeekPlanIds } from '../../src/domain/training/developmentWeekIds.js'
import { decodeSavedFiveDayNextWeek, type SavedFiveDayNextWeek } from '../../src/services/fiveDayNextWeekDecision.js'
import { fiveDayWeekScope } from './fiveDayWeekScope.js'
import { adminTimestamp, completedRunFromAdminDocument } from './firestoreCompletedRunDocuments.js'
import { checkRehearsalSave, readRehearsalRecord, withRehearsalAccount, type RehearsalPlanCall } from './rehearsalPlanStore.js'

interface SavedFeedback {
  revision: number
  weekStart: DateOnly
  reports: FiveDayWeekReports
}

// Interpret the previous Wednesday-only format on read. The first edit upgrades it in-place
// and retains the revision used by any open Training Check.
export function decodeSavedFiveDayFeedback(value: unknown): SavedFeedback {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid week record.')
  const record = value as Record<string, unknown>
  if (Object.keys(record).length !== 4 || typeof record.revision !== 'number' ||
      !Number.isSafeInteger(record.revision) || record.revision < 1 || !isDateOnly(record.weekStart)) {
    throw new Error('Unsupported week record.')
  }
  const { weekStart, revision } = record
  if (record.version === 'five-day-wednesday-feedback@1') {
    const report = decodeFiveDayWednesdayReport(record.report)
    if (report && report.weekStart !== weekStart) throw new Error('The Wednesday report belongs to a different week.')
    return { weekStart, revision, reports: report ? { [addDays(weekStart, 2)]: report } : {} }
  }
  if (record.version !== 'five-day-week-feedback@2') throw new Error('Unsupported feedback version.')
  return { weekStart, revision, reports: decodeFiveDayWeekReports(record.reports, weekStart) }
}

export async function readWeekRuns(tx: Transaction, owner: DocumentReference, weekStart: DateOnly) {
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

// Read the accepted schedule, canonical Track runs and reports in the same transaction
// for both the runner's check-in and the later approval of a dated week.
export async function readFiveDayWeekReview(tx: Transaction, owner: DocumentReference, documents: ReturnType<typeof fiveDayWeekScope>,
  current: SavedFiveDayNextWeek | null = null) {
  const rehearsals = owner.collection('internalRehearsals')
  const { record: plan } = await readRehearsalRecord(tx, rehearsals.doc(documents.plan), owner.id, 'plan', documents.decodePlan)
  if (!plan?.accepted) return null
  const first = plan.accepted.reviewedWeekStart
  if (current && (current.week.version !== 'five-day-next-week@2' ||
      current.week.startDate !== addDays(first, 7 * current.revision))) {
    throw new HttpsError('failed-precondition', 'Reopen your current training week.')
  }
  const weekStart = current?.week.startDate ?? first
  // Keep prior reports, including pre-upgrade opening reports, on their original dates.
  const feedbackRef = rehearsals.doc(current ? documents.feedback + '-' + weekStart : documents.feedback)
  const [{ record: saved, receipt }, runs] = await Promise.all([
    readRehearsalRecord(tx, feedbackRef, owner.id, 'feedback', decodeSavedFiveDayFeedback),
    readWeekRuns(tx, owner, weekStart),
  ])
  if (saved && saved.weekStart !== weekStart) {
    throw new HttpsError('failed-precondition', 'The activity report belongs to a different accepted week.')
  }
  const summarize = (reports: FiveDayWeekReports) => current
    ? summarizeScheduledFiveDays(current.week, runs, reports, developmentWeekPlanIds.fiveDay, current.week.elapsedMinutesPerMile)
    : summarizeFiveDayWeekEvidence(plan, runs, reports)
  return { plan, weekStart, feedbackRef, saved, receipt, runs, summarize }
}

type EvidenceMutation = FiveDayWednesdayMutation | FiveDayWeekMutation

async function reviewFiveDayEvidence(call: RehearsalPlanCall, scope: 'week' | 'wednesday') {
  const isMutation: (data: unknown) => data is EvidenceMutation =
    scope === 'week' ? isFiveDayWeekMutation : isFiveDayWednesdayMutation
  const documents = fiveDayWeekScope(call)
  return withRehearsalAccount(documents.request, isMutation, async (tx, owner, request) => {
    const current = call.authorizeTraining
      ? (await readRehearsalRecord(tx, owner.collection('internalRehearsals').doc(documents.next), owner.id, 'plan', decodeSavedFiveDayNextWeek)).record
      : null
    const source = await readFiveDayWeekReview(tx, owner, documents, current)
    if (!source) {
      if (request.action === 'load') return { evidence: null }
      throw new HttpsError('failed-precondition', 'Accept your dated five-day week before reviewing recorded activity.')
    }
    const { weekStart, feedbackRef, saved, receipt, summarize } = source
    const wednesday = addDays(weekStart, 2)
    let revision = saved?.revision ?? 0
    let reports = saved?.reports ?? {}
    if (request.action === 'save') {
      // Keep the wire mutation in the digest so requests saved by the old callable still replay.
      const { digest, replay } = checkRehearsalSave(revision, receipt, request)
      if (!replay) {
        const mutation = 'date' in request.mutation
          ? request.mutation : { ...request.mutation, date: wednesday }
        try {
          reports = updateFiveDayReports(summarize(reports), reports, mutation)
        } catch (error) {
          throw new HttpsError('invalid-argument', error instanceof Error ? error.message : 'Review the current activities.')
        }
        revision++
        tx.set(feedbackRef, {
          ownerId: owner.id,
          feedback: { version: 'five-day-week-feedback@2', revision, weekStart, reports },
          lastReceipt: { digest, revision, requestId: request.requestId },
        })
      }
    }
    const week = summarize(reports)
    const evidence = scope === 'week' ? week : wednesdayEvidenceFromWeek(week)
    return { evidence: { ...evidence, revision } }
  })
}

export function executeFiveDayWeekEvidence(call: RehearsalPlanCall) {
  return reviewFiveDayEvidence(call, 'week')
}

export function executeFiveDayWednesdayEvidence(call: RehearsalPlanCall) {
  return reviewFiveDayEvidence(call, 'wednesday')
}
