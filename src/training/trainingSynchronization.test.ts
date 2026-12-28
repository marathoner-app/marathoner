import { describe, expect, it } from 'vitest'
import {
  createPlannedWorkoutId,
  createCompletedRunId,
  createDateOnly,
  createDistanceMeters,
  createDurationSeconds,
  createIanaTimeZone,
  createTrainingPlanId,
  createUserId,
  createUtcDateTime,
  type ActivePlanState,
  type CompletedRun,
  type TrainingPlan,
  type UserId,
} from '../domain/training'
import {
  createTrainingSynchronizationKernel,
  reduceTrainingSynchronization,
  type CreateTrainingSynchronizationKernelOptions,
  type TrainingSourceSnapshotEvent,
  type TrainingSynchronizationEvent,
  type TrainingSynchronizationKernel,
} from './trainingSynchronization'

const ownerId = createUserId('owner-1')
const replacementOwnerId = createUserId('owner-2')
const sessionGeneration = 4
const createdAt = createUtcDateTime('2026-10-08T10:00:00Z')
const updatedAt = createUtcDateTime('2026-10-08T10:30:00Z')

const plan: TrainingPlan = {
  id: createTrainingPlanId('plan-1'),
  userId: ownerId,
  name: 'First marathon',
  startDate: createDateOnly('2026-10-12'),
  targetRaceDate: createDateOnly('2027-04-18'),
  status: 'active',
  createdAt,
  updatedAt,
}

const replacementPlan: TrainingPlan = {
  ...plan,
  id: createTrainingPlanId('plan-2'),
  userId: replacementOwnerId,
  name: 'Replacement owner plan',
}

const activePlanState: ActivePlanState = {
  userId: ownerId,
  activePlanId: plan.id,
  activePlanRevision: 1,
  approvedAt: createdAt,
  updatedAt,
}

const run: CompletedRun = {
  id: createCompletedRunId('run-1'),
  userId: ownerId,
  startedAt: createUtcDateTime('2026-10-08T08:00:00Z'),
  timeZone: createIanaTimeZone('America/Los_Angeles'),
  distance: createDistanceMeters(5000),
  duration: createDurationSeconds(1800),
  createdAt,
  updatedAt,
}

const observedAt = {
  profile: createUtcDateTime('2026-10-08T12:00:01Z'),
  activePlanState: createUtcDateTime('2026-10-08T12:00:02Z'),
  plans: createUtcDateTime('2026-10-08T12:00:03Z'),
  workouts: createUtcDateTime('2026-10-08T12:00:04Z'),
  runs: createUtcDateTime('2026-10-08T12:00:05Z'),
  shoes: createUtcDateTime('2026-10-08T12:00:06Z'),
} as const

type ProfileSourceEvent = Extract<
  TrainingSourceSnapshotEvent,
  { readonly source: 'profile' }
>
type PlansSourceEvent = Extract<
  TrainingSourceSnapshotEvent,
  { readonly source: 'plans' }
>
type ActivePlanStateSourceEvent = Extract<
  TrainingSourceSnapshotEvent,
  { readonly source: 'activePlanState' }
>
type WorkoutsSourceEvent = Extract<
  TrainingSourceSnapshotEvent,
  { readonly source: 'workouts' }
>
type RunsSourceEvent = Extract<
  TrainingSourceSnapshotEvent,
  { readonly source: 'runs' }
>
type ShoesSourceEvent = Extract<
  TrainingSourceSnapshotEvent,
  { readonly source: 'shoes' }
>

type SourceEventTuple = readonly [
  ProfileSourceEvent,
  ActivePlanStateSourceEvent,
  PlansSourceEvent,
  WorkoutsSourceEvent,
  RunsSourceEvent,
  ShoesSourceEvent,
]

interface SourceEventsOptions {
  readonly eventOwnerId?: UserId
  readonly eventSessionGeneration?: number
  readonly origin?: 'cache' | 'server'
  readonly hasPendingWrites?: boolean
  readonly plans?: readonly TrainingPlan[]
  readonly runs?: readonly CompletedRun[]
  readonly activePlanState?: ActivePlanState | null
}

