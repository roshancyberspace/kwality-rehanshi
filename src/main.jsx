import { StrictMode, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import ErrorBoundary from './components/common/ErrorBoundary.jsx'

// A lazy page chunk can disappear after a new deploy while an old tab/page still references it. Reload once.
window.addEventListener('vite:preloadError', (event) => {
  try {
    if (window.sessionStorage.getItem('kc_chunk_reload')) return
    window.sessionStorage.setItem('kc_chunk_reload', '1')
  } catch {
    return
  }
  event.preventDefault()
  window.location.reload()
})

createRoot(document.getElementById('root')).render(
  <StrictMode>
    {/* Pages are code-split; this boundary covers the first load of a lazily loaded route. */}
    <ErrorBoundary fullPage label="app">
      <Suspense fallback={<div className="flex min-h-screen items-center justify-center"><div className="h-8 w-8 animate-spin rounded-full border-4 border-[#003F86] border-t-transparent" /></div>}>
        <App />
      </Suspense>
    </ErrorBoundary>
  </StrictMode>,
)
