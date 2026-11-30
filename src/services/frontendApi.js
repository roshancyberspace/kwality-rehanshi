import { frontendApiClient } from './apiClient'
import { resolveCouponLocally } from '../utils/checkoutPricing'

const requestJson = async (path, options = {}) => {
  const isFormData = options.body instanceof FormData
  const config = {
    method: options.method || 'GET',
    url: path,
    params: options.params,
    headers: options.headers || {},
  }

  if (isFormData) {
    config.headers['Content-Type'] = 'multipart/form-data'
    config.data = options.body
  } else if (options.body) {
    try {
      config.data = typeof options.body === 'string' ? JSON.parse(options.body) : options.body
    } catch {
      config.data = options.body
    }
  }

  return frontendApiClient(config)
}

const toNumber = (value) => {
  if (value === null || value === undefined || value === '') return null
  const number = Number(value)
  return Number.isNaN(number) ? value : number
}

// "Option only" packages are hidden from listings/search and appear only inside another package's popup.
export const isOptionOnlyPackage = (item) => [true, 1, '1', 'true'].includes(item?.option_only ?? item?.optionOnly)

const normalizePackage = (item) => ({
  ...item,
  bannerMedia: item.banner_media || item.bannerMedia || '',
  banner_media: item.banner_media || item.bannerMedia || '',
  detailSections: item.detail_sections || [],
  originalPrice: toNumber(item.original_price),
  optionCount: item.option_count,
  optionIds: Array.isArray(item.option_ids) ? item.option_ids.map(Number).filter(Boolean) : [],
  optionOnly: isOptionOnlyPackage(item),
  notIncluded: item.not_included,
  price: toNumber(item.price),
  rating: item.rating ? String(item.rating) : '',
})

const normalizeService = (service) => ({
  ...service,
  rating: service.rating ? String(service.rating) : '',
  packages: (service.packages || []).map(normalizePackage),
})

const normalizeCustomer = (customer) => ({
  ...customer,
  email: customer.email || '',
  metadata: customer.metadata || {},
  name: customer.name || 'Customer',
  phone: customer.phone || '',
})

const normalizeCustomerSession = (customer) => ({
  token: customer.auth_token || '',
  user: normalizeCustomer({
    ...customer,
    auth_token: undefined,
  }),
})

const normalizeSavedAddress = (address) => ({
  ...address,
  contactName: address.contact_name || address.contactName || '',
  customerProfileId: address.customer_profile_id || address.customerProfileId,
  location: address.metadata?.location || address.location || null,
  state: address.state || 'Uttar Pradesh',
  pincode: address.pincode || '',
  metadata: address.metadata || {},
})

const normalizeReview = (review) => ({
  ...review,
  customerName: review.customer_name || review.customerName || review.customer || 'Customer',
  partnerName: review.partner_name || review.partnerName || review.partner,
  reviewedAt: review.reviewed_at || review.reviewedAt || review.date,
  serviceName: review.service_name || review.serviceName || review.service,
  text: review.text || '',
  rating: review.rating ? String(review.rating) : '',
})

const normalizeBrand = (brand) => ({
  ...brand,
  // Clearbit logo API band ho chuka hai; aise URLs skip karke name fallback dikhate hain.
  logo: brand.logo && !/logo\.clearbit\.com/i.test(brand.logo) ? brand.logo : '',
  name: brand.name || '',
})

const normalizeTestimonial = (item) => {
  const videoUrl = item.video_url || item.videoUrl || ''
  const isVideo = item.is_video === true || item.is_video === 1 || item.is_video === '1' || item.is_video === 'Yes' || Boolean(videoUrl)
  const serviceType = item.service_type || item.serviceType || ''
  const location = item.location || ''
  const serviceLine = [serviceType, location].filter(Boolean).join(' · ')

  return {
    ...item,
    customerName: item.customer_name || item.customerName || '',
    isVideo,
    location,
    rating: Number(item.rating || 5),
    reviewText: item.review_text || item.reviewText || '',
    serviceType,
    serviceLine,
    videoUrl,
  }
}

