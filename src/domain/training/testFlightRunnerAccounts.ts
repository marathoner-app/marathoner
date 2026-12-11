// Reserved Firebase Auth UIDs assigned by the beta operator to fictional accounts.
export function isTwoDayTestFlightAccount(uid: unknown): boolean {
  return uid === 'beta-967-two-day'
}

export function isTestFlightRunnerAccount(uid: unknown): boolean {
  return uid === 'beta-959-beginner' || uid === 'beta-959-established' || isTwoDayTestFlightAccount(uid)
}

export type TestFlightWeekOperation = 'twoDay' | 'firstRuns' | 'base' | 'fiveDay' | 'weeklyCheck' | 'nextWeek'
