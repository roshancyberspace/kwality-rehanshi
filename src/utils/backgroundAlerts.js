// Shared helpers so admin and vendor panels can alert while the tab is in the background or Chrome is minimized.

// Chrome throttles timers in hidden tabs (down to once a minute); timers inside a Worker keep their pace.
export const startBackgroundTicker = (intervalMs, onTick) => {
  try {
    const source = `setInterval(function () { postMessage(0) }, ${intervalMs})`
    const url = URL.createObjectURL(new Blob([source], { type: 'text/javascript' }))
    const worker = new Worker(url)
    worker.onmessage = () => onTick()
    return () => {
      worker.terminate()
      URL.revokeObjectURL(url)
    }
  } catch {
    const timer = window.setInterval(onTick, intervalMs)
    return () => window.clearInterval(timer)
  }
}

// Browsers only allow the permission prompt after a click, so ask on the first click in the panel.
export const askNotificationPermissionOnFirstClick = () => {
  if (typeof window === 'undefined' || !('Notification' in window)) return () => {}
  const ask = () => {
    if (window.Notification.permission === 'default') {
      window.Notification.requestPermission().catch(() => {})
    }
  }
  window.addEventListener('pointerdown', ask, { once: true })
  return () => window.removeEventListener('pointerdown', ask)
}

// System (Windows/macOS) notification, shown only when the panel is not the focused tab.
export const showSystemNotification = ({ body = '', tag, title }) => {
  if (typeof window === 'undefined' || !('Notification' in window) || window.Notification.permission !== 'granted') return
  if (document.visibilityState === 'visible' && document.hasFocus()) return
  try {
    const notification = new window.Notification(title, {
      body,
      icon: `${import.meta.env.BASE_URL || '/'}logo1.png`,
      requireInteraction: true,
      tag,
    })
    notification.onclick = () => {
      window.focus()
      notification.close()
    }
  } catch {
    // Some browsers only allow notifications from a service worker; the sound still plays.
  }
}
