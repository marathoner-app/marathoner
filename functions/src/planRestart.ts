import { createHash } from 'node:crypto'
import { Timestamp, type DocumentData, type DocumentReference, type Transaction } from 'firebase-admin/firestore'
import { HttpsError } from 'firebase-functions/v2/https'
import { canonicalJson } from '../../src/domain/materialCommands/contract.js'
import { developmentWeekPlanIds } from '../../src/domain/training/developmentWeekIds.js'
import { isIanaTimeZone, dateOnlyInTimeZone } from '../../src/domain/training/dates.js'
import { parseActivePlanState } from './firestorePlanApprovalStore.js'
import { weekdays } from '../../src/domain/training/rehearsalWeekCalendar.js'
import { restartProfile } from './restartProfile.js'

export type RestartRequest = { input: unknown; operation: string }
export interface PlanRestart {
  profile: DocumentData
  publish(planId: string, dates: string[]): void
}

const openings = {
  firstRuns: 'learnToRun', twoDay: 'trainingTwoDayWeek', return: 'trainingReturnWeek',
  base: 'trainingFirstBaseWeek', usual: 'trainingUsualWeek', fourDay: 'trainingFourDay',
  fiveDay: 'trainingFiveDayWeek', sevenDay: 'trainingSevenDay',
}
function stale(): never {
  throw new HttpsError('aborted', 'Your plan or profile changed. Reopen Plan and review your starting point again.')
}

// Personal paths have fixed document names. Free those names for future handoffs
// too, retaining each prior calendar, completion guard and link as a single unit.
async function retirement(tx: Transaction, owner: DocumentReference, currentId: string, now: Timestamp, opening: string) {
  const plans = owner.collection('plans')
  const records = owner.collection('internalRehearsals')
  const [all, prior] = await Promise.all([tx.get(plans), tx.get(records)])
  const active = all.docs.filter(d => d.get('status') === 'active')
  if (active.length !== 1 || active[0].id !== currentId || active[0].get('userId') !== owner.id) stale()
  const writes: (() => void)[] = []
  const reserved = new Set<string>(Object.values(developmentWeekPlanIds))
  if (!reserved.has(currentId)) writes.push(() => tx.update(active[0].ref, { status: 'archived', updatedAt: now }))
  const archiveId = records.doc().id
  for (const d of prior.docs) {
    if (!(d.id.startsWith('training') || d.id === 'learnToRun' || d.id === 'futurePlanGoal')) continue
    if (d.get('ownerId') !== owner.id) stale()
    writes.push(() => {
      tx.create(records.doc(`archived-${archiveId}-${d.id}`), d.data())
      if (d.id !== opening) tx.delete(d.ref)
    })
  }
  for (const plan of all.docs.filter(d => reserved.has(d.id))) {
    if (!['active', 'archived'].includes(plan.get('status')) || plan.get('developmentWeekSource') !== plan.id || plan.get('userId') !== owner.id) stale()
    const archive = plans.doc()
    const [workouts, linked] = await Promise.all([
      tx.get(plan.ref.collection('workouts')),
      tx.get(owner.collection('runs').where('plannedWorkoutPlanId', '==', plan.id)),
    ])
    const links = new Map(linked.docs.map(run => [run.get('plannedWorkoutId'), run]))
    if (links.size !== linked.size) stale()
    const guards = workouts.empty ? [] : await tx.getAll(...workouts.docs.map(w => w.ref.collection('completionState').doc('current')))
    for (const [i, workout] of workouts.docs.entries()) {
      const guard = guards[i]
      const run = links.get(workout.id)
      const dest = archive.collection('workouts').doc(workout.id)
      if (workout.get('planId') !== plan.id || workout.get('userId') !== owner.id ||
          guard.exists !== !!run || (run && (workout.get('status') !== 'completed' || run.get('userId') !== owner.id || guard.get('userId') !== owner.id ||
          guard.get('planId') !== plan.id || guard.get('plannedWorkoutId') !== workout.id || guard.get('completedRunId') !== run.id))) stale()
      links.delete(workout.id)
      writes.push(() => {
        tx.create(dest, { ...workout.data(), planId: archive.id })
        tx.delete(workout.ref)
        if (run) {
          tx.update(run.ref, { plannedWorkoutPlanId: archive.id, updatedAt: now })
          tx.create(dest.collection('completionState').doc('current'), { ...guard.data(), planId: archive.id })
          tx.delete(guard.ref)
        }
      })
    }
    if (links.size) stale()
    writes.push(() => {
      tx.create(archive, { ...plan.data(), status: 'archived', updatedAt: now })
      tx.delete(plan.ref)
    })
  }
  return () => { for (const write of writes) write() }
}

type Request = { action: 'load' } | { action: 'save'; requestId: string; expectedRevision: number; mutation: unknown }
export async function withPlanRestart<T>(
  tx: Transaction, owner: DocumentReference, restart: RestartRequest, request: Request, now: Date,
  work: (context: PlanRestart) => Promise<T>,
): Promise<T> {
  const { operation, input } = restart
  if (!Object.hasOwn(openings, operation) || !input || typeof input !== 'object' ||
      !('planId' in input && 'revision' in input && 'profileUpdatedAt' in input && 'draft' in input && 'today' in input) ||
      Object.keys(input).length !== 5) stale()
  const marker = owner.collection('internalRehearsals').doc('latestRestart')
  const [profile, state, last] = await tx.getAll(owner, owner.collection('planState').doc('active'), marker)
  const pointer = parseActivePlanState(state.data(), owner.id)
  const digest = createHash('sha256').update(canonicalJson([restart, request])).digest('hex')
  if (request.action === 'save' && last.get('requestId') === request.requestId) {
    if (last.get('digest') !== digest || last.get('revision') !== pointer?.activePlanRevision) stale()
    return last.get('result') as T
  }
  const data = profile.data()
  if (!pointer || pointer.activePlanId !== input.planId || pointer.activePlanRevision !== input.revision ||
      !data || data.userId !== owner.id || !(data.updatedAt instanceof Timestamp) ||
      data.updatedAt.toDate().toISOString() !== input.profileUpdatedAt || !isIanaTimeZone(data.timeZone) ||
      input.today !== dateOnlyInTimeZone(now, data.timeZone)) stale()
  const next = restartProfile(data, input.draft, now)
  const save = request.action === 'save'
  const stamp = Timestamp.fromDate(now)
  if (save && (request.expectedRevision !== 0 || now.getTime() <= state.get('approvedAt').toMillis())) stale()
  const retire = save ? await retirement(tx, owner, pointer.activePlanId, stamp, openings[operation as keyof typeof openings]) : null
  let published = false
  const result = await work({ profile: next, publish(planId, dates) {
    if (!retire || published || !planId || !dates.length || dates.some(date =>
      !next.availableTrainingDays.includes(weekdays[new Date(date).getUTCDay()]))) stale()
    retire()
    tx.set(owner, next)
    published = true
  } })
  if (save) {
    if (!published) stale()
    tx.set(marker, { ownerId: owner.id, requestId: request.requestId, digest, result, revision: pointer.activePlanRevision + 1 })
  }
  return result
}
