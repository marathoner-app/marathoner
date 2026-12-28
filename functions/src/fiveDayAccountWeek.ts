import {
  isFiveDayAccountMutation,
  fitsFiveDayTrainingStart,
  restoreFiveDayAccountWeek,
  nextFiveDayAccountWeek,
} from '../../src/domain/training/fiveDayAccountWeek.js'
import { optionalConflicts } from '../../src/domain/training/fiveDayOptional.js'
import { HttpsError } from 'firebase-functions/v2/https'
import { fiveDayCalendar, publishDevelopmentWeek } from './publishDevelopmentWeek.js'
import { fiveDayWeekScope, requireOptionalRunAccess } from './fiveDayWeekScope.js'
import { executeRehearsalPlan, personalCalendarEnabled, type RehearsalPlanCall } from './rehearsalPlanStore.js'

export function executeFiveDayAccountWeek(call: RehearsalPlanCall) {
  const scope = fiveDayWeekScope(call)
  return executeRehearsalPlan(scope.request, {
    document: scope.plan,
    decode: scope.decodePlan,
    isMutation: isFiveDayAccountMutation,
    next(current, mutation, today, _readSource, profile) {
      if ((mutation.kind === 'startTraining') !== scope.training) {
        throw new HttpsError('invalid-argument', 'Choose the training week shown in this calendar.')
      }
      if (mutation.kind === 'startTraining' && mutation.weeklyMiles === 30 &&
          !personalCalendarEnabled(call)) {
        throw new HttpsError('permission-denied', 'The retained-mileage option requires the local emulator.')
      }
      if (mutation.kind === 'startTraining' && (!profile || profile.userId !== call.ownerId ||
        !fitsFiveDayTrainingStart({
          experienceLevel: profile.experienceLevel, currentWeeklyDistance: profile.currentWeeklyDistanceMeters,
          currentRunningFrequencyDaysPerWeek: profile.currentRunningFrequencyDaysPerWeek,
          longestRecentRunDistance: profile.longestRecentRunDistanceMeters,
          availableTrainingDays: profile.availableTrainingDays, preferredLongRunDay: profile.preferredLongRunDay,
        }, mutation.weeklyMiles))) {
        throw new HttpsError('failed-precondition', 'Review your saved routine and available days before accepting this five-day week.')
      }
      if (mutation.kind === 'startTraining' && mutation.optionalDays) {
        requireOptionalRunAccess(call, scope.training)
        const conflicts = optionalConflicts(mutation.reviewedWeekStart, mutation.optionalDays, mutation.elapsedMinutesPerMile,
          today, profile?.availableTrainingDays)
        if (conflicts.length) throw new HttpsError('failed-precondition', conflicts.join(' '))
      }
      return nextFiveDayAccountWeek(current, mutation, today)
    },
    publish: scope.training ? (tx, owner, plan, now, _action, _previous, _id, restart) =>
      publishDevelopmentWeek(tx, owner, fiveDayCalendar(restoreFiveDayAccountWeek(plan)), now, restart) : undefined,
  })
}
