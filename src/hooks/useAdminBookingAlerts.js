import { useEffect } from 'react'
import { getAdminNotificationSound } from '../pages/admin/utils/notifications'
import { adminApi } from '../services/adminApi'
import { askNotificationPermissionOnFirstClick, showSystemNotification, startBackgroundTicker } from '../utils/backgroundAlerts'

// Watches for new bookings on every admin page and alerts even when the tab is in the
// background or Chrome is minimized: plays the booking sound and shows a system notification.
const POLL_MS = 15000
const LAST_ALERTED_KEY = 'admin_last_alerted_notification_id'

// With several admin tabs open, only the first tab to see a notification plays it.
const claimAlert = (id) => {
  try {
    const last = Number(window.localStorage.getItem(LAST_ALERTED_KEY) || 0)
    if (last >= id) return false
    window.localStorage.setItem(LAST_ALERTED_KEY, String(id))
  } catch {
    // Storage blocked: still alert in this tab.
  }
  return true
}

function useAdminBookingAlerts(enabled) {
  useEffect(() => {
    if (!enabled) return undefined

    const stopAsking = askNotificationPermissionOnFirstClick()

    let latestSeenId = null
    let isChecking = false
    let stopped = false

    const check = async () => {
      if (isChecking || stopped) return
      isChecking = true
      try {
        const summary = await adminApi.notificationSummary()
        const items = summary?.notifications || []
        const latestId = Number(items[0]?.id || 0)

        // First poll only sets the baseline, so old notifications never ring.
        if (latestSeenId !== null && latestId > latestSeenId) {
          const fresh = items.filter((item) => Number(item.id) > latestSeenId)
          const alertable = fresh.filter((item) => getAdminNotificationSound(item))
          const newest = alertable[0]
          if (newest && claimAlert(Number(newest.id))) {
            getAdminNotificationSound(newest)()
            alertable.slice(0, 3).forEach((item) => showSystemNotification({
              body: item.message || '',
              tag: `admin-notification-${item.id}`,
              title: item.title || 'New booking received',
            }))
          }
        }
        if (latestId) latestSeenId = Math.max(latestSeenId || 0, latestId)
      } catch {
        // Network/auth errors are retried on the next tick.
      } finally {
        isChecking = false
      }
    }

    check()
    const stopTicker = startBackgroundTicker(POLL_MS, check)

    return () => {
      stopped = true
      stopTicker()
      stopAsking()
    }
  }, [enabled])
}

export default useAdminBookingAlerts