const normalizeMobileBanner = (banner) => ({
  ...banner,
  bgColor: banner.bg_color || banner.bgColor || '#6D28D9',
  body: banner.body || '',
  bodyColor: banner.body_color || banner.bodyColor || '#FFFFFF',
  buttonColor: banner.button_color || banner.buttonColor || '#FFFFFF',
  buttonText: banner.button_text || banner.buttonText || '',
  buttonUrl: banner.button_url || banner.buttonUrl || '',
  image: banner.image || '',
  subtitle: banner.subtitle || '',
  subtitleColor: banner.subtitle_color || banner.subtitleColor || '#E5E7EB',
  subtitleSize: banner.subtitle_size || banner.subtitleSize || 'sm',
  textAlign: banner.text_align || banner.textAlign || 'left',
  title: banner.title || '',
  titleColor: banner.title_color || banner.titleColor || '#FFFFFF',
  titleSize: banner.title_size || banner.titleSize || '2xl',
  titleWeight: banner.title_weight || banner.titleWeight || 'extrabold',
})

const normalizeAppContent = (items = []) =>
  items.reduce((groups, item) => {
    const normalized = {
      ...item,
      buttonText: item.button_text,
      buttonUrl: item.button_url,
      metadata: item.metadata || {},
    }
    groups[item.type] = [...(groups[item.type] || []), normalized]
    return groups
  }, {})

const normalizeSettings = (groups = {}) =>
  Object.entries(groups || {}).reduce((settings, [group, rows]) => {
    settings[group] = (rows || []).reduce((values, item) => {
      const metadata = item.metadata || {}
      values[item.key] = {
        ...metadata,
        enabled: item.type === 'boolean' ? String(item.value) === '1' || item.value === true : metadata.enabled,
        type: item.type,
        value: item.value,
      }
      return values
    }, {})
    return settings
  }, {})

const WALLET_CACHE_KEY = 'kc_customer_wallet'
const walletRequests = new Map()

const readWalletCache = (customerId) => {
  if (!customerId) return null
  try {
    const cached = JSON.parse(window.sessionStorage.getItem(WALLET_CACHE_KEY) || 'null')
    return cached && cached.customerId === customerId ? cached.wallet : null
  } catch {
    return null
  }
}

const writeWalletCache = (customerId, wallet) => {
  try {
    window.sessionStorage.setItem(WALLET_CACHE_KEY, JSON.stringify({ customerId, wallet }))
  } catch {
    // cache is optional
  }
}

