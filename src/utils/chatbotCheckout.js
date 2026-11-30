// Booking details collected by the website chatbot (name, phone, address, slot), handed to the checkout page so
// the customer only verifies the OTP and pays. Kept in sessionStorage so it survives the login round trip.
const STORAGE_KEY = 'kc_chatbot_checkout'
const SLOTS_STORAGE_KEY = 'rehanshi_selected_slots'

export const readChatbotCheckout = () => {
  try {
    const saved = JSON.parse(window.sessionStorage.getItem(STORAGE_KEY) || 'null')
    return saved && typeof saved === 'object' ? saved : null
  } catch {
    return null
  }
}

export const saveChatbotCheckout = (details) => {
  try {
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(details))
  } catch {
    // Prefill is a convenience only.
  }
}

export const clearChatbotCheckout = () => {
  try {
    window.sessionStorage.removeItem(STORAGE_KEY)
  } catch {
    // ignore
  }
}

const parseDate = (value) => {
  const [year, month, day] = String(value || '').split('-').map(Number)
  return year && month && day ? new Date(year, month - 1, day) : null
}

const isSameDay = (a, b) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate()

// Same shape the checkout slot picker saves: one entry per cart item name.
export const buildChatbotSlots = (cartItems = [], { date, time } = {}) => {
  const day = parseDate(date)
  if (!day || !time) return null

  const isToday = isSameDay(day, new Date())
  const weekday = isToday ? 'Today' : day.toLocaleString('en-US', { weekday: 'short' })
  const slot = {
    date,
    dateLabel: `${weekday}, ${String(day.getDate()).padStart(2, '0')} ${day.toLocaleString('en-US', { month: 'short' })}`,
    time,
    isNextDay: !isToday,
    fullSlot: `${date}, ${time}`,
  }

  return cartItems.reduce((slots, item, index) => {
    slots[item.name || item.title || `Product ${index + 1}`] = { ...slot }
    return slots
  }, {})
}

export const saveChatbotSlots = (slots) => {
  if (!slots) return
  try {
    window.localStorage.setItem(SLOTS_STORAGE_KEY, JSON.stringify(slots))
  } catch {
    // ignore
  }
}

const normalize = (value) => String(value || '').toLowerCase().replace(/\s+/g, ' ').trim()

// A saved address that is the one the chatbot collected (same saved id, or same flat + pincode).
export const findChatbotAddress = (savedAddresses = [], address = {}) => (
  savedAddresses.find((item) => address.saved_address_id && String(item.id) === String(address.saved_address_id))
  || savedAddresses.find((item) => (
    normalize(item.flat) === normalize(address.flat)
    && String(item.pincode || '').replace(/\D/g, '') === String(address.pincode || '').replace(/\D/g, '')
  ))
  || null
)
