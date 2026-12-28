import { lazy, Suspense, useLayoutEffect, useCallback, useState } from 'react'
import AuthProvider from './auth/AuthProvider'
import { useAuth } from './auth/useAuth'
import FirebaseBootstrapGate from './components/FirebaseBootstrapGate'
import type { LoginAccess } from './components/LoginForm'
import SignedInStartupScreen from './components/SignedInStartupScreen'
import { appCheckStartupMessage } from './services/appCheckBootstrap'
import { initializeClosedBetaProvisionalMethodologyBoundary } from './domain/methodology/closedBetaProvisionalMethodologyRegistry'

initializeClosedBetaProvisionalMethodologyBoundary()
const loadApp = () => import('./App')
const App = lazy(loadApp)

type PublicAccess = (access: LoginAccess | null) => void

function SessionContent({ report }: { report?: PublicAccess }) {
  const auth = useAuth()
  const { status, retrySession } = auth
  const notice = status === 'signedOut' ? auth.notice : undefined
  const error = status === 'error' ? auth.message : undefined
  useLayoutEffect(() => {
    if (!report) return
    if (status === 'signedIn' || notice) report(null)
    else if (status === 'signedOut') report('ready')
    else if (error) report({ message: error, retry: () => {
      report('pending')
      retrySession()
    } })
  }, [status, notice, error, retrySession, report])

  if (report) return null
  return <Suspense fallback={<SignedInStartupScreen />}><App /></Suspense>
}

export default function Session({ onPublicAccess }: { onPublicAccess?: PublicAccess }) {
  // Load the signed-in UI in parallel with verification, without reading training data.
  useLayoutEffect(() => {
    if (!onPublicAccess) void loadApp().catch(() => undefined)
  }, [onPublicAccess])

  // Changing surfaces must not restart verification or remount the auth listener.
  const [initialReport] = useState(() => onPublicAccess)
  const reportError = useCallback((retry: () => void) => {
    initialReport?.({ message: appCheckStartupMessage, retry: () => {
      initialReport('pending')
      retry()
    } })
  }, [initialReport])

  return (
    <FirebaseBootstrapGate onPublicError={initialReport ? reportError : undefined}>
      <AuthProvider>
        <SessionContent report={onPublicAccess} />
      </AuthProvider>
    </FirebaseBootstrapGate>
  )
}
