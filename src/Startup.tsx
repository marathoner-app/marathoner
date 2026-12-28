import { recordStartupMilestone } from "./services/startupTiming";
import { lazy, Suspense, useLayoutEffect, useState } from 'react'
import PublicLandingPage from './components/PublicLandingPage'
import SignedInStartupScreen from './components/SignedInStartupScreen'
import type { LoginAccess } from './components/LoginForm'
import { getSignedOutSurface } from './services/appRuntime'

const Session = lazy(() => import('./Session'))

export default function Startup() {
  const [access, setAccess] = useState<LoginAccess | null>(() =>
    getSignedOutSurface() === 'public-web' && document.documentElement.hasAttribute('data-public-entry')
      ? 'pending'
      : null,
  )

  useLayoutEffect(() => {
    if (access === null) document.documentElement.removeAttribute('data-public-entry')
    else if (access === 'pending') recordStartupMilestone('public')
  }, [access])

  // Keep the same landing page and any typed input while verification finishes.
  // Once signed in, App owns navigation, including logout and deletion receipts.
  return <>
    {access !== null && (
      <main className="main public-entry">
        <PublicLandingPage supportEmail="kevin@marathonerapp.com" loginAccess={access} />
      </main>
    )}
    <Suspense fallback={access === null ? <SignedInStartupScreen /> : null}>
      <Session onPublicAccess={access === null ? undefined : setAccess} />
    </Suspense>
  </>
}
