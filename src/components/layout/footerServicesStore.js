import { useSyncExternalStore } from 'react'

// The app's main services, shared with the footer so every page lists them
// without each page having to pass them down.
let footerServices = []
const listeners = new Set()

export const setFooterServices = (services = []) => {
  if (services === footerServices) return
  footerServices = Array.isArray(services) ? services : []
  listeners.forEach((listener) => listener())
}

const subscribe = (listener) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export const useFooterServices = () => useSyncExternalStore(subscribe, () => footerServices, () => footerServices)
