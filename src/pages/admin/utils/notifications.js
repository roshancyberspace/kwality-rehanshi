import { playBookingRejectedAlert, playNewVendorAlert, playProminentOrderAlert } from '../../../utils/orderAlert'

export const playOrderAlertSound = playProminentOrderAlert

// Returns the sound to play for an admin notification, or null when it should stay silent.
export const getAdminNotificationSound = (notification) => {
  const title = String(notification?.title || '').toLowerCase()
  if (['new booking received', 'booking assigned', 'booking auto assigned'].includes(title)) return playProminentOrderAlert
  if (title === 'vendor rejected assigned booking') return playBookingRejectedAlert
  if (title === 'new vendor onboarded') return playNewVendorAlert
  return null
}