export const frontendApi = {
  content: async () => {
    // index.html starts this request before the bundle loads; fall back to a normal request if it failed.
    const prefetched = typeof window !== 'undefined' ? window.__KC_CONTENT__ : null
    if (prefetched) window.__KC_CONTENT__ = null
    const body = (prefetched && await prefetched) || await requestJson('/frontend-content', { params: { lite: 1 } })

    // The lite payload leaves services[].packages out; rebuild them from service_packages (same rows, same order).
    const servicePackages = (body.service_packages || []).map(normalizePackage)
    const packagesByService = new Map()
    servicePackages.forEach((pkg) => {
      const key = String(pkg.service_id)
      if (!packagesByService.has(key)) packagesByService.set(key, [])
      packagesByService.get(key).push(pkg)
    })
    const services = (body.services || []).map((service) => (Array.isArray(service.packages)
      ? normalizeService(service)
      : { ...normalizeService(service), packages: packagesByService.get(String(service.id)) || [] }))

    return {
      ...body,
      categories: body.categories || [],
      services,
      servicePackages,
      brands: (body.brands || []).map(normalizeBrand),
      mobileBanners: (body.mobile_banners || []).map(normalizeMobileBanner),
      testimonials: (body.testimonials || []).map(normalizeTestimonial),
      coupons: body.coupons || [],
      reviews: (body.reviews || []).map(normalizeReview),
      appContent: body.app_content || [],
      contentByType: normalizeAppContent(body.app_content || []),
      settings: normalizeSettings(body.settings || {}),
      pages: body.pages || [],
    }
  },
  getPageBySlug: async (slug) => requestJson(`/pages/slug/${slug}`),
  applyCoupon: async (code, subtotal, knownCoupons = [], cartItems = []) => {
    try {
      const localCoupon = resolveCouponLocally(code, subtotal, knownCoupons, cartItems)
      if (localCoupon) return localCoupon

      return await requestJson('/coupons/validate', {
        method: 'POST',
        body: JSON.stringify({
          code: String(code || '').trim(),
          subtotal: Number(subtotal) || 0,
          items: (cartItems || [])
            .map((item) => ({
              id: Number(item.id || item.service_package_id),
              quantity: Math.max(1, Number(item.quantity) || 1),
              ...(item.builderSelections ? { builder: item.builderSelections } : {}),
            }))
            .filter((item) => Number.isFinite(item.id) && item.id > 0),
        }),
      })
    } catch (error) {
      const fieldMessage = error.errors?.code?.[0]
        || error.errors?.coupon_code?.[0]
      throw new Error(fieldMessage || error.message || 'Could not apply coupon.')
    }
  },
  getInvoice: async (bookingId) => requestJson(`/bookings/${bookingId}/invoice`),
  cancelBooking: async (id, reason) => requestJson(`/bookings/${id}/cancel`, {
    body: JSON.stringify({ cancelled_by: 'customer', reason }),
    method: 'POST',
  }),
  approveExtraItems: async (bookingId) => requestJson(`/bookings/${bookingId}/extra-items/approve`, {
    method: 'POST',
  }),
  rejectExtraItems: async (bookingId) => requestJson(`/bookings/${bookingId}/extra-items/reject`, {
    method: 'POST',
  }),
  // Website AI chatbot.
  chatbotStart: async (body) => requestJson('/chatbot/session', { body, method: 'POST' }),
  chatbotSend: async (body) => requestJson('/chatbot/message', { body, method: 'POST' }),
  chatbotMessages: async (sessionKey, afterId = 0) => requestJson(`/chatbot/session/${encodeURIComponent(sessionKey)}/messages`, {
    params: { after_id: afterId },
  }),
  createBooking: async (booking) => requestJson('/bookings', {
    body: JSON.stringify(booking),
    method: 'POST',
  }),
  // Stores the booking server-side before Razorpay opens, so a paid booking is
  // still created by the webhook if the customer's device goes offline.
  createRazorpayOrder: async (booking) => requestJson('/payments/razorpay/order', {
    body: JSON.stringify(booking),
    method: 'POST',
  }),
  completeRazorpayOrder: async (response) => requestJson('/payments/razorpay/complete', {
    body: JSON.stringify(response),
    method: 'POST',
  }),
  bookingDetail: async (bookingId) => {
    if (!bookingId) return null

    return requestJson(`/bookings/${bookingId}`)
  },
  createPayment: async (payment) => requestJson('/payments', {
    body: JSON.stringify(payment),
    method: 'POST',
  }),
  createSavedAddress: async (address) => {
    const saved = await requestJson('/saved-addresses', {
      body: JSON.stringify({
        city: address.city,
        state: address.state || 'Uttar Pradesh',
        pincode: address.pincode || '',
        contact_name: address.contactName,
        customer_profile_id: address.customerProfileId,
        flat: address.flat,
        label: address.label,
        metadata: {
          ...(address.metadata || {}),
          location: address.location || address.metadata?.location || null,
        },
        mobile: address.mobile,
        status: 'Active',
        street: address.street,
      }),
      method: 'POST',
    })

    return normalizeSavedAddress(saved)
  },
  updateSavedAddress: async (id, address) => {
    const saved = await requestJson(`/saved-addresses/${id}`, {
      body: JSON.stringify({
        city: address.city,
        state: address.state || 'Uttar Pradesh',
        pincode: address.pincode || '',
        contact_name: address.contactName,
        flat: address.flat,
        label: address.label,
        metadata: {
          ...(address.metadata || {}),
          location: address.location || address.metadata?.location || null,
        },
        mobile: address.mobile,
        status: 'Active',
        street: address.street,
      }),
      method: 'PUT',
    })

    return normalizeSavedAddress(saved)
  },
  deleteSavedAddress: async (id) => {
    await requestJson(`/saved-addresses/${id}`, {
      method: 'DELETE',
    })
    return id
  },
  customerLogin: async ({ login, password, phone, email }) => {
    const customer = await requestJson('/customers/login', {
      body: JSON.stringify({
        login: login || phone || email || '',
        phone: phone || undefined,
        email: email || undefined,
        password,
      }),
      method: 'POST',
    })

    return normalizeCustomerSession(customer)
  },
  sendCustomerLoginOtp: async ({ login }) => requestJson('/customers/login/send-otp', {
    body: JSON.stringify({ login: String(login || '').trim() }),
    method: 'POST',
  }),
  verifyCustomerLoginOtp: async ({ login, otp }) => {
    const customer = await requestJson('/customers/login/verify-otp', {
      body: JSON.stringify({
        login: String(login || '').trim(),
        otp: String(otp || '').trim(),
      }),
      method: 'POST',
    })

    return normalizeCustomerSession(customer)
  },
  sendCustomerSignupOtp: async ({ email, name, phone }) => requestJson('/customers/register/send-otp', {
    body: JSON.stringify({
      email: String(email || '').trim() || undefined,
      name: String(name || '').trim(),
      phone: String(phone || '').trim(),
    }),
    method: 'POST',
  }),
  verifyCustomerSignupOtp: async ({ email, phone, otp }) => requestJson('/customers/register/verify-otp', {
    body: JSON.stringify({
      email: email ? String(email).trim() : undefined,
      phone: phone ? String(phone).trim() : undefined,
      otp: String(otp || '').trim(),
    }),
    method: 'POST',
  }),

  customerSignup: async ({ email, name, password, phone, signupToken, signup_token }) => {
    const customer = await requestJson('/customers/register', {
      body: JSON.stringify({
        email: String(email || '').trim() || undefined,
        name: String(name || '').trim(),
        password,
        phone: String(phone || '').trim(),
        signup_token: signupToken || signup_token || undefined,
      }),
      method: 'POST',
    })

    return normalizeCustomerSession(customer)
  },
  checkCustomerAvailability: async ({ email, phone } = {}) => requestJson('/customers/check-availability', {
    body: JSON.stringify({
      ...(email ? { email: String(email).trim() } : {}),
      ...(phone ? { phone: String(phone).trim() } : {}),
    }),
    method: 'POST',
  }),
  guestCartCheckIdentifier: async ({ login }) => requestJson('/customers/guest-cart/check', {
    body: JSON.stringify({ login: String(login || '').trim() }),
    method: 'POST',
  }),
  guestCartSendOtp: async ({ login }) => requestJson('/customers/guest-cart/send-otp', {
    body: JSON.stringify({ login: String(login || '').trim() }),
    method: 'POST',
  }),
  guestCartVerifyOtp: async ({ login, otp }) => {
    const response = await requestJson('/customers/guest-cart/verify-otp', {
      body: JSON.stringify({
        login: String(login || '').trim(),
        otp: String(otp || '').trim(),
      }),
      method: 'POST',
    })

    if (response?.auth_status === 'authenticated' || response?.auth_token) {
      return {
        ...response,
        session: normalizeCustomerSession(response),
      }
    }

    return response
  },
  guestCartCompleteRegistration: async ({ verificationToken, name, email, phone }) => {
    const response = await requestJson('/customers/guest-cart/complete-registration', {
      body: JSON.stringify({
        verification_token: verificationToken,
        name,
        email: email || undefined,
        phone: phone || undefined,
      }),
      method: 'POST',
    })

    return {
      ...response,
      session: normalizeCustomerSession(response),
    }
  },
  me: async () => {
    const customer = await requestJson('/customers/me')
    return normalizeCustomerSession(customer)
  },
  customerSession: async ({ customerId, token }) => {
    const customer = await requestJson('/customers/session', {
      body: JSON.stringify({ customer_id: customerId, token }),
      method: 'POST',
    })

    return normalizeCustomerSession(customer)
  },
  customerLogout: async ({ customerId, token }) => {
    if (!customerId || !token) return { message: 'Logged out' }

    return requestJson('/customers/logout', {
      body: JSON.stringify({ customer_id: customerId, token }),
      method: 'POST',
    })
  },
  sendCustomerPasswordOtp: async ({ email }) => requestJson('/customers/password/send-otp', {
    body: JSON.stringify({ email }),
    method: 'POST',
  }),
  verifyCustomerPasswordOtp: async ({ email, otp }) => requestJson('/customers/password/verify-otp', {
    body: JSON.stringify({ email, otp }),
    method: 'POST',
  }),
  calculateCheckout: async (payload) => requestJson('/checkout/calculate', {
    body: JSON.stringify(payload),
    method: 'POST',
  }),
  resetCustomerPassword: async ({ email, password, passwordConfirmation, resetToken }) => requestJson('/customers/password/reset', {
    body: JSON.stringify({
      email,
      password,
      password_confirmation: passwordConfirmation,
      reset_token: resetToken,
    }),
    method: 'POST',
  }),
  updateCustomer: async (customerId, customer) => {
    if (!customerId) return normalizeCustomer(customer)

    const updatedCustomer = await requestJson(`/customers/${customerId}`, {
      body: JSON.stringify({
        address: customer.address,
        email: customer.email,
        name: customer.name,
        phone: customer.phone,
        status: customer.status || 'Active',
        metadata: customer.metadata || {},
      }),
      method: 'PUT',
    })

    return normalizeCustomer(updatedCustomer)
  },
  uploadCustomerProfilePicture: async (customerId, body) => {
    const response = await requestJson(`/customers/${customerId}/profile-picture`, {
      body,
      method: 'POST',
    })

    return normalizeCustomer(response.customer || response)
  },
  savedAddresses: async (customerId) => {
    if (!customerId) return []

    try {
      const body = await requestJson('/customers/me/saved-addresses')
      return (body.data || [])
        .filter((item) => String(item.customer_profile_id || '') === String(customerId))
        .map(normalizeSavedAddress)
    } catch {
      // Fallback for older backends — still ID-scoped only (never by name)
      const body = await requestJson('/saved-addresses', { params: { customer_id: customerId, customer_profile_id: customerId, per_page: 100 } })
      return (body.data || [])
        .filter((item) => String(item.customer_profile_id || '') === String(customerId))
        .map(normalizeSavedAddress)
    }
  },
  customerBookings: async (customerId) => {
    if (!customerId) return []

    try {
      const body = await requestJson('/customers/me/bookings')
      return (body.data || []).filter((booking) => {
        const metadataCustomerId = booking.metadata?.customer_id
        // Prefer strict customer_id match; allow phone-matched rows only when metadata has no other owner
        if (metadataCustomerId !== undefined && metadataCustomerId !== null && metadataCustomerId !== '') {
          return String(metadataCustomerId) === String(customerId)
        }
        return true
      })
    } catch {
      const body = await requestJson('/bookings', { params: { per_page: 100 } })
      return (body.data || []).filter((booking) => {
        const metadataCustomerId = booking.metadata?.customer_id
        return String(metadataCustomerId || '') === String(customerId || '')
      })
    }
  },
  saveReview: async (review) => {
    const payload = {
      customer_name: review.customerName,
      partner_name: review.partnerName || '',
      service_name: review.serviceName,
      rating: review.rating,
      text: review.text,
      reviewed_at: review.reviewedAt || new Date().toISOString().slice(0, 10),
      status: review.status || 'Pending',
      metadata: review.metadata || {},
    }
    const savedReview = await requestJson(review.id ? `/reviews/${review.id}` : '/reviews', {
      body: JSON.stringify(payload),
      method: review.id ? 'PUT' : 'POST',
    })

    return normalizeReview(savedReview)
  },
  // The logged-in customer's own wallet. Parallel callers share one request; the last balance is cached so pages
  // can show it instantly (peekCustomerWallet) while a fresh one loads. Errors are thrown, never a guessed balance.
  customerWallet: async (customerName, customerId) => {
    if (!customerId) return null
    const key = String(customerId)
    if (walletRequests.has(key)) return walletRequests.get(key)

    const request = requestJson('/customers/me/wallet')
      .then((wallet) => {
        const value = wallet || { balance: 0, customer_name: customerName, customer_profile_id: customerId, status: 'Active' }
        writeWalletCache(key, value)
        return value
      })
      .finally(() => walletRequests.delete(key))
    walletRequests.set(key, request)
    return request
  },
  peekCustomerWallet: (customerId) => readWalletCache(String(customerId || '')),
  clearCustomerWalletCache: () => {
    try {
      window.sessionStorage.removeItem(WALLET_CACHE_KEY)
    } catch {
      // ignore
    }
  },
  customerWalletTransactions: async (customerId) => {
    if (!customerId) return []

    try {
      const body = await requestJson('/customers/me/wallet-transactions')
      return body.data || []
    } catch {
      const body = await requestJson('/wallet-transactions', { params: { per_page: 100 } })
      return (body.data || [])
        .filter((transaction) => transaction.wallet_type === 'Customer' && String(transaction.customer_profile_id || '') === String(customerId))
    }
  },
  customerReviews: async (customerId) => {
    if (!customerId) return []

    try {
      const body = await requestJson('/customers/me/reviews')
      return (body.data || [])
        .filter((review) => String(review.metadata?.customer_id || '') === String(customerId))
        .map(normalizeReview)
    } catch {
      const body = await requestJson('/reviews', { params: { per_page: 100 } })
      return (body.data || [])
        .filter((review) => String(review.metadata?.customer_id || '') === String(customerId || ''))
        .map(normalizeReview)
    }
  },
  raiseSupportTicket: async ({ subject, description, type, image }) => {
    const body = new FormData()
    body.append('subject', subject)
    body.append('description', description)
    body.append('type', type)
    if (image instanceof File) {
      body.append('image', image)
    }

    return requestJson('/customers/me/support-tickets', {
      body,
      method: 'POST',
    })
  },
  submitContactInquiry: async (payload) => {
    return requestJson('/contact-inquiries', {
      body: JSON.stringify(payload),
      method: 'POST',
    })
  },
}
