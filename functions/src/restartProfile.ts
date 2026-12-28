import { Timestamp, type DocumentData } from 'firebase-admin/firestore'
import { HttpsError } from 'firebase-functions/v2/https'
import { isIanaTimeZone } from '../../src/domain/training/dates.js'
import { isWeekday } from '../../src/domain/training/rehearsalWeekCalendar.js'
import {
  createRunnerProfileDraft, runnerProfileDraftToInput, validateRunnerProfileDraft, type RunnerProfileDraft,
} from '../../src/onboarding/runnerProfileDraft.js'

// Never accept a replacement Firestore profile. Rebuild only the editable setup
// fields and keep the server's identity, creation time, timezone and shoe.
export function restartProfile(stored: DocumentData, raw: unknown, now: Date): DocumentData {
  const invalid = new HttpsError('invalid-argument', 'Review your starting point and available days.')
  const draft = raw as RunnerProfileDraft
  const shape = createRunnerProfileDraft(null)
  if (!draft || typeof draft !== 'object' || Object.keys(draft).length !== Object.keys(shape).length ||
      !(Object.keys(shape) as (keyof RunnerProfileDraft)[]).every(k => typeof draft[k] === typeof shape[k]) ||
      !Array.isArray(draft.availableTrainingDays) || !draft.availableTrainingDays.every(isWeekday) ||
      new Set(draft.availableTrainingDays).size !== draft.availableTrainingDays.length ||
      !['mile','kilometer'].includes(draft.preferredDistanceUnit) ||
      !['consistent','inconsistent','not_running','returning'].includes(draft.experienceLevel) ||
      !['','date','window'].includes(draft.raceTimingMode) || !isIanaTimeZone(stored.timeZone) ||
      Object.keys(validateRunnerProfileDraft(draft, true, true)).length) throw invalid
  try {
    const { currentWeeklyDistance, longestRecentRunDistance, recentPerformance, ...input } =
      runnerProfileDraftToInput(draft, stored.timeZone)
    const profile = { ...stored }
    for (const key of ['displayName','consistentRunningWeeks','targetRace','recentPerformance','scheduleConstraints','completionGoal']) delete profile[key]
    return { ...profile, ...input, updatedAt: Timestamp.fromDate(now),
      currentWeeklyDistanceMeters: currentWeeklyDistance, longestRecentRunDistanceMeters: longestRecentRunDistance,
      ...(recentPerformance && { recentPerformance: { completedOn: recentPerformance.completedOn,
        distanceMeters: recentPerformance.distance, durationSeconds: recentPerformance.duration } }) }
  } catch { throw invalid }
}
