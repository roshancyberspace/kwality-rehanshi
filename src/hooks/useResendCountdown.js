import { useCallback, useEffect, useState } from 'react'

// Deadline-based countdown so the displayed seconds stay accurate even when
// the browser throttles timers (background tabs, slow devices).
export default function useResendCountdown() {
  const [deadline, setDeadline] = useState(0)
  const [seconds, setSeconds] = useState(0)

  useEffect(() => {
    if (!deadline) return undefined

    const tick = () => {
      const remaining = Math.max(0, Math.ceil((deadline - Date.now()) / 1000))
      setSeconds(remaining)
      if (remaining <= 0) setDeadline(0)
    }

    const timer = window.setInterval(tick, 250)
    return () => window.clearInterval(timer)
  }, [deadline])

  const start = useCallback((value) => {
    const wait = Math.max(0, Math.ceil(Number(value) || 0))
    setDeadline(wait > 0 ? Date.now() + wait * 1000 : 0)
    setSeconds(wait)
  }, [])

  return [seconds, start]
}
