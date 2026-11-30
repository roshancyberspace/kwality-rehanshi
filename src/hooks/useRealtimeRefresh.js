import { useEffect, useRef } from 'react'
import { startBackgroundTicker } from '../utils/backgroundAlerts'
import { shouldHandleRealtimeTarget, subscribeRealtimeRefresh } from '../utils/realtime'

function useRealtimeRefresh({
  enabled = true,
  intervalMs = 6000,
  // Keep polling while the tab is hidden/minimized (worker timer, not throttled by Chrome).
  pollInBackground = false,
  onRefresh,
  target,
}) {
  const refreshRef = useRef(onRefresh)

  useEffect(() => {
    refreshRef.current = onRefresh
  }, [onRefresh])

  useEffect(() => {
    if (!enabled || typeof refreshRef.current !== 'function') return undefined

    let isRefreshing = false
    const refresh = async (payload = {}) => {
      if (!pollInBackground && typeof document !== 'undefined' && document.visibilityState === 'hidden' && payload?.source === 'poll') {
        return
      }
      if (!shouldHandleRealtimeTarget(payload, target) || isRefreshing) return
      isRefreshing = true
      try {
        await refreshRef.current(payload)
      } finally {
        isRefreshing = false
      }
    }

    const unsubscribe = subscribeRealtimeRefresh(refresh)
    const poll = () => refresh({ source: 'poll', targets: [target || 'all'] })
    const stopTimer = pollInBackground ? startBackgroundTicker(intervalMs, poll) : null
    const timer = pollInBackground ? null : window.setInterval(poll, intervalMs)

    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        refresh({ source: 'broadcast', targets: [target || 'all'] })
      }
    }
    document.addEventListener('visibilitychange', onVisible)

    return () => {
      unsubscribe()
      if (stopTimer) stopTimer()
      if (timer) window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [enabled, intervalMs, pollInBackground, target])
}

export default useRealtimeRefresh
