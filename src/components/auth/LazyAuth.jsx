import { lazy, Suspense } from 'react'

// Login / signup UI is only needed when the user opens it, so it is split out of the first-load bundle.
// Each wrapper has its own Suspense boundary so opening it never blanks the page behind it.
const AuthModalImpl = lazy(() => import('./AuthModal'))
const GuestAuthSheetImpl = lazy(() => import('./MobileTabletGuestAuthBottomSheet'))

export function LazyAuthModal(props) {
  return (
    <Suspense fallback={null}>
      <AuthModalImpl {...props} />
    </Suspense>
  )
}

export function LazyGuestAuthSheet(props) {
  return (
    <Suspense fallback={null}>
      <GuestAuthSheetImpl {...props} />
    </Suspense>
  )
}
