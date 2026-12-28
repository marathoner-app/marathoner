import { startStartupStage } from "../services/startupTiming";
import { useEffect, useState, type ReactNode } from 'react'
import Title from './Title'
import SignedInStartupScreen from './SignedInStartupScreen'
import { appCheckStartupMessage } from '../services/appCheckBootstrap'
import { initializeFirebaseClient } from '../services/firebaseClient'
import { releaseNativeStartupOverlayAfterPaint } from '../services/nativeStartup'

type BootstrapStatus = 'loading' | 'ready' | 'error'

interface FirebaseBootstrapGateProps {
  children: ReactNode
  onPublicError?: (retry: () => void) => void
  initialize?: () => Promise<unknown>
}

export default function FirebaseBootstrapGate({
  children,
  onPublicError,
  initialize = initializeFirebaseClient,
}: FirebaseBootstrapGateProps) {
  const [status, setStatus] = useState<BootstrapStatus>('loading')
  const [attempt, setAttempt] = useState(0)

  useEffect(() => releaseNativeStartupOverlayAfterPaint(), [])

  useEffect(() => {
    let active = true
    setStatus('loading')

    const finish = startStartupStage('verification')
    void initialize().finally(finish).then(
      () => {
        if (active) setStatus('ready')
      },
      () => {
        if (!active) return
        setStatus('error')
        onPublicError?.(() => setAttempt(value => value + 1))
      },
    )

    return () => {
      active = false
    }
  }, [attempt, initialize, onPublicError])

  if (status === 'ready') return children

  if (onPublicError) return null

  if (status === 'loading') {
    return <SignedInStartupScreen statusMessage="Verifying this Marathoner app…" />
  }

  return (
    <main className="main">
      <Title />
      <div className="startup-error" role="alert">
        <p>{appCheckStartupMessage}</p>
        <p>
          If this continues, contact{' '}
          <a href="mailto:kevin@marathonerapp.com?subject=Marathoner%20app%20verification%20help">
            Marathoner support
          </a>
          .
        </p>
        <button type="button" onClick={() => setAttempt((value) => value + 1)}>
          Try again
        </button>
      </div>
    </main>
  )
}