function sourceEvents({
  eventOwnerId = ownerId,
  eventSessionGeneration = sessionGeneration,
  origin = 'server',
  hasPendingWrites = false,
  plans = [],
  runs = [],
  activePlanState: state = null,
}: SourceEventsOptions = {}): SourceEventTuple {
  const session = {
    ownerId: eventOwnerId,
    sessionGeneration: eventSessionGeneration,
  }
  const metadata = { origin, hasPendingWrites }

  return [
    {
      ...session,
      ...metadata,
      type: 'source_snapshot',
      source: 'profile',
      value: null,
      observedAt: observedAt.profile,
    },
    {
      ...session,
      ...metadata,
      type: 'source_snapshot',
      source: 'activePlanState',
      value: state,
      observedAt: observedAt.activePlanState,
    },
    {
      ...session,
      ...metadata,
      type: 'source_snapshot',
      source: 'plans',
      value: plans,
      observedAt: observedAt.plans,
    },
    {
      ...session,
      ...metadata,
      type: 'source_snapshot',
      source: 'workouts',
      value: [],
      observedAt: observedAt.workouts,
    },
    {
      ...session,
      ...metadata,
      type: 'source_snapshot',
      source: 'runs',
      value: runs,
      observedAt: observedAt.runs,
    },
    {
      ...session,
      ...metadata,
      type: 'source_snapshot',
      source: 'shoes',
      value: [],
      observedAt: observedAt.shoes,
    },
  ]
}

function applyEvents(
  kernel: TrainingSynchronizationKernel,
  events: readonly TrainingSynchronizationEvent[],
): TrainingSynchronizationKernel {
  return events.reduce(reduceTrainingSynchronization, kernel)
}

function currentKernel(
  options: Partial<CreateTrainingSynchronizationKernelOptions> = {},
): TrainingSynchronizationKernel {
  return applyEvents(
    createTrainingSynchronizationKernel({
      ownerId,
      sessionGeneration,
      ...options,
    }),
    sourceEvents(),
  )
}

it('keeps the last calendar visible while a second device restarts the same path', () => {
  const id = createTrainingPlanId('development-learn-to-run')
  const events = sourceEvents({
    activePlanState: { ...activePlanState, activePlanId: id, approvedAt: createdAt },
    plans: [{ ...plan, id }],
  })
  const outing = { userId: ownerId, id: createPlannedWorkoutId('outing-2026-10-12'), planId: id,
    scheduledDate: plan.startDate, status: 'planned', phase: 'learn_to_run', kind: 'walk_run',
    targetDuration: createDurationSeconds(900), createdAt, updatedAt: createdAt } as const
  const current = applyEvents(currentKernel(), [...events, { ...events[3], value: [outing] }])
  expect(current.state).toMatchObject({ snapshot: { workouts: [outing] } })
  const incoming = sourceEvents({
    activePlanState: { ...activePlanState, activePlanId: id, approvedAt: updatedAt, activePlanRevision: 2 },
    plans: [{ ...plan, id, createdAt: updatedAt }],
  })
  const next = { ...outing, createdAt: updatedAt, updatedAt, targetDuration: createDurationSeconds(1200) }
  for (const order of [[incoming[1], incoming[2]], [incoming[2], incoming[1]]]) {
    const partial = applyEvents(current, [...order, { ...events[3], value: [] }])
    expect(partial.state).toMatchObject({ snapshot: { workouts: [outing] } })
    const synced = applyEvents(partial, [{ ...events[3], value: [next] }])
    expect(synced.state).toMatchObject({ snapshot: { workouts: [next] } })
  }
})

function sessionEvent<Event extends object>(event: Event) {
  return { ownerId, sessionGeneration, ...event }
}

