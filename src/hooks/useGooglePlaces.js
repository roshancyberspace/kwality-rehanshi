import { useState, useEffect, useRef } from 'react'

const GOOGLE_MAPS_SRC = 'https://maps.googleapis.com/maps/api/js?key=AIzaSyCZbeg8TWhTD77OTlKB8XV2V7j8lc8UCgU&libraries=places&loading=async'
let mapsLoader = null

// The Maps script (~400 KB) is loaded only when a location/address screen opens, not on every page.
const loadGoogleMaps = () => {
  if (window.google?.maps?.places) return Promise.resolve()
  if (mapsLoader) return mapsLoader

  mapsLoader = new Promise((resolve, reject) => {
    const script = document.createElement('script')
    script.src = GOOGLE_MAPS_SRC
    script.async = true
    script.onload = () => resolve()
    script.onerror = () => {
      mapsLoader = null
      reject(new Error('Google Maps failed to load'))
    }
    document.head.appendChild(script)
  })

  return mapsLoader
}

export function useGooglePlaces() {
  const [isReady, setIsReady] = useState(false)
  const autocompleteService = useRef(null)
  const geocoderService = useRef(null)

  useEffect(() => {
    let cancelled = false
    let intervalId = null

    const init = () => {
      if (cancelled || !window.google?.maps?.places) return false
      autocompleteService.current = new window.google.maps.places.AutocompleteService()
      geocoderService.current = new window.google.maps.Geocoder()
      setIsReady(true)
      return true
    }

    loadGoogleMaps()
      .then(async () => {
        // With loading=async the places library may need an explicit import before it is attached.
        if (!window.google?.maps?.places && window.google?.maps?.importLibrary) {
          await window.google.maps.importLibrary('places')
        }
        if (init()) return
        intervalId = setInterval(() => {
          if (init() || cancelled) clearInterval(intervalId)
        }, 100)
        setTimeout(() => clearInterval(intervalId), 10000)
      })
      .catch(() => {})

    return () => {
      cancelled = true
      if (intervalId) clearInterval(intervalId)
    }
  }, [])

  const getSuggestions = async (input) => {
    if (!isReady || !autocompleteService.current || !input || input.trim().length < 3) {
      return []
    }

    return new Promise((resolve) => {
      autocompleteService.current.getPlacePredictions(
        { input, componentRestrictions: { country: 'in' } },
        (predictions, status) => {
          if (status !== window.google.maps.places.PlacesServiceStatus.OK || !predictions) {
            resolve([])
            return
          }
          resolve(predictions)
        }
      )
    })
  }

  const getPlaceDetails = async (placeId) => {
    if (!isReady || !geocoderService.current || !placeId) {
      return null
    }

    return new Promise((resolve) => {
      geocoderService.current.geocode({ placeId }, (results, status) => {
        if (status === window.google.maps.GeocoderStatus.OK && results[0]) {
          const result = results[0]
          
          let city = ''
          let state = ''
          let pincode = ''
          
          result.address_components.forEach((component) => {
            if (component.types.includes('locality')) {
              city = component.long_name
            }
            if (component.types.includes('administrative_area_level_1')) {
              state = component.long_name
            }
            if (component.types.includes('postal_code')) {
              pincode = component.long_name
            }
          })

          // Fallback if locality is missing
          if (!city) {
            result.address_components.forEach((component) => {
              if (component.types.includes('administrative_area_level_2')) {
                city = component.long_name
              }
            })
          }

          resolve({
            formatted_address: result.formatted_address,
            lat: result.geometry.location.lat(),
            lng: result.geometry.location.lng(),
            city,
            state,
            pincode,
            raw: result
          })
        } else {
          resolve(null)
        }
      })
    })
  }

  const reverseGeocode = async (lat, lng) => {
    if (!isReady || !geocoderService.current) {
      return null
    }

    return new Promise((resolve) => {
      geocoderService.current.geocode({ location: { lat, lng } }, (results, status) => {
        if (status === window.google.maps.GeocoderStatus.OK && results[0]) {
          resolve({
            formatted_address: results[0].formatted_address,
            raw: results[0]
          })
        } else {
          resolve(null)
        }
      })
    })
  }

  return { isReady, getSuggestions, getPlaceDetails, reverseGeocode }
}
