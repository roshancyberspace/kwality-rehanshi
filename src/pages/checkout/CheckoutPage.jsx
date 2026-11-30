import { useEffect, useMemo, useRef, useState } from 'react'
import BillSummary from '../../components/checkout/BillSummary'
import ServiceSlotPayment from '../../components/checkout/ServiceSlotPayment'
import SlotSelectionModal from '../../components/checkout/SlotSelectionModal'
import Footer from '../../components/layout/Footer'
import Navbar from '../../components/layout/Navbar'
import { getDisplayCart } from '../../components/services/ServiceCartUtils'
import { clearChatbotCheckout, findChatbotAddress, readChatbotCheckout } from '../../utils/chatbotCheckout'
import { frontendApi } from '../../services/frontendApi'
import { useCheckoutPricing } from '../../hooks/useCheckoutPricing'
import { useGooglePlaces } from '../../hooks/useGooglePlaces'

const toDateValue = (date) => {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')

  return `${year}-${month}-${day}`
}

const getDefaultSlot = () => {
  const slotTime = new Date()
  slotTime.setHours(slotTime.getHours() + 2, 0, 0, 0)

  return `${toDateValue(new Date())}, ${String(slotTime.getHours()).padStart(2, '0')}:00`
}

const gatewayPaymentMethods = ['razorpay', 'phonepe', 'paypal', 'online', 'upi']

const money = (value) => Math.round((Number(value) || 0) * 100) / 100

const compactCartItem = (item) => ({
  id: item.id,
  service_package_id: item.id,
  image: item.image || null,
  lineTotal: money(item.lineTotal),
  name: item.name,
  price: money(item.price),
  quantity: Number(item.quantity || 0),
  service_id: item.service_id,
  // "Make your own package": the server re-prices the build from these picks.
  ...(item.builderSelections ? { builder: item.builderSelections } : {}),
})

const readBrowserLocation = () => new Promise((resolve, reject) => {
  if (!navigator.geolocation) {
    reject(new Error('Location permission is not available in this browser.'))
    return
  }

  navigator.geolocation.getCurrentPosition(
    (position) => resolve({
      accuracy: position.coords.accuracy,
      latitude: position.coords.latitude,
      longitude: position.coords.longitude,
      capturedAt: new Date().toISOString(),
      source: 'browser',
    }),
    () => reject(new Error('Please allow location access to place this booking.')),
    { enableHighAccuracy: true, maximumAge: 60000, timeout: 15000 },
  )
})

const getAddressLocation = (address) => address?.location || address?.metadata?.location || null
const formatLocation = (location) => {
  if (!location?.latitude || !location?.longitude) return ''

  return `${Number(location.latitude).toFixed(6)}, ${Number(location.longitude).toFixed(6)}`
}

// Lucknow / Lucknaw / Luknow / Lakhnau / Lakhnow ... and the Hindi spelling.
const LUCKNOW_NAME_PATTERN = /lu[ck]*n[ao][uw]|la[ck]*h?n[ao][uw]|लखन/

