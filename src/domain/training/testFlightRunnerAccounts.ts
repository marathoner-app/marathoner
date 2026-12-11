// Reserved Firebase Auth UIDs assigned by the beta operator to fictional accounts.
export function isTestFlightRunnerAccount(uid: unknown): boolean {
  return uid === 'beta-959-beginner' || uid === 'beta-959-established'
}

export type TestFlightWeekOperation = 'firstRuns' | 'base' | 'fiveDay' | 'weeklyCheck' | 'nextWeek'
