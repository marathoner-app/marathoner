import {
  acceptedFirstBaseWeek,
  acceptedFirstBaseWeekCheck,
  decodeSavedFirstBaseWeek,
  isFirstBaseWeekMutation,
} from '../../src/domain/training/firstBaseWeekAccount.js'
import { canonicalJson } from '../../src/domain/materialCommands/contract.js'
import { decodeSavedLearnToRun, evaluateLearnToRun, learnToRunBaseHandoff, learnToRunHandoffIsCurrent } from '../../src/domain/training/learnToRun.js'
import { HttpsError } from 'firebase-functions/v2/https'
import { baseWeekCalendar, publishDevelopmentWeek } from './publishDevelopmentWeek.js'
import { executeRehearsalPlan, personalCalendarEnabled, trainingWeekScope, type RehearsalPlanCall } from './rehearsalPlanStore.js'

export function executeFirstBaseWeek(call: RehearsalPlanCall) {
  const { training, request } = trainingWeekScope(call)
  return executeRehearsalPlan(request, {
    document: training ? 'trainingFirstBaseWeek' : 'firstBaseWeek',
    decode(value) {
      const saved = decodeSavedFirstBaseWeek(value)
      if (Boolean(saved.source) !== training) throw new Error('The saved base week belongs to another calendar.')
      return saved
    },
    isMutation: isFirstBaseWeekMutation,
    fallbackTimeZone: (mutation) => mutation.deviceTimeZone,
    async next(current, mutation, today, readSource, profile) {
      const reviewDate = 'acceptance' in mutation ? mutation.acceptance.reviewDate : mutation.reviewDate
      if (reviewDate !== today) {
        throw new Error('The check-in date has changed. Review your recent weeks and preview the dates again.')
      }
      if ('check' in mutation) {
        if (!current) throw new Error('Accept a first base week before reviewing its outings.')
        return acceptedFirstBaseWeekCheck(current, mutation.check, today)
      }
      if (current?.source) {
        throw new HttpsError('failed-precondition', 'Your base-building week is active. Open Training Check to review it.')
      }
      if (current?.followUp) {
        throw new Error('A follow-up is already saved for this base week. Reopen your saved schedule.')
      }
      const { source } = mutation.acceptance
      if (Boolean(source) !== training) throw new HttpsError('invalid-argument', 'Choose the base week shown in this calendar.')
      if (source && 'kind' in source) {
        const { outings } = mutation.acceptance.input
        if (!personalCalendarEnabled(call, true) || profile?.experienceLevel !== 'consistent' ||
            profile.currentRunningFrequencyDaysPerWeek !== 3 || !Array.isArray(profile.availableTrainingDays) ||
            profile.userId !== call.ownerId || outings.some(outing => !profile.availableTrainingDays.includes(outing.day))) {
          throw new HttpsError('failed-precondition', 'Review your available training days before accepting this week.')
        }
        if (await readSource('learnToRun', decodeSavedLearnToRun)) {
          throw new HttpsError('failed-precondition', 'Check in on your current run/walk week before moving to base building.')
        }
      } else if (source) {
        let starter = await readSource('learnToRun', decodeSavedLearnToRun)
        if (!starter || starter.revision !== source.starterRevision) {
          throw new HttpsError('aborted', 'Your run/walk week changed. Reopen it and review the base week again.')
        }
        if (source.pendingCheck) {
          const decision = evaluateLearnToRun(starter, source.pendingCheck, today)
          if (decision.kind === 'hold') throw new Error(decision.reason)
          starter = decision.plan
        }
        if (!learnToRunHandoffIsCurrent(starter, today)) {
          throw new HttpsError('failed-precondition', 'Check in on your recent run/walk training before starting a new base week.')
        }
        if (!starter.baseCheckAvailable || canonicalJson(learnToRunBaseHandoff(starter).weeks) !== canonicalJson(source.weeks)) {
          throw new HttpsError('failed-precondition', 'Review the comfortable weeks credited in your run/walk training.')
        }
      }
      return acceptedFirstBaseWeek(mutation.acceptance, (current?.revision ?? 0) + 1)
    },
    async publish(tx, owner, plan, now, _action, _previous, _id, restart) {
      if (plan.source) await publishDevelopmentWeek(tx, owner, baseWeekCalendar(plan), now, restart)
    },
  })
}