describe('training synchronization kernel', () => {
  it('publishes the ready plan before secondary history sources finish', () => {
    const events = sourceEvents()
    const planNotReady = applyEvents(
      createTrainingSynchronizationKernel({ ownerId, sessionGeneration }),
      events.slice(0, 3),
    )

    expect(planNotReady.state).toEqual({
      status: 'loading',
      ownerId,
      sessionGeneration,
    })

    const planReady = reduceTrainingSynchronization(planNotReady, events[3])

    expect(planReady.state.status).toBe('stale')
    if (planReady.state.status !== 'stale') return
    expect(planReady.state.snapshot).toMatchObject({
      ownerId,
      profile: null,
      activePlanState: null,
      plans: [],
      workouts: [],
      runs: [],
      shoes: [],
    })
    expect(planReady.state.reasons).toContain('feature_incomplete')

    const runsReady = reduceTrainingSynchronization(planReady, events[4])
    expect(runsReady.state.status).toBe('stale')

    const complete = reduceTrainingSynchronization(runsReady, events[5])

    expect(complete.state.status).toBe('current')
    if (complete.state.status !== 'current') return
    expect(complete.state.snapshot).toMatchObject({
      ownerId,
      profile: null,
      activePlanState: null,
      plans: [],
      workouts: [],
      runs: [],
      shoes: [],
    })
    expect(complete.state.freshness).toEqual({
      connected: true,
      hasCacheOnlySources: false,
      hasPendingWrites: false,
      lastServerConfirmedAt: observedAt.shoes,
    })
    expect(complete.state.serverConfirmedAt).toBe(observedAt.shoes)
  })

  it('publishes complete cache data as stale until every source is server-confirmed', () => {
    const cached = applyEvents(
      createTrainingSynchronizationKernel({ ownerId, sessionGeneration }),
      sourceEvents({ origin: 'cache', plans: [plan] }),
    )

    expect(cached.state.status).toBe('stale')
    if (cached.state.status !== 'stale') return
    expect(cached.state.reasons).toContain('cache_only')
    expect(cached.state.snapshot.plans).toEqual([plan])
    expect(cached.state.freshness.lastServerConfirmedAt).toBeNull()

    const current = applyEvents(cached, sourceEvents({ plans: [plan] }))

    expect(current.state.status).toBe('current')
    if (current.state.status !== 'current') return
    expect(current.state.freshness.hasCacheOnlySources).toBe(false)
    expect(current.state.serverConfirmedAt).toBe(observedAt.shoes)
  })

  it('keeps a partial source readable but stale until the full source arrives', () => {
    const events = sourceEvents({ plans: [plan] })
    const partialWorkouts: WorkoutsSourceEvent = {
      ...events[3],
      completeForCurrentConnection: false,
    }
    const partial = applyEvents(
      createTrainingSynchronizationKernel({ ownerId, sessionGeneration }),
      [...events.slice(0, 3), partialWorkouts, ...events.slice(4)],
    )

    expect(partial.state.status).toBe('stale')
    if (partial.state.status !== 'stale') return
    expect(partial.state.snapshot.plans).toEqual([plan])
    expect(partial.state.reasons).toContain('feature_incomplete')

    const complete = reduceTrainingSynchronization(partial, events[3])

    expect(complete.state.status).toBe('current')
    if (complete.state.status !== 'current') return
    expect(complete.state.snapshot.plans).toEqual([plan])
  })

  it('keeps the authoritative active-plan revision in the synchronized snapshot', () => {
    const synchronized = applyEvents(
      createTrainingSynchronizationKernel({ ownerId, sessionGeneration }),
      sourceEvents({ activePlanState, plans: [plan] }),
    )

    expect(synchronized.state.status).toBe('current')
    if (synchronized.state.status !== 'current') return
    expect(synchronized.state.snapshot.activePlanState).toEqual(
      activePlanState,
    )
  })

  it('does not replace the last safe snapshot with pending local writes', () => {
    const initial = currentKernel()
    const pending = reduceTrainingSynchronization(initial, {
      ...sessionEvent({}),
      type: 'source_snapshot',
      source: 'runs',
      value: [run],
      origin: 'cache',
      hasPendingWrites: true,
      observedAt: createUtcDateTime('2026-10-08T12:01:00Z'),
    })

    expect(pending.state.status).toBe('stale')
    if (pending.state.status !== 'stale') return
    expect(pending.state.reasons).toContain('pending_writes')
    expect(pending.state.snapshot.runs).toEqual([])
    expect(pending.state.freshness.hasPendingWrites).toBe(true)

    const confirmed = reduceTrainingSynchronization(pending, {
      ...sessionEvent({}),
      type: 'source_snapshot',
      source: 'runs',
      value: [run],
      origin: 'server',
      hasPendingWrites: false,
      observedAt: createUtcDateTime('2026-10-08T12:02:00Z'),
    })

    expect(confirmed.state.status).toBe('current')
    if (confirmed.state.status !== 'current') return
    expect(confirmed.state.snapshot.runs).toEqual([run])
  })

  it('ignores late pending metadata for an already confirmed source revision', () => {
    const confirmed = reduceTrainingSynchronization(currentKernel(), {
      ...sessionEvent({}),
      type: 'source_snapshot',
      source: 'runs',
      value: [run],
      origin: 'server',
      hasPendingWrites: false,
      observedAt: createUtcDateTime('2026-10-08T12:02:00Z'),
    })

    expect(confirmed.state.status).toBe('current')

    const latePendingMetadata = reduceTrainingSynchronization(confirmed, {
      ...sessionEvent({}),
      type: 'source_snapshot',
      source: 'runs',
      value: [run],
      origin: 'cache',
      hasPendingWrites: true,
      observedAt: createUtcDateTime('2026-10-08T12:03:00Z'),
    })

    expect(latePendingMetadata.state.status).toBe('current')
    if (latePendingMetadata.state.status !== 'current') return
    expect(latePendingMetadata.state.snapshot.runs).toEqual([run])
    expect(latePendingMetadata.state.freshness.hasPendingWrites).toBe(false)
    expect(latePendingMetadata.state.serverConfirmedAt).toBe(
      createUtcDateTime('2026-10-08T12:02:00Z'),
    )
  })

  it('requires fresh server evidence from every source after reconnecting', () => {
    const disconnected = reduceTrainingSynchronization(currentKernel(), {
      ...sessionEvent({}),
      type: 'connection_changed',
      connected: false,
    })

    expect(disconnected.state.status).toBe('stale')
    if (disconnected.state.status !== 'stale') return
    expect(disconnected.state.reasons).toContain('disconnected')

    const reconnecting = reduceTrainingSynchronization(disconnected, {
      ...sessionEvent({}),
      type: 'connection_changed',
      connected: true,
    })

    expect(reconnecting.state.status).toBe('stale')
    if (reconnecting.state.status !== 'stale') return
    expect(reconnecting.state.reasons).toContain('reconnecting')

    const refreshedExceptShoes = applyEvents(
      reconnecting,
      sourceEvents().slice(0, -1),
    )
    expect(refreshedExceptShoes.state.status).toBe('stale')

    const refreshed = reduceTrainingSynchronization(
      refreshedExceptShoes,
      sourceEvents()[5],
    )
    expect(refreshed.state.status).toBe('current')
  })

  it('preserves the snapshot through a source error and a deterministic retry', () => {
    const failed = reduceTrainingSynchronization(currentKernel(), {
      ...sessionEvent({}),
      type: 'source_error',
      source: 'runs',
      message: 'Runs are temporarily unavailable.',
      recoverable: true,
    })

    expect(failed.state.status).toBe('error')
    if (failed.state.status !== 'error') return
    expect(failed.state.snapshot?.runs).toEqual([])
    expect(failed.state.recoverable).toBe(true)

    const retrying = reduceTrainingSynchronization(failed, {
      ...sessionEvent({}),
      type: 'retry',
    })

    expect(retrying.state.status).toBe('stale')
    if (retrying.state.status !== 'stale') return
    expect(retrying.state.reasons).toContain('reconnecting')

    const recovered = applyEvents(retrying, sourceEvents())
    expect(recovered.state.status).toBe('current')
  })

  it('settles saving only after the command-specific predicate converges', () => {
    const initial = currentKernel({
      isFeatureComplete: (snapshot, context) =>
        context.activeCommandId === null || snapshot.runs.length === 1,
    })
    const saving = reduceTrainingSynchronization(initial, {
      ...sessionEvent({}),
      type: 'saving_started',
      commandId: 'save-run-1',
    })

    expect(saving.state.status).toBe('saving')

    const unrelatedUpdate = reduceTrainingSynchronization(saving, {
      ...sourceEvents()[2],
      value: [plan],
      observedAt: createUtcDateTime('2026-10-08T12:01:00Z'),
    })
    expect(unrelatedUpdate.state.status).toBe('saving')

    const converged = reduceTrainingSynchronization(unrelatedUpdate, {
      ...sourceEvents()[4],
      value: [run],
      observedAt: createUtcDateTime('2026-10-08T12:02:00Z'),
    })

    expect(converged.state.status).toBe('current')
    if (converged.state.status !== 'current') return
    expect(converged.state.snapshot.runs).toEqual([run])
  })

  it('keeps default saving fail-closed when an unrelated update arrives', () => {
    const saving = reduceTrainingSynchronization(currentKernel(), {
      ...sessionEvent({}),
      type: 'saving_started',
      commandId: 'save-without-convergence-predicate',
    })

    const unrelatedUpdate = reduceTrainingSynchronization(saving, {
      ...sourceEvents()[2],
      value: [plan],
      observedAt: createUtcDateTime('2026-10-08T12:01:00Z'),
    })

    expect(unrelatedUpdate.state.status).toBe('saving')
    if (unrelatedUpdate.state.status !== 'saving') return
    expect(unrelatedUpdate.state.commandId).toBe(
      'save-without-convergence-predicate',
    )
    expect(unrelatedUpdate.state.snapshot.plans).toEqual([])
  })

  it('uses the pluggable predicate before publishing an initial snapshot', () => {
    const incomplete = applyEvents(
      createTrainingSynchronizationKernel({
        ownerId,
        sessionGeneration,
        isFeatureComplete: (snapshot) => snapshot.plans.length === 1,
      }),
      sourceEvents(),
    )

    expect(incomplete.state.status).toBe('loading')

    const complete = reduceTrainingSynchronization(incomplete, {
      ...sourceEvents()[2],
      value: [plan],
    })
    expect(complete.state.status).toBe('current')
  })

  it('preserves the last complete snapshot when a later candidate is incomplete', () => {
    let featureReady = true
    const initial = currentKernel({
      isFeatureComplete: () => featureReady,
    })
    featureReady = false

    const incomplete = reduceTrainingSynchronization(initial, {
      ...sourceEvents()[2],
      value: [plan],
      observedAt: createUtcDateTime('2026-10-08T12:01:00Z'),
    })

    expect(incomplete.state.status).toBe('stale')
    if (incomplete.state.status !== 'stale') return
    expect(incomplete.state.reasons).toContain('feature_incomplete')
    expect(incomplete.state.snapshot.plans).toEqual([])
  })

  it('represents a conflict without discarding the visible snapshot', () => {
    const conflicted = reduceTrainingSynchronization(currentKernel(), {
      ...sessionEvent({}),
      type: 'conflict',
      commandId: 'save-plan-1',
      message: 'The training plan changed on another device.',
    })

    expect(conflicted.state.status).toBe('conflict')
    if (conflicted.state.status !== 'conflict') return
    expect(conflicted.state.snapshot.ownerId).toBe(ownerId)
    expect(conflicted.state.commandId).toBe('save-plan-1')

    const retrying = reduceTrainingSynchronization(conflicted, {
      ...sessionEvent({}),
      type: 'retry',
    })
    expect(retrying.state.status).toBe('stale')
    if (retrying.state.status !== 'stale') return
    expect(retrying.state.reasons).toContain('reconnecting')
  })

  it('ignores callbacks from the ended owner and from an older generation', () => {
    const oldSession = applyEvents(
      createTrainingSynchronizationKernel({ ownerId, sessionGeneration }),
      sourceEvents({ plans: [plan] }),
    )
    expect(oldSession.state.status).toBe('current')

    const replacementSession = createTrainingSynchronizationKernel({
      ownerId: replacementOwnerId,
      sessionGeneration: sessionGeneration + 1,
    })
    const endedOwnerCallback = sourceEvents({ activePlanState })[1]
    const ignoredOwner = reduceTrainingSynchronization(
      replacementSession,
      endedOwnerCallback,
    )
    expect(ignoredOwner).toBe(replacementSession)

    const olderGenerationCallback: PlansSourceEvent = {
      ...sourceEvents({
        eventOwnerId: replacementOwnerId,
        eventSessionGeneration: sessionGeneration,
        plans: [replacementPlan],
      })[2],
    }
    const ignoredGeneration = reduceTrainingSynchronization(
      replacementSession,
      olderGenerationCallback,
    )
    expect(ignoredGeneration).toBe(replacementSession)

    const replacementCache = applyEvents(
      replacementSession,
      sourceEvents({
        eventOwnerId: replacementOwnerId,
        eventSessionGeneration: sessionGeneration + 1,
        origin: 'cache',
      }),
    )

    expect(replacementCache.state.status).toBe('stale')
    if (replacementCache.state.status !== 'stale') return
    expect(replacementCache.state.snapshot.ownerId).toBe(replacementOwnerId)
    expect(replacementCache.state.snapshot.plans).toEqual([])
  })

  it('rejects invalid session generations', () => {
    expect(() =>
      createTrainingSynchronizationKernel({
        ownerId,
        sessionGeneration: -1,
      }),
    ).toThrow(/non-negative integer/)
  })
})