function CheckoutPage({
  appSettings,
  cart,
  cartCount,
  coupons = [],
  currentUser,
  isLoggedIn,
  locationLabel,
  onAddSavedAddress,
  onBackHome,
  onGlobalSearch,
  onLocationChange,
  onLogin,
  onLogout,
  onOpenCart,
  onOpenProfile,
  onPlaceBooking,
  onRefreshSavedAddresses,
  onRequireLogin,
  onSearchSuggestionSelect,
  savedAddresses,
  searchSuggestions,
}) {
  const [checkoutStep, setCheckoutStep] = useState('payment')
  const [checkoutError, setCheckoutError] = useState('')
  const [couponCode, setCouponCode] = useState('')
  const [couponMessage, setCouponMessage] = useState('')
  const [couponMessageType, setCouponMessageType] = useState('')
  const [showCouponSuccess, setShowCouponSuccess] = useState(false)
  const [isPlacingBooking, setIsPlacingBooking] = useState(false)
  const isBookingPlacedRef = useRef(false)
  const paymentSectionRef = useRef(null)
  const gstSectionRef = useRef(null)
  const gstinInputRef = useRef(null)
  const companyInputRef = useRef(null)
  const [highlightKey, setHighlightKey] = useState('')
  const [paymentMode, setPaymentMode] = useState('cod')
  // Last known balance shows instantly; a fresh one is loaded below.
  const [wallet, setWallet] = useState(() => frontendApi.peekCustomerWallet(currentUser?.id))
  const [walletMessage, setWalletMessage] = useState('')
  const [selectedAddressId, setSelectedAddressId] = useState(() => {
    return localStorage.getItem('rehanshi_selected_address_id') || 'new'
  })
  const [showNewAddressForm, setShowNewAddressForm] = useState(false)
  
  // GST State
  const [hasGst, setHasGst] = useState(false)
  const [gstin, setGstin] = useState('')
  const [companyName, setCompanyName] = useState('')

  useEffect(() => {
    const meta = currentUser?.metadata || {}
    const savedGstin = String(meta.gstin || meta.gst_number || '').trim()
    const savedCompany = String(meta.company_name || meta.business_name || '').trim()
    if (savedGstin || savedCompany) {
      setHasGst(true)
      if (savedGstin) setGstin(savedGstin.toUpperCase())
      if (savedCompany) setCompanyName(savedCompany)
    }
  }, [currentUser?.id])

  const [address, setAddress] = useState({
    city: 'Lucknow',
    contactName: '',
    flat: '',
    location: null,
    mobile: '',
    street: '',
  })
  const [isCapturingLocation, setIsCapturingLocation] = useState(false)
  const [slot, setSlot] = useState(() => {
    try {
      const saved = JSON.parse(window.localStorage.getItem('rehanshi_selected_slots'))
      if (saved) {
        const firstKey = Object.keys(saved)[0]
        if (firstKey && saved[firstKey]?.fullSlot) {
          return saved[firstKey].fullSlot
        }
      }
    } catch {
      // fallback to getDefaultSlot
    }
    return getDefaultSlot()
  })
  const [selectedSlotsMap, setSelectedSlotsMap] = useState(() => {
    try {
      return JSON.parse(window.localStorage.getItem('rehanshi_selected_slots')) || null
    } catch {
      return null
    }
  })
  const [isSlotModalOpen, setIsSlotModalOpen] = useState(false)

  const hasNextDaySlot = useMemo(() => {
    if (!selectedSlotsMap) return false
    return Object.values(selectedSlotsMap).some((s) => s?.isNextDay)
  }, [selectedSlotsMap])
  const enabledPaymentMethods = useMemo(() => {
    const paymentSettings = appSettings?.payment_methods || {}
    const fallbackPaymentMethods = [
      ['cod', 'Pay after service'],
      ['online', 'Pay online'],
    ]
    const configuredPaymentMethods = Object.entries(paymentSettings)
      .filter(([key, setting]) => key !== 'online' && key !== 'upi' && (['cod', 'wallet'].includes(key) || setting.provider))
      .map(([key, setting]) => ({
        enabled: setting.enabled,
        key,
        label: setting.label || setting.value || key.replace(/_/g, ' '),
      }))

    return (configuredPaymentMethods.length
      ? configuredPaymentMethods
      : fallbackPaymentMethods.map(([key, label]) => ({ enabled: true, key, label })))
      .filter((method) => method.enabled)
  }, [appSettings])

  // Enforce Online Payment if future slot is selected
  useEffect(() => {
    if (hasNextDaySlot && paymentMode === 'cod') {
      const nextMode = enabledPaymentMethods.find((m) => m.key !== 'cod')?.key || 'online'
      setPaymentMode(nextMode)
    }
  }, [hasNextDaySlot, paymentMode, enabledPaymentMethods])

  const effectivePaymentMode = enabledPaymentMethods.some((method) => method.key === paymentMode)
    ? paymentMode
    : enabledPaymentMethods[0]?.key || paymentMode
  // Ids can be a number (from the API) or a string (from storage); compare as text so the right address is always found.
  const selectedSavedAddress = savedAddresses.find((savedAddress) => String(savedAddress.id) === String(selectedAddressId)) || savedAddresses[0]
  const shouldShowNewAddressForm = isLoggedIn && (showNewAddressForm || savedAddresses.length === 0)
  const serviceAddress = shouldShowNewAddressForm ? address : selectedSavedAddress || address
  const displayCart = getDisplayCart(cart)
  const {
    appliedCoupon,
    applyCoupon,
    applyingCouponCode,
    calculation,
    isApplyingCoupon,
    isLoading,
    pricing,
    removeCoupon,
    removeTip,
    tipAmount,
  } = useCheckoutPricing(cart, currentUser?.id, coupons)

  const { subtotal, serviceFee, discount, payable, totalToPay } = pricing
  const totalAmountToPay = totalToPay

  const availableCoupons = useMemo(
    () => (coupons || []).filter((coupon) => coupon.status === 'Active'),
    [coupons],
  )
  const walletBalance = money(wallet?.balance)
  const isWalletKnown = wallet != null
  const isWalletPayment = /wallet/i.test(String(effectivePaymentMode || ''))
  const isGatewayPayment = gatewayPaymentMethods.includes(effectivePaymentMode)
  const isRazorpayPayment = effectivePaymentMode === 'razorpay'
  const hasEnoughWalletBalance = !isWalletPayment || (isWalletKnown && walletBalance >= totalAmountToPay)
  const insufficientWalletMessage = 'Insufficient balance'
  // Serviceable when Google Maps says the address pin is in Lucknow (reverse geocoding of its saved location).
  // If there is no pin or Google cannot answer, a Lucknow-district pincode (226xxx/227xxx) or "Lucknow" written in the
  // address (any case, misspellings such as Lakhnau, or Hindi) is enough.
  const { isReady: isMapsReady, reverseGeocode } = useGooglePlaces()
  const serviceLocation = getAddressLocation(serviceAddress)
  const serviceLat = Number(serviceLocation?.latitude ?? serviceLocation?.lat)
  const serviceLng = Number(serviceLocation?.longitude ?? serviceLocation?.lng)
  const geoKey = Number.isFinite(serviceLat) && Number.isFinite(serviceLng) && (serviceLat || serviceLng)
    ? `${serviceLat.toFixed(4)},${serviceLng.toFixed(4)}`
    : ''
  const [geoLucknow, setGeoLucknow] = useState({})

  useEffect(() => {
    if (!geoKey || !isMapsReady || geoLucknow[geoKey] !== undefined) return undefined
    let cancelled = false
    reverseGeocode(serviceLat, serviceLng).then((result) => {
      const components = result?.raw?.address_components
      if (cancelled || !components) return
      const inLucknow = components.some((component) => (
        LUCKNOW_NAME_PATTERN.test(`${component.long_name} ${component.short_name}`.toLowerCase())
        || ((component.types || []).includes('postal_code') && /^22[67]\d{3}$/.test(component.long_name))
      ))
      setGeoLucknow((current) => ({ ...current, [geoKey]: inLucknow }))
    }).catch(() => {})
    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [geoKey, isMapsReady])

  const servicePincode = String(serviceAddress?.pincode || '').replace(/\D/g, '')
  const serviceAddressText = [serviceAddress?.city, serviceAddress?.street, serviceAddress?.flat, serviceAddress?.state, serviceAddress?.district]
    .filter(Boolean)
    .join(' ')
    .normalize('NFC')
    .toLowerCase()
  const isServiceCityLucknow = geoLucknow[geoKey] === true
    || /^22[67]\d{3}$/.test(servicePincode)
    || LUCKNOW_NAME_PATTERN.test(serviceAddressText)
  const isBrowserOutsideLucknow = locationLabel && !locationLabel.toLowerCase().includes('lucknow')
  const hasServiceAddress = Boolean(isLoggedIn && selectedSavedAddress)
  
  // GST validation
  const gstRegex = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/i
  const isGstValid = !hasGst || (gstRegex.test(gstin.trim()) && companyName.trim() !== '')
  
  const canProceedToPayment = displayCart.length > 0 && isLoggedIn && hasServiceAddress && isServiceCityLucknow && Boolean(slot) && isGstValid
  // Wallet insufficient only blocks booking when Wallet is selected; COD / UPI stay enabled
  const canPlaceBooking = canProceedToPayment && checkoutStep === 'payment' && hasEnoughWalletBalance && !isPlacingBooking

  const focusSection = (key, ref, inputRef) => {
    ref?.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    setHighlightKey(key)
    window.setTimeout(() => {
      inputRef?.current?.focus({ preventScroll: true })
    }, 350)
    window.setTimeout(() => setHighlightKey((current) => (current === key ? '' : current)), 2500)
  }

  const goToCart = () => {
    if (onOpenCart) {
      onOpenCart()
    } else {
      window.history.pushState({}, '', '/cart')
      window.dispatchEvent(new PopStateEvent('popstate'))
    }
  }

  // Address picking/adding lives in the cart page modal; come back here after saving.
  const goToCartToAddAddress = () => {
    try {
      window.sessionStorage.setItem('rehanshi_open_address_modal', '1')
      window.sessionStorage.setItem('rehanshi_return_to_checkout', '1')
    } catch {
      // flags are a convenience only
    }
    goToCart()
  }

  // First thing that stops the booking, with the place to fix it.
  const blocker = (() => {
    if (!isLoggedIn || isPlacingBooking) return null
    if (displayCart.length === 0) {
      return { actionLabel: 'Open cart', message: 'Your cart is empty. Add a service to continue.', run: goToCart }
    }
    if (!hasServiceAddress) {
      return {
        actionLabel: 'Add address',
        message: 'Please add an address to proceed.',
        run: () => goToCartToAddAddress(),
      }
    }
    if (!isServiceCityLucknow) {
      return {
        actionLabel: 'Change address',
        message: 'Service is currently available only in Lucknow. Choose or add an address in Lucknow.',
        run: () => goToCartToAddAddress(),
      }
    }
    if (!slot) {
      return { actionLabel: 'Choose slot', message: 'Select a service time slot to continue.', run: () => setIsSlotModalOpen(true) }
    }
    if (!isGstValid) {
      const missingCompany = !companyName.trim()
      return {
        actionLabel: 'Fix GST details',
        message: missingCompany
          ? 'Enter your company name for the GST invoice.'
          : 'Enter a valid 15-character GSTIN, or untick "I have GST".',
        run: () => focusSection('gst', gstSectionRef, missingCompany ? companyInputRef : gstinInputRef),
      }
    }
    if (!hasEnoughWalletBalance) {
      return {
        actionLabel: 'Change payment',
        message: isWalletKnown ? 'Wallet balance is too low. Choose another payment method.' : 'Loading your wallet balance…',
        run: () => focusSection('payment', paymentSectionRef),
      }
    }
    return null
  })()

  useEffect(() => {
    if (!isLoggedIn) {
       onRequireLogin?.()
    }
  }, [isLoggedIn, onRequireLogin])

  useEffect(() => {
    if (displayCart.length === 0 && !isBookingPlacedRef.current && !isPlacingBooking) {
      if (onOpenCart) {
        onOpenCart()
      } else {
        window.history.pushState({}, '', '/cart')
        window.dispatchEvent(new PopStateEvent('popstate'))
      }
    }
  }, [displayCart.length, isPlacingBooking, onOpenCart])

  useEffect(() => {
    setCheckoutError('')
    setCouponMessage('')
  }, [selectedAddressId, showNewAddressForm, address.city, address.flat, address.mobile, address.street, slot, hasGst, gstin, companyName])

  useEffect(() => {
    if (!savedAddresses.length) return
    const storedId = localStorage.getItem('rehanshi_selected_address_id')
    if (storedId && savedAddresses.some((savedAddress) => String(savedAddress.id) === String(storedId))) {
      if (String(selectedAddressId) !== String(storedId)) {
        setSelectedAddressId(storedId)
      }
      return
    }
    if (savedAddresses.some((savedAddress) => String(savedAddress.id) === String(selectedAddressId))) return

    const defaultId = savedAddresses[0].id
    setSelectedAddressId(defaultId)
    localStorage.setItem('rehanshi_selected_address_id', String(defaultId))
  }, [savedAddresses, selectedAddressId])

  // Booking started in the AI chatbot: once logged in, select (or save) the address the customer gave the bot.
  // The bot's slot is already in the slot picker storage and its phone/name were used for the OTP login.
  const chatbotPrefillRef = useRef(readChatbotCheckout())
  useEffect(() => {
    const prefill = chatbotPrefillRef.current
    if (!prefill || !isLoggedIn || !currentUser?.id) return undefined
    chatbotPrefillRef.current = null
    clearChatbotCheckout()
    let ignore = false

    const applyChatbotAddress = async () => {
      const botAddress = prefill.address || {}
      // Re-read the list first so a fresh login never saves the same address twice.
      const addresses = (await onRefreshSavedAddresses?.().catch(() => null)) || savedAddresses
      let match = findChatbotAddress(addresses, botAddress)
      if (!match && botAddress.flat) {
        match = await onAddSavedAddress?.({
          city: botAddress.city || 'Lucknow',
          contactName: prefill.name || currentUser?.name || '',
          flat: botAddress.flat,
          label: botAddress.label || 'Home',
          location: botAddress.location || null,
          mobile: prefill.phone || currentUser?.phone || '',
          pincode: botAddress.pincode || '',
          state: botAddress.state || 'Uttar Pradesh',
          street: botAddress.street || '',
        })
      }
      if (ignore || !match?.id) return
      setSelectedAddressId(match.id)
      localStorage.setItem('rehanshi_selected_address_id', String(match.id))
      setShowNewAddressForm(false)
    }

    applyChatbotAddress().catch(() => {
      // The customer can still pick or add the address on this page.
    })
    return () => { ignore = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoggedIn, currentUser?.id])

  useEffect(() => {
    let ignore = false

    if (!isLoggedIn || !currentUser?.name) {
      setWallet(null)
      setWalletMessage('')
      return undefined
    }

    frontendApi.customerWallet(currentUser.name, currentUser.id)
      .then((customerWallet) => {
        if (ignore) return
        setWallet(customerWallet)
        setWalletMessage(customerWallet ? '' : 'Wallet is active, but no wallet balance was found for this account.')
      })
      .catch(() => {
        if (ignore) return
        // Keep the last known balance if there is one; say it could not be refreshed.
        setWalletMessage('Wallet balance could not be loaded. Please refresh the page.')
      })

    return () => {
      ignore = true
    }
  }, [currentUser, isLoggedIn])

  useEffect(() => {
    if (checkoutStep !== 'payment') return undefined

    const clearInsufficientWalletError = (current) => (
      current === insufficientWalletMessage
      || current === 'Wallet balance is lower than payable amount.'
        ? ''
        : current
    )

    // Wallet check only applies when Wallet is the selected method
    // Not decided while the balance is still loading.
    if (!isWalletPayment || !isWalletKnown) {
      setCheckoutError(clearInsufficientWalletError)
      return undefined
    }

    if (!hasEnoughWalletBalance) {
      setCheckoutError(insufficientWalletMessage)
      return undefined
    }

    setCheckoutError(clearInsufficientWalletError)
    return undefined
  }, [checkoutStep, hasEnoughWalletBalance, insufficientWalletMessage, isWalletKnown, isWalletPayment])

  const handlePaymentModeChange = (mode) => {
    setPaymentMode(mode)
    const nextIsWallet = /wallet/i.test(String(mode || ''))
    if (!nextIsWallet) {
      setCheckoutError((current) => (
        current === insufficientWalletMessage
        || current === 'Wallet balance is lower than payable amount.'
          ? ''
          : current
      ))
      return
    }
    if (isWalletKnown && walletBalance < totalAmountToPay) {
      setCheckoutError(insufficientWalletMessage)
    }
  }

  const updateAddress = (field, value) => {
    setAddress((current) => ({ ...current, [field]: value }))
  }

  // Re-read the address book from the API when checkout opens, so the button never depends on a stale list.
  useEffect(() => {
    if (!isLoggedIn || !currentUser?.id) return
    onRefreshSavedAddresses?.().catch(() => {})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoggedIn, currentUser?.id])

  const saveCheckoutAddress = async () => {
    setCheckoutError('')
    try {
      let location = getAddressLocation(address)
      if (!location) {
        setIsCapturingLocation(true)
        try {
          location = await readBrowserLocation()
        } finally {
          setIsCapturingLocation(false)
        }
      }

      const savedAddress = await onAddSavedAddress?.({
        ...address,
        label: address.label || 'New address',
        location,
      })
      if (savedAddress?.id) {
        try {
          await onRefreshSavedAddresses?.(savedAddress)
        } catch {
          // Already added to the list by onAddSavedAddress; the refresh is a safety net.
        }
        setSelectedAddressId(savedAddress.id)
        localStorage.setItem('rehanshi_selected_address_id', String(savedAddress.id))
        setShowNewAddressForm(false)
        setAddress({ city: 'Lucknow', contactName: '', flat: '', label: '', location: null, mobile: '', street: '' })
      }
    } catch (error) {
      setCheckoutError(error.message)
    } finally {
      setIsCapturingLocation(false)
    }
  }

  const captureAddressLocation = async () => {
    setCheckoutError('')
    setIsCapturingLocation(true)
    try {
      const location = await readBrowserLocation()
      setAddress((current) => ({ ...current, location }))
      setCheckoutError('')
    } catch (error) {
      setCheckoutError(error.message)
    } finally {
      setIsCapturingLocation(false)
    }
  }

  const applyCouponHandler = async (codeOverride) => {
    const nextCode = String(codeOverride ?? couponCode).trim()
    if (!nextCode) {
      setCouponMessageType('error')
      setCouponMessage('Enter a coupon code.')
      return false
    }

    setCouponMessage('')
    setCouponMessageType('')

    try {
      const coupon = await applyCoupon(nextCode)
      setCouponCode(coupon.code)
      setCouponMessageType('success')
      setCouponMessage(`Coupon applied! You saved Rs. ${coupon.discount}.`)
      setShowCouponSuccess(true)
      window.setTimeout(() => setShowCouponSuccess(false), 2200)
      return true
    } catch (requestError) {
      removeCoupon()
      setCouponMessageType('error')
      setCouponMessage(requestError.message)
      return false
    }
  }

  const proceedToPayment = () => {
    setCheckoutError('')

    if (!isLoggedIn) {
      setCheckoutError('Please login to continue checkout.')
      onRequireLogin?.()
      return
    }

    if (!hasServiceAddress) {
      setCheckoutError('Please select or save a service address.')
      return
    }

    if (!isServiceCityLucknow) {
      setCheckoutError('Service is currently available only in Lucknow.')
      return
    }

    if (!slot) {
      setCheckoutError('Please choose a service slot.')
      return
    }

    if (hasGst) {
      if (!gstin.trim() || !companyName.trim()) {
        setCheckoutError('Please provide both GSTIN and Company Name for GST claim.')
        return
      }
      if (!gstRegex.test(gstin.trim())) {
        setCheckoutError('Please enter a valid 15-character GSTIN.')
        return
      }
    }

    setCheckoutStep('payment')
  }

  const validateCheckoutTotals = () => {
    if (!displayCart.length) return 'Your cart is empty.'
    if (displayCart.some((item) => !item.id || Number(item.quantity || 0) < 1 || money(item.price) <= 0)) {
      return 'Cart has an invalid service item. Please refresh the cart and try again.'
    }
    if (discount > subtotal) return 'Coupon discount cannot be higher than item total.'
    if (isWalletPayment && !hasEnoughWalletBalance) return insufficientWalletMessage

    return ''
  }

  const loadRazorpayScript = () => new Promise((resolve, reject) => {
    if (window.Razorpay) {
      resolve()
      return
    }

    const script = document.createElement('script')
    script.src = 'https://checkout.razorpay.com/v1/checkout.js'
    script.onload = () => resolve()
    script.onerror = () => reject(new Error('Razorpay checkout could not be loaded. Please try another payment method.'))
    document.body.appendChild(script)
  })

  const processGatewayPayment = async () => {
    if (!isGatewayPayment) return null

    return {
      id: `${effectivePaymentMode}_${Date.now()}`,
      method: effectivePaymentMode,
      status: 'paid',
    }
  }

  // The booking payload is saved on the server (as a Razorpay order) before the
  // customer pays. The booking is then created by /complete or, if this device goes
  // offline after paying, by the Razorpay webhook.
  const payWithRazorpay = async ({ apiPayload, customerName, customerPhone }) => {
    const razorpayKey = appSettings?.payment_methods?.razorpay?.public_key
    if (!razorpayKey) {
      throw new Error('Razorpay is enabled but Key ID is missing in payment settings.')
    }

    await loadRazorpayScript()
    const order = await frontendApi.createRazorpayOrder(apiPayload)

    const response = await new Promise((resolve, reject) => {
      const checkout = new window.Razorpay({
        amount: order.amount,
        contact: customerPhone,
        currency: order.currency || 'INR',
        description: 'KwalityCareservice booking payment',
        handler: resolve,
        key: order.key || razorpayKey,
        order_id: order.order_id,
        modal: {
          ondismiss: () => reject(new Error('Payment was cancelled. Please complete payment to place booking.')),
        },
        name: 'Rehanshi',
        prefill: {
          contact: customerPhone,
          name: customerName,
        },
        theme: {
          color: '#003F86',
        },
      })
      checkout.open()
    })

    const result = await frontendApi.completeRazorpayOrder({
      razorpay_order_id: response.razorpay_order_id,
      razorpay_payment_id: response.razorpay_payment_id,
      razorpay_signature: response.razorpay_signature,
    })
    if (!result?.booking) {
      throw new Error(result?.message || 'Payment received. Your booking will be confirmed shortly, please check My Bookings.')
    }

    return result.booking
  }

  const placeBooking = async () => {
    if (hasGst) {
      if (!gstin.trim() || !companyName.trim()) {
        setCheckoutError('Please provide both GSTIN and Company Name for GST claim.')
        return
      }
      if (!gstRegex.test(gstin.trim())) {
        setCheckoutError('Please enter a valid 15-character GSTIN.')
        return
      }
    }

    if (isWalletPayment && !hasEnoughWalletBalance) {
      setCheckoutError(insufficientWalletMessage)
      return
    }
    if (!canPlaceBooking) return
    setIsPlacingBooking(true)
    setCheckoutError('')

    const addressText = [serviceAddress.flat, serviceAddress.street, serviceAddress.city].filter(Boolean).join(', ')
    const customerName = serviceAddress.contactName || currentUser?.name || 'Customer'
    const customerPhone = serviceAddress.mobile || currentUser?.phone || ''
    const primaryItem = displayCart[0]

    try {
      const validationError = validateCheckoutTotals()
      if (validationError) throw new Error(validationError)

      // Re-price on the server right before paying so the amount we send always matches the server's cart value
      // (guards against a stale fee/discount/price on screen causing "amount does not match").
      const fresh = await frontendApi.calculateCheckout({
        items: displayCart.map((item) => ({ id: item.id, quantity: item.quantity, ...(item.builderSelections ? { builder: item.builderSelections } : {}) })),
        customer_id: currentUser?.id,
        coupon_code: appliedCoupon?.code || undefined,
      }).catch(() => null)
      const bill = fresh && Number.isFinite(Number(fresh.subtotal))
        ? (() => {
          const billSubtotal = money(fresh.subtotal)
          const billFee = money(fresh.service_fee ?? 0)
          const billDiscount = money(fresh.discount ?? 0)
          const billPayable = Math.max(0, money(billSubtotal + billFee - billDiscount))
          return { discount: billDiscount, payable: billPayable, serviceFee: billFee, subtotal: billSubtotal, total: money(billPayable + tipAmount) }
        })()
        : { discount, payable, serviceFee, subtotal, total: totalAmountToPay }

      const paymentReceipt = isRazorpayPayment ? null : await processGatewayPayment()
      const paymentStatus = effectivePaymentMode === 'cod' ? 'Cash' : 'Paid'
      const serviceLocation = getAddressLocation(serviceAddress) || await readBrowserLocation()
      const serviceAddressWithLocation = {
        ...serviceAddress,
        location: serviceLocation,
        metadata: {
          ...(serviceAddress.metadata || {}),
          location: serviceLocation,
        },
      }

      const apiPayload = {
        address: addressText,
        amount: bill.total,
        tip_amount: tipAmount,
        customer_name: customerName,
        customer_phone: customerPhone,
        metadata: {
          coupon: appliedCoupon && bill.discount > 0 ? { code: appliedCoupon.code, discount: bill.discount } : null,
          customer_id: currentUser?.id,
          items: displayCart.map(compactCartItem),
          payment: {
            method: effectivePaymentMode,
            payable: bill.total,
            service_payable: bill.payable,
            tip_amount: tipAmount,
            receipt: paymentReceipt,
            status: effectivePaymentMode === 'cod' ? 'cash_on_service' : 'paid_before_booking',
          },
          service_address: serviceAddressWithLocation,
          service_location: serviceLocation,
          service_fee: bill.serviceFee,
          subtotal: bill.subtotal,
          tip_amount: tipAmount,
          user_location: locationLabel,
          ...(hasGst && gstin.trim() ? {
            gstin: gstin.trim().toUpperCase(),
            company_name: companyName.trim(),
            has_gst: true,
            place_of_supply: 'Uttar Pradesh (09)',
          } : {}),
          ...(selectedSlotsMap ? { selected_slots: selectedSlotsMap } : {}),
        },
        payment_method: effectivePaymentMode,
        payment_status: paymentStatus,
        priority: 'Normal',
        scheduled_at: slot.replace(', ', ' '),
        service_name: displayCart.length > 1 ? `${primaryItem.name} + ${displayCart.length - 1} more` : primaryItem.name,
        status: 'Pending Approval',
        timeline: [
          effectivePaymentMode === 'cod' ? 'Cash payment selected' : 'Payment successful before booking',
          'Booking placed',
        ],
      }
      const savedBooking = isRazorpayPayment
        ? await payWithRazorpay({ apiPayload, customerName, customerPhone })
        : null

      isBookingPlacedRef.current = true

      await onPlaceBooking?.({
        apiPayload,
        savedBooking,
        summary: {
          address: serviceAddress,
          amount: bill.payable,
          tipAmount,
          totalPayable: bill.total,
          items: displayCart,
          paymentMode: effectivePaymentMode,
          paymentModeLabel: enabledPaymentMethods.find((method) => method.key === effectivePaymentMode)?.label || effectivePaymentMode,
          slot,
          selectedSlotsMap,
          serviceLocation,
          userLocation: locationLabel,
        },
      })
    } catch (requestError) {
      isBookingPlacedRef.current = false
      setCheckoutStep('payment')
      const fieldMessage = requestError.errors?.payment_method?.[0]
        || requestError.errors?.amount?.[0]
      setCheckoutError(fieldMessage || requestError.message || 'Payment failed. Please try again from checkout.')
    } finally {
      setIsPlacingBooking(false)
    }
  }

  return (
    <main className="min-h-screen bg-[#FAFAFB] pb-28 text-slate-800 lg:pb-0">
      <div className="hidden lg:block [&_nav]:shadow-none">
        <Navbar
          isLoggedIn={isLoggedIn}
          appSettings={appSettings}
          cartCount={cartCount}
          locationLabel={locationLabel}
          onBackHome={onBackHome}
          onGlobalSearch={onGlobalSearch}
          onLocationChange={onLocationChange}
          onLogin={onLogin}
          onLogout={onLogout}
          onOpenCart={onOpenCart}
          onOpenProfile={onOpenProfile}
          onSearchSuggestionSelect={onSearchSuggestionSelect}
          searchSuggestions={searchSuggestions}
          user={currentUser}
        />
      </div>

      {/* Sleek Mobile Header */}
      <header className="sticky top-0 z-50 flex items-center gap-3 bg-white px-4 py-3.5 sm:px-6 border-b border-neutral-200 shadow-2xs lg:hidden">
        <button
          onClick={() => {
            if (onOpenCart) onOpenCart()
            else {
              window.history.pushState({}, '', '/cart')
              window.dispatchEvent(new PopStateEvent('popstate'))
            }
          }}
          className="p-1 text-slate-800 hover:bg-neutral-100 rounded-xl focus:outline-none transition active:scale-95 shrink-0"
          type="button"
          aria-label="Back to Cart"
        >
          <svg className="w-6 h-6 stroke-[2.5]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" d="M10 19l-7-7m0 0l7-7m-7 7h18" />
          </svg>
        </button>
        <div className="min-w-0 flex-1">
          <h1 className="text-base sm:text-lg font-black text-slate-900 leading-tight truncate">
            Select payment method
          </h1>
          <p className="text-xs sm:text-sm font-bold text-[#6338E0] mt-0.5">
            Amount to pay: Rs.{totalAmountToPay}
          </p>
        </div>
      </header>

      <section className="border-b border-neutral-200 bg-white hidden lg:block">
        <div className="mx-auto flex max-w-7xl items-center gap-3 px-5 py-2.5 lg:px-5">
          <button
            aria-label="Back to Cart"
            className="shrink-0 rounded-md p-1.5 text-slate-800 transition hover:text-[#6338E0] active:scale-95"
            onClick={goToCart}
            type="button"
          >
            <svg className="h-5 w-5 stroke-[2.5]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M10 19l-7-7m0 0l7-7m-7 7h18" />
            </svg>
          </button>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-[#6338E0]">Checkout</p>
            <h1 className="mt-0.5 text-xl font-bold leading-tight text-slate-900">Complete your booking</h1>
          </div>
        </div>
      </section>

      <section className="mx-auto grid max-w-7xl gap-4 px-4 py-3.5 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start lg:gap-4 lg:px-5 lg:py-4">
        <div className="min-w-0 grid content-start gap-3">
          <div
            ref={paymentSectionRef}
            className={`rounded-xl transition lg:rounded-lg ${highlightKey === 'payment' ? 'ring-2 ring-red-300' : ''}`}
          >
            <ServiceSlotPayment
              appSettings={appSettings}
              onPaymentModeChange={handlePaymentModeChange}
              paymentMode={effectivePaymentMode}
              hasNextDaySlot={hasNextDaySlot}
              payableAmount={totalAmountToPay}
              walletBalance={isWalletKnown ? walletBalance : null}
            />
          </div>

          <section
            ref={gstSectionRef}
            className={`overflow-hidden rounded-xl border bg-white shadow-xs transition lg:rounded-lg ${
              highlightKey === 'gst' ? 'border-red-400 ring-2 ring-red-200' : 'border-neutral-200/90'
            }`}
          >
            <div className="border-b border-neutral-100 px-3.5 py-2">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <h2 className="text-sm font-bold tracking-tight text-slate-900">
                    GST details
                  </h2>
                  <p className="mt-0.5 text-[11px] font-medium text-slate-500">
                    Optional — add GSTIN for a GST tax invoice.
                  </p>
                </div>
                <label className="flex shrink-0 cursor-pointer items-center gap-1.5 rounded-md border border-neutral-200 bg-slate-50 px-2 py-1">
                  <input
                    checked={hasGst}
                    className="h-3.5 w-3.5 accent-[#6338E0]"
                    onChange={(event) => {
                      const enabled = event.target.checked
                      setHasGst(enabled)
                      if (!enabled) {
                        setGstin('')
                        setCompanyName('')
                        setCheckoutError('')
                      }
                    }}
                    type="checkbox"
                  />
                  <span className="text-[11px] font-bold text-slate-700">I have GST</span>
                </label>
              </div>
            </div>

            {hasGst ? (
              <div className="grid gap-1.5 px-3.5 py-2.5 sm:grid-cols-2">
                <label className="block sm:col-span-2">
                  <span className="text-[10px] font-bold uppercase tracking-wide text-slate-500">Company / business name</span>
                  <input
                    ref={companyInputRef}
                    className="mt-0.5 h-8 w-full rounded-md border border-neutral-200 bg-slate-50 px-2.5 text-sm font-semibold text-slate-800 outline-none transition focus:border-[#6338E0] focus:bg-white"
                    onChange={(event) => setCompanyName(event.target.value)}
                    placeholder="Registered business name"
                    value={companyName}
                  />
                </label>
                <label className="block sm:col-span-2">
                  <span className="text-[10px] font-bold uppercase tracking-wide text-slate-500">GSTIN</span>
                  <input
                    ref={gstinInputRef}
                    className="mt-0.5 h-8 w-full rounded-md border border-neutral-200 bg-slate-50 px-2.5 text-sm font-semibold uppercase tracking-wide text-slate-800 outline-none transition focus:border-[#6338E0] focus:bg-white"
                    maxLength={15}
                    onChange={(event) => setGstin(event.target.value.toUpperCase().replace(/[^0-9A-Z]/g, ''))}
                    placeholder="22AAAAA0000A1Z5"
                    value={gstin}
                  />
                  <span className="mt-0.5 block text-[10px] font-medium text-slate-400">
                    15-character GSTIN for invoice claim.
                  </span>
                </label>
                {gstin && !gstRegex.test(gstin.trim()) ? (
                  <p className="sm:col-span-2 text-[11px] font-semibold text-rose-600">
                    Enter a valid GSTIN (e.g. 09ABCDE1234F1Z5).
                  </p>
                ) : null}
              </div>
            ) : (
              <div className="px-3.5 py-2 text-[11px] font-medium text-slate-500">
                Turn this on only if your business needs GST billing on the invoice.
              </div>
            )}
          </section>
        </div>

        <BillSummary
          items={displayCart}
          serviceFeeLabel={calculation?.service_fee_label}
          appliedCoupon={appliedCoupon}
          applyingCouponCode={applyingCouponCode}
          availableCoupons={availableCoupons}
          blocker={blocker}
          canPlaceBooking={canPlaceBooking}
          canProceedToPayment={canProceedToPayment}
          checkoutStep={checkoutStep}
          couponCode={couponCode}
          couponMessage={couponMessage}
          couponMessageType={couponMessageType}
          discount={discount}
          errorMessage={
            checkoutError === insufficientWalletMessage && !isWalletPayment
              ? ''
              : checkoutError
          }
          gstClaim={hasGst ? { companyName: companyName.trim(), gstin: gstin.trim().toUpperCase() } : null}
          isApplyingCoupon={isApplyingCoupon}
          isLoggedIn={isLoggedIn}
          isPlacingBooking={isPlacingBooking}
          onApplyCoupon={applyCouponHandler}
          onCouponChange={(value) => {
            setCouponCode(value)
            setCouponMessage('')
            setCouponMessageType('')
          }}
          onOpenProfile={onOpenProfile}
          onPlaceBooking={placeBooking}
          onProceedToPayment={proceedToPayment}
          onRemoveCoupon={() => {
            removeCoupon()
            setCouponMessage('')
            setCouponMessageType('')
          }}
          onRemoveTip={removeTip}
          onRequireLogin={onRequireLogin}
          payable={payable}
          showCouponSuccess={showCouponSuccess}
          tipAmount={tipAmount}
          serviceFee={serviceFee}
          subtotal={subtotal}
          isLoading={isLoading}
          wallet={{
            applied: calculation?.wallet_applied || 0,
            balance: walletBalance,
            hasEnoughBalance: hasEnoughWalletBalance,
            isVisible: checkoutStep === 'payment' && isWalletPayment,
            message: !isWalletKnown
              ? (walletMessage || 'Loading wallet balance…')
              : !hasEnoughWalletBalance
                ? insufficientWalletMessage
                : walletMessage,
            payable: totalAmountToPay,
          }}
        />
      </section>

      <div className="hidden lg:block">
        <Footer appSettings={appSettings} />
      </div>

      <SlotSelectionModal
        isOpen={isSlotModalOpen}
        onClose={() => setIsSlotModalOpen(false)}
        displayCart={displayCart}
        selectedSlots={selectedSlotsMap || {}}
        onSaveSlots={(newSlots) => {
          setSelectedSlotsMap(newSlots)
          window.localStorage.setItem('rehanshi_selected_slots', JSON.stringify(newSlots))
          const firstKey = Object.keys(newSlots)[0]
          if (firstKey && newSlots[firstKey]?.fullSlot) {
            setSlot(newSlots[firstKey].fullSlot)
          }
        }}
        confirmText="Update Slots"
      />
    </main>
  )
}

export default CheckoutPage
