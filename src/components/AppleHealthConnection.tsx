import { useEffect, useState } from 'react'

import {
  connectHealthKit,
  disconnectHealthKit,
  getHealthKitConnectionState,
  synchronizeHealthKit,
  type HealthKitAccountScope,
  type HealthKitConnectionState,
  type HealthKitImportSummary,
} from '../services/healthKitImport'

export type ReviewHeldOuting = (outings: NonNullable<HealthKitImportSummary["heldOutings"]>, index: number) => void

interface AppleHealthConnectionProps {
  onReview?: ReviewHeldOuting
  accountScope: HealthKitAccountScope
}

type PendingOperation = 'connect' | 'synchronize' | 'disconnect' | null

function summaryMessage(summary: HealthKitImportSummary): string {
  const changed = summary.created + summary.updated + summary.deleted
  if (summary.failed || summary.reviewRequired) {
    return [
      changed + (changed === 1 ? ' workout change was saved.' : ' workout changes were saved.'),
      summary.failed && summary.failed + ' could not be saved and can be tried again.',
      summary.reviewRequired && 'Marathoner held back ' + summary.reviewRequired +
        (summary.reviewRequired === 1 ? ' possible duplicate' : ' possible duplicates') + ', so no second run was added.',
    ].filter(Boolean).join(' ')
  }
  if (changed > 0) {
    return `${changed} Apple Health workout ${changed === 1 ? 'change is' : 'changes are'} now in Marathoner.`
  }
  if (summary.skipped > 0) {
    return 'No complete running workouts were available to import.'
  }
  return 'No new Apple Health workout changes were found.'
}

const initialState: HealthKitConnectionState = {
  availability: 'web',
  monitoring: false,
  authorizationRequestStatus: 'unknown',
}

export default function AppleHealthConnection({
  accountScope, onReview,
}: AppleHealthConnectionProps) {
  const [connection, setConnection] = useState(initialState)
  const [loading, setLoading] = useState(true)
  const [pending, setPending] = useState<PendingOperation>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [review, setReview] = useState<HealthKitImportSummary | null>(null)
  const [error, setError] = useState<string | null>(null)

  const refresh = async () => {
    setConnection(await getHealthKitConnectionState(accountScope))
  }

  useEffect(() => {
    let active = true
    void getHealthKitConnectionState(accountScope)
      .then((state) => {
        if (active) setConnection(state)
      })
      .catch(() => {
        if (active) setError('Marathoner could not check Apple Health right now.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [accountScope])

  const run = async (
    operation: Exclude<PendingOperation, null>,
    action: () => Promise<HealthKitImportSummary | void>,
  ) => {
    setPending(operation)
    setMessage(null)
    setReview(null)
    setError(null)
    try {
      const summary = await action()
      if (summary) {
        setMessage(summaryMessage(summary))
        setReview(summary.reviewRequired ? summary : null)
      }
      await refresh()
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : 'Marathoner could not update Apple Health right now.',
      )
    } finally {
      setPending(null)
    }
  }

  const busy = pending !== null

  return (
    <section
      className="apple-health-section"
      aria-labelledby="apple-health-heading"
    >
      <h3 id="apple-health-heading">Apple Health workouts</h3>
      {loading ? (
        <p role="status">Checking this iPhone...</p>
      ) : connection.availability === 'web' ? (
        <p>
          Apple Health connection is available in the Marathoner app on iPhone.
        </p>
      ) : connection.availability === 'unavailable' ? (
        <p>Apple Health workout access is not available on this device.</p>
      ) : connection.availability === 'disconnected' ? (
        <>
          <p>
            Import completed running workouts from the last 30 days, then keep
            new runs in sync. Marathoner reads workout time, duration, distance,
            source, and available workout heart-rate summaries. It does not
            write to Apple Health, retain raw heart-rate samples, or read
            all-day health data.
          </p>
          <p className="apple-health-privacy-note">
            Apple lets you choose which workout access to allow. Marathoner
            cannot see whether an individual read permission was denied.
          </p>
          <button
            type="button"
            className="apple-health-primary"
            disabled={busy}
            onClick={() => void run('connect', () => connectHealthKit(accountScope))}
          >
            {pending === 'connect' ? 'Opening Apple Health...' : 'Connect Apple Health'}
          </button>
        </>
      ) : (
        <>
          <p>
            Marathoner requested Apple Health workout access and enabled
            monitoring on this iPhone. This device state does not confirm that
            every prior workout is already saved in this Marathoner account.
          </p>
          <p className="apple-health-privacy-note">
            If an expected run does not appear, use Check for runs now. Then open
            the Health app, tap your profile picture, and choose Apps and
            Marathoner to review workout and heart-rate access.
          </p>
          {connection.authorizationRequestStatus === 'should_request' && (
            <div className="apple-health-permission-update">
              <p>
                Allow workout heart rate to add available average and maximum
                values to imported runs. Marathoner will safely recheck the
                recent workout window without creating duplicate runs.
              </p>
              <button
                type="button"
                className="apple-health-primary"
                disabled={busy}
                onClick={() =>
                  void run('connect', () => connectHealthKit(accountScope))
                }
              >
                {pending === 'connect'
                  ? 'Opening Apple Health...'
                  : 'Allow workout heart rate'}
              </button>
            </div>
          )}
          <div className="apple-health-actions">
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                void run('synchronize', () => synchronizeHealthKit(accountScope))
              }
            >
              {pending === 'synchronize' ? 'Checking for runs...' : 'Check for runs now'}
            </button>
            <button
              type="button"
              className="apple-health-disconnect"
              disabled={busy}
              onClick={() =>
                void run('disconnect', () => disconnectHealthKit(accountScope))
              }
            >
              {pending === 'disconnect' ? 'Stopping import...' : 'Stop importing on this iPhone'}
            </button>
          </div>
        </>
      )}
      {message && <p role="status">{message}</p>}
      {review && (
        <div className="apple-health-actions">
          <p>Compare with Logged Runs in Track. If a run is already there, you’re done. Log it manually only if it was a separate outing.</p>
          {review.heldOutings?.map(({ date, time }, index) => (
            <div key={date + time + index}>
              <p>{date} · {time}</p>
              {onReview && <button type="button" aria-label={"Review in Track " + date + " " + time}
                onClick={() => onReview(review.heldOutings ?? [], index)}>Review in Track</button>}
            </div>
          ))}
        </div>
      )}
      {error && (
        <p className="apple-health-error" role="alert">
          {error}
        </p>
      )}
    </section>
  )
}
