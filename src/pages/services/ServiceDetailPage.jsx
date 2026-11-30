import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Footer from '../../components/layout/Footer'
import Navbar from '../../components/layout/Navbar'
import PackageDetailsModal from '../../components/services/PackageDetailsModal'
import PackageBuilderModal from '../../components/services/PackageBuilderModal'
import BuilderCartDetails from '../../components/services/BuilderCartDetails'
import { getBuilderConfig, getDefaultSelections, getItemBuilderLines, isBuilderPackage, makeBuilderCartItem, priceBuild } from '../../utils/packageBuilder'
import { getCartTotal, getDisplayCart, getCartItemQuantity, getCartItemKey, getPackageAmount, replaceBuilderCartLine } from '../../components/services/ServiceCartUtils'
import { ServiceDetailSkeleton } from '../../components/common/Shimmer'
import { formatDisplayName } from '../../utils/displayText'
import { buildBackendUrl } from '../../config/urls'
import { thumbImg } from '../../utils/thumbnails'
import { useBodyScrollLock } from '../../utils/modalScrollLock'
import { isOptionOnlyPackage } from '../../services/frontendApi'

const packageImageUrl = (path) => buildBackendUrl(path || '')

const isVideoMedia = (url = '') => {
  if (typeof url !== 'string' || !url) return false
  return Boolean(url.match(/\.(mp4|webm|ogg|mov|m4v|avi|mkv)(?:\?.*)?$/i) || /youtube\.com|youtu\.be|vimeo\.com/i.test(url))
}

const highlightMatch = (text, query) => {
  if (!query || !text) return text
  const index = text.toLowerCase().indexOf(query.toLowerCase())
  if (index === -1) return text
  const before = text.slice(0, index)
  const match = text.slice(index, index + query.length)
  const after = text.slice(index + query.length)
  return (
    <>
      {before}
      <span className="font-extrabold text-[#003F86]">{match}</span>
      {after}
    </>
  )
}

const groupLabels = {
  annual: 'Annual plan',
  bleach: 'Bleach',
  'd-tan': 'D-Tan / Bleach',
  'face-cleanup': 'Face Cleanup',
  facial: 'Facials',
  general: 'Popular packages',
  'hair-cut-styling': 'Hair cut & styling',
  install: 'Install & uninstall',
  'korean-facials': 'Korean Facials',
  'manicure-pedicure': 'Pedicure / Manicure',
  repair: 'Repair & gas refill',
  service: 'Service',
  threading: 'Threading',
  waxing: 'Waxing',
}

const groupOrder = ['waxing', 'threading', 'd-tan', 'bleach', 'korean-facials', 'facial', 'face-cleanup', 'manicure-pedicure', 'hair-cut-styling', 'annual', 'service', 'repair', 'install', 'general']

function QuantityStepper({ className = '', item, onAdd, onUpdateQuantity, quantity }) {
  const itemKey = item.id ?? item.name

  if (!quantity) {
    return (
      <button
        className={`rounded-lg border border-blue-300 bg-white px-3 text-base font-bold text-blue-700 shadow-sm hover:border-blue-500 ${className}`}
        onClick={() => onAdd(item)}
        type="button"
      >
        Add
      </button>
    )
  }

  return (
    <div className={`grid grid-cols-3 items-center overflow-hidden rounded-lg border border-blue-300 bg-white text-base font-bold text-blue-700 shadow-sm ${className}`}>
      <button
        aria-label={`Remove one ${item.name}`}
        className="h-full px-3 text-xl hover:bg-blue-50"
        onClick={() => onUpdateQuantity(itemKey, quantity - 1)}
        type="button"
      >
        -
      </button>
      <span className="min-w-8 text-center text-[#003F86]">{quantity}</span>
      <button
        aria-label={`Add one more ${item.name}`}
        className="h-full px-3 text-xl hover:bg-blue-50"
        onClick={() => onAdd(item)}
        type="button"
      >
        +
      </button>
    </div>
  )
}

const getServiceTitle = (service) => service?.name || 'Service details'

const getCouponTitle = (coupon) => {
  if (!coupon) return ''
  if (coupon.title) return coupon.title
  if (coupon.type === 'Percentage' && String(coupon.value).includes('%')) return `${coupon.value} coupon`
  if (coupon.type === 'Percentage') return `${coupon.value}% coupon`
  if (coupon.value) return `${coupon.value} coupon`
  return coupon.code || ''
}

const normalizeText = (value = '') => String(value).trim().toLowerCase()

const parseReviewCount = (value = '') => {
  const match = String(value).match(/([\d.]+)\s*([kKmM]?)/)
  if (!match) return 0
  const number = Number(match[1])
  if (Number.isNaN(number)) return 0
  const suffix = match[2]?.toLowerCase()
  if (suffix === 'm') return Math.round(number * 1000000)
  if (suffix === 'k') return Math.round(number * 1000)
  return Math.round(number)
}

const formatCount = (count) => {
  if (count >= 1000000) return `${Math.round(count / 100000) / 10}M`
  if (count >= 1000) return `${Math.round(count / 1000)}K`
  return String(count || 0)
}

const formatReviewDate = (dateValue) => {
  if (!dateValue) return ''
  const date = new Date(dateValue)
  if (Number.isNaN(date.getTime())) return dateValue
  return date.toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' })
}

const getReviewServiceName = (review) => normalizeText(review.serviceName || review.service_name || review.service)

const getPackageGroupImage = (packages = [], fallbackImage = '') =>
  packageImageUrl(packages.find((item) => item.image)?.image || fallbackImage)

function RatingStars({ rating = 0 }) {
  const roundedRating = Math.round(Number(rating) || 0)

  return (
    <span className="flex items-center gap-0.5 text-base leading-none text-yellow-400" aria-label={`${rating} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((star) => (
        <span key={star} className={star <= roundedRating ? 'text-yellow-400' : 'text-blue-200'} aria-hidden="true">
          ★
        </span>
      ))}
    </span>
  )
}

function ReviewsModal({ onClose, packages = [], reviews = [], service, target }) {
  const [isVisible, setIsVisible] = useState(false)
  const isPackageTarget = target?.type === 'package'
  const targetItem = target?.item
  const targetTitle = isPackageTarget ? targetItem?.name : getServiceTitle(service)
  const targetRating = isPackageTarget ? targetItem?.rating : service?.rating
  const targetReviewText = isPackageTarget ? targetItem?.jobs : service?.metadata?.bookings
  const packageNames = packages.map((item) => normalizeText(item.name))
  const matchedReviews = reviews.filter((review) => {
    const reviewServiceName = getReviewServiceName(review)
    if (!reviewServiceName) return false
    if (isPackageTarget) {
      return reviewServiceName === normalizeText(targetItem?.name) || reviewServiceName === normalizeText(service?.name)
    }
    return reviewServiceName === normalizeText(service?.name) || packageNames.includes(reviewServiceName)
  })
  const displayReviewCount = matchedReviews.length || parseReviewCount(targetReviewText) || parseReviewCount(service?.metadata?.bookings)
  const displayRating = matchedReviews.length
    ? (matchedReviews.reduce((sum, review) => sum + (Number(review.rating) || 0), 0) / matchedReviews.length).toFixed(2)
    : targetRating || service?.rating || ''
  const distribution = [5, 4, 3, 2, 1].map((rating) => matchedReviews.filter((review) => Math.round(Number(review.rating)) === rating).length)
  const bars = distribution
  const maxBar = Math.max(...bars, 1)

  // Shared lock (counted), so closing this never restores another modal's "overflow: hidden".
  useBodyScrollLock(true)

  const handleClose = useCallback(() => {
    setIsVisible(false)
    window.setTimeout(onClose, 180)
  }, [onClose])

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => setIsVisible(true))
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') handleClose()
    }
    window.addEventListener('keydown', handleKeyDown)

    return () => {
      window.cancelAnimationFrame(frame)
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [handleClose])

  return (
    <div
      className={`fixed inset-0 z-[70] grid place-items-center bg-[#003F86]/70 px-4 py-6 transition-opacity duration-200 ${isVisible ? 'opacity-100' : 'opacity-0'}`}
      onClick={handleClose}
      role="presentation"
    >
      <section
        aria-modal="true"
        className={`max-h-[88vh] w-full max-w-2xl overflow-hidden rounded-2xl bg-white shadow-2xl transition duration-300 ${isVisible ? 'translate-y-0 scale-100 opacity-100' : 'translate-y-4 scale-95 opacity-0'}`}
        onClick={(event) => event.stopPropagation()}
        role="dialog"
      >
        <div className="flex items-start justify-between gap-4 border-b border-blue-100 p-5">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-blue-700">{targetTitle}</p>
            <div className="mt-3 flex items-end gap-3">
              <span className="text-5xl font-bold leading-none">{displayRating}</span>
              <div className="pb-1">
                <RatingStars rating={displayRating} />
                <p className="mt-1 text-sm text-blue-700">{formatCount(displayReviewCount)} reviews</p>
              </div>
            </div>
          </div>
          <button
            aria-label="Close reviews"
            className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-blue-100 text-3xl leading-none text-blue-900 hover:bg-blue-50"
            onClick={handleClose}
            type="button"
          >
            ×
          </button>
        </div>

        <div className="max-h-[calc(88vh-120px)] overflow-y-auto">
          <div className="grid gap-4 border-b border-blue-100 p-5">
            {[5, 4, 3, 2, 1].map((rating, index) => (
              <div className="grid grid-cols-[42px_1fr_56px] items-center gap-4 text-sm" key={rating}>
                <span className="font-bold text-[#003F86]">★ {rating}</span>
                <span className="h-1.5 overflow-hidden rounded-full bg-blue-100">
                  <span
                    className="block h-full rounded-full bg-[#003F86] transition-all duration-500"
                    style={{ width: `${Math.max(4, (bars[index] / maxBar) * 100)}%` }}
                  />
                </span>
                <span className="text-blue-800">{formatCount(bars[index])}</span>
              </div>
            ))}
          </div>

          <div className="p-5">
            <div className="flex items-center justify-between gap-4">
              <h3 className="text-3xl font-bold">All reviews</h3>
              <button className="text-sm font-bold text-blue-700" type="button">Filter</button>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              {['Most detailed', 'In my area', 'Frequent users'].map((filter) => (
                <span className="rounded-lg border border-blue-100 px-4 py-2 text-sm font-bold text-blue-800" key={filter}>{filter}</span>
              ))}
            </div>

            {matchedReviews.length ? (
              <div className="mt-4 divide-y divide-black/10">
                {matchedReviews.map((review) => (
                  <article className="py-5" key={review.id || `${review.customerName}-${review.reviewedAt}-${review.text}`}>
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <p className="text-lg font-bold">{review.customerName}</p>
                        <p className="mt-1 text-sm text-blue-700">
                          {formatReviewDate(review.reviewedAt)}
                          <span> • For {review.serviceName || targetTitle}</span>
                        </p>
                      </div>
                      <span className="rounded-md bg-[#3F7D17] px-2.5 py-1 text-sm font-bold text-white">★ {review.rating || '5'}</span>
                    </div>
                    {review.text && <p className="mt-4 text-base leading-7 text-[#003F86]">{review.text}</p>}
                  </article>
                ))}
              </div>
            ) : (
              <p className="mt-5 rounded-lg bg-[#F6FBFF] p-5 text-sm text-blue-700">No customer reviews added yet.</p>
            )}
          </div>
        </div>
      </section>
    </div>
  )
}

function ServiceDetailPage({
  appSettings,
  brands = [],
  cart,
  cartCount,
  content = {},
  coupons = [],
  isLoggedIn,
  isContentLoading = false,
  locationLabel,
  onAddToCart,
  onBackHome,
  onGlobalSearch,
  onLocationChange,
  onLogin,
  onLogout,
  onOpenCart,
  onOpenProfile,
  onSaveReview,
  onSearchSuggestionSelect,
  onShowServices,
  onUpdateQuantity,
  reviews = [],
  searchSuggestions,
  selectedPackageName = '',
  selectedSubServiceId = null,
  onClearSelectedPackage,
  onClearSubService,
  service,
  user,
}) {
  const activeSubService = useMemo(() => {
    if (!selectedSubServiceId || !service) return null
    const subs = service.sub_services || service.subServices || []
    return subs.find((sub) => String(sub.id) === String(selectedSubServiceId))
  }, [selectedSubServiceId, service])

  const packages = useMemo(
    () => {
      // Option-only packages never show in the list; they appear only as choices in another package's popup.
      const allPackages = (service?.packages || []).filter((item) => !isOptionOnlyPackage(item))
      if (!selectedSubServiceId) return allPackages

      // A "shortcut" sub-service (e.g. Fan & Light Installation) can point at another sub-service's packages
      // (Electrician) and show only some of its groups. Set in Sub-Services metadata: { redirect: { sub_service_id, groups } }.
      const redirect = activeSubService?.metadata?.redirect
      // Packages added directly under this sub-service always show too, so admin additions never disappear.
      if (redirect?.sub_service_id) {
        const groups = Array.isArray(redirect.groups) ? redirect.groups : []
        return allPackages.filter((item) => (
          String(item.sub_service_id) === String(selectedSubServiceId)
          || (
            String(item.sub_service_id) === String(redirect.sub_service_id)
            && (!groups.length || groups.includes(item.category_key))
          )
        ))
      }

      return allPackages.filter((item) => String(item.sub_service_id) === String(selectedSubServiceId))
    },
    [service, selectedSubServiceId, activeSubService],
  )
  const groups = useMemo(() => {
    const packageGroups = packages.reduce((collection, item) => {
      const key = item.category_key || 'general'
      collection[key] = [...(collection[key] || []), item]
      return collection
    }, {})

    return Object.keys(packageGroups)
      .sort((first, second) => {
        const firstIndex = groupOrder.indexOf(first)
        const secondIndex = groupOrder.indexOf(second)
        return (firstIndex === -1 ? 99 : firstIndex) - (secondIndex === -1 ? 99 : secondIndex)
      })
      .map((key) => ({
        id: key,
        image: getPackageGroupImage(packageGroups[key], service?.image),
        name: groupLabels[key] || key.replace(/-/g, ' '),
        packages: packageGroups[key],
      }))
  }, [packages, service?.image])
  const [activeGroup, setActiveGroup] = useState(groups[0]?.id || 'general')
  const [selectedDetails, setSelectedDetails] = useState(null)
  // "Make your own package" being edited: { pkg, selections }.
  const [builderTarget, setBuilderTarget] = useState(null)
  // A package plus the other packages (same sub-service) chosen as its options; empty when it has none.
  const getPackageOptions = (item) => {
    const optionIds = Array.isArray(item?.optionIds) ? item.optionIds : []
    if (!optionIds.length) return []
    const chosen = optionIds
      .map((id) => (service?.packages || []).find((candidate) => Number(candidate.id) === Number(id)))
      .filter(Boolean)
    return chosen.length ? [item, ...chosen] : []
  }
  const [reviewsTarget, setReviewsTarget] = useState(null)
  const [isMenuModalOpen, setIsMenuModalOpen] = useState(false)
  const [isHeaderScrolled, setIsHeaderScrolled] = useState(false)
  const [activeCouponIdx, setActiveCouponIdx] = useState(0)
  const displayActiveGroup = groups.some((group) => group.id === activeGroup) ? activeGroup : groups[0]?.id

  // Mobile In-Header Search States
  const [isMobileSearchOpen, setIsMobileSearchOpen] = useState(false)
  const [mobileSearchQuery, setMobileSearchQuery] = useState('')
  const [highlightedPackageId, setHighlightedPackageId] = useState(null)
  const mobileSearchInputRef = useRef(null)

  const openMobileSearch = () => {
    setIsMobileSearchOpen(true)
    window.setTimeout(() => {
      mobileSearchInputRef.current?.focus()
    }, 60)
  }

  const closeMobileSearch = () => {
    setIsMobileSearchOpen(false)
    setMobileSearchQuery('')
  }

  const matchingLocalPackages = useMemo(() => {
    const q = mobileSearchQuery.trim().toLowerCase()
    if (!q) return []
    return packages.filter((pkg) =>
      [pkg.name, pkg.description, ...(pkg.included || []), ...(pkg.highlights || [])]
        .join(' ')
        .toLowerCase()
        .includes(q)
    )
  }, [packages, mobileSearchQuery])

  const matchingGlobalSuggestions = useMemo(() => {
    const q = mobileSearchQuery.trim().toLowerCase()
    if (!q) return []
    const localNames = new Set(matchingLocalPackages.map((p) => (p.name || '').toLowerCase()))
    return (searchSuggestions || [])
      .filter((item) => {
        if (!item?.name) return false
        if (localNames.has(item.name.toLowerCase())) return false
        return (item.searchText || item.name).toLowerCase().includes(q)
      })
      .slice(0, 8)
  }, [searchSuggestions, mobileSearchQuery, matchingLocalPackages])

  const handleSelectLocalPackage = (item) => {
    closeMobileSearch()
    const targetGroup = groups.find((g) => g.packages.some((p) => (p.id || p.name) === (item.id || item.name)))
    if (targetGroup) {
      setActiveGroup(targetGroup.id)
    }
    const domId = `package-${String(item.id || item.name).toLowerCase().replace(/[^a-z0-9]+/g, '-')}`
    setHighlightedPackageId(item.id || item.name)
    window.setTimeout(() => {
      const el = document.getElementById(domId)
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' })
      }
    }, 120)
    window.setTimeout(() => {
      setHighlightedPackageId(null)
    }, 2800)
  }

  const handleSelectGlobalSuggestion = (suggestion) => {
    closeMobileSearch()
    onSearchSuggestionSelect?.(suggestion)
  }


  useEffect(() => {
    const handleScroll = () => {
      if (window.scrollY > 80) {
        setIsHeaderScrolled(true)
      } else {
        setIsHeaderScrolled(false)
      }
    }
    window.addEventListener('scroll', handleScroll, { passive: true })
    handleScroll()
    return () => window.removeEventListener('scroll', handleScroll)
  }, [])

  useEffect(() => {
    if (!selectedPackageName) return

    const packageToOpen = packages.find((item) => item.name === selectedPackageName)
      || (service?.packages || []).find((item) => item.name === selectedPackageName)
    if (packageToOpen) {
      window.setTimeout(() => setSelectedDetails(packageToOpen), 100)
    }
  }, [packages, selectedPackageName, service?.packages])

  const displayCart = getDisplayCart(cart)
  const cartTotal = getCartTotal(cart)
  const getPackageQuantity = (item) => getCartItemQuantity(cart, item)
  // Every build of a "Make your own package" is its own cart line; the card shows them together.
  const getBuilderCartCount = (item) => cart
    .filter((cartItem) => String(cartItem.id) === String(item.id))
    .reduce((total, cartItem) => total + Number(cartItem.quantity || 0), 0)
  const primaryCoupon = coupons[0]

  const activeCouponsList = useMemo(() => {
    return (coupons || []).map((c, idx) => ({
      id: c.id || c.code || `coupon-${idx}`,
      title: getCouponTitle(c),
      description: c.description || (c.minimum_order ? `On orders above Rs.${c.minimum_order}` : ''),
    })).filter((c) => c.title)
  }, [coupons])

  useEffect(() => {
    if (activeCouponsList.length <= 1) return
    const timer = setInterval(() => {
      setActiveCouponIdx((prev) => (prev + 1) % activeCouponsList.length)
    }, 3500)
    return () => clearInterval(timer)
  }, [activeCouponsList.length])

  const originalCartTotal = useMemo(() => {
    return displayCart.reduce((sum, item) => {
      const origPrice = Number(item.originalPrice || item.original_price || (Number(item.lineTotal || item.price) + 100))
      return sum + origPrice
    }, 0)
  }, [displayCart])

  const menuModalItems = useMemo(() => {
    const subs = service?.sub_services || service?.subServices || []
    if (subs.length > 0) {
      return subs.map((sub) => ({
        id: sub.id,
        slug: sub.slug || sub.name,
        name: sub.name,
        image: sub.icon || sub.image || service?.image,
        type: 'sub_service',
      }))
    }
    return groups.map((g) => ({
      id: g.id,
      slug: g.id,
      name: formatDisplayName(g.name),
      image: g.image || service?.image,
      type: 'group',
    }))
  }, [service, groups])

  const handleMenuSelect = useCallback((item) => {
    setIsMenuModalOpen(false)
    if (item.type === 'group' || document.getElementById(`section-${item.id}`)) {
      const targetId = `section-${item.id}`
      const elem = document.getElementById(targetId)
      if (elem) {
        if (item.type === 'group') setActiveGroup(item.id)
        elem.scrollIntoView({ behavior: 'smooth', block: 'start' })
        return
      }
    }

    const headingElem = Array.from(document.querySelectorAll('section [id^="section-"] h2, section h2')).find(
      (el) => el.textContent?.trim()?.toLowerCase() === item.name?.trim()?.toLowerCase()
    )
    if (headingElem) {
      headingElem.scrollIntoView({ behavior: 'smooth', block: 'start' })
      return
    }

    if (item.type === 'sub_service') {
      if (String(selectedSubServiceId) === String(item.id)) {
        document.querySelector('.scroll-mt-28')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      } else {
        const slug = service?.slug || service?.name || ''
        const subSlug = item.slug || item.name
        const cleanServiceSlug = slug.toString().toLowerCase().replace(/\s+/g, '-')
        const cleanSubSlug = subSlug.toString().toLowerCase().replace(/\s+/g, '-')
        window.location.href = `/services/${cleanServiceSlug}/${cleanSubSlug}`
      }
    }
  }, [selectedSubServiceId, service, setActiveGroup])
  const promiseContent = content.service_promise?.[0]
  const promiseItems = promiseContent?.metadata?.items || ['Verified Professionals', 'Hassle Free Booking', 'Transparent Pricing']

  if (isContentLoading) {
    return (
      <main className="min-h-screen bg-[#F6FBFF] text-[#003F86]">
        <Navbar
          appSettings={appSettings}
          isLoggedIn={isLoggedIn}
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
          user={user}
        />
        <ServiceDetailSkeleton />
        <div className="hidden lg:block">
          <Footer appSettings={appSettings} services={service ? [service] : []} />
        </div>
      </main>
    )
  }

  if (!service) {
    return (
      <main className="min-h-screen bg-[#F6FBFF] text-[#003F86]">
        <Navbar
          appSettings={appSettings}
          isLoggedIn={isLoggedIn}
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
          user={user}
        />
        <section className="mx-auto max-w-4xl px-5 py-20 text-center">
          <h1 className="text-3xl font-bold">Service not found</h1>
          <button className="mt-6 rounded-md bg-[#003F86] px-5 py-3 text-sm font-bold text-white" onClick={onShowServices} type="button">
            View all services
          </button>
        </section>
      </main>
    )
  }

  return (
    <main className="min-h-screen bg-[#F6FBFF] text-[#003F86]">
      <div className="hidden lg:block sticky top-0 z-40 bg-white">
        <Navbar
          appSettings={appSettings}
          isLoggedIn={isLoggedIn}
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
          user={user}
        />
      </div>

      {/* Mobile Urban Company Style Header & Hero Section */}
      {isMobileSearchOpen ? (
        <header className="sticky top-0 z-50 bg-white border-b border-slate-200 px-3 py-2.5 flex items-center gap-2 lg:hidden shadow-xs">
          <button
            type="button"
            onClick={closeMobileSearch}
            aria-label="Back from search"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-neutral-800 hover:bg-neutral-100 active:scale-90 transition duration-150"
          >
            <svg className="h-5 w-5 stroke-[2.2]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" d="M10 19l-7-7m0 0l7-7m-7 7h18" />
            </svg>
          </button>
          <div className="relative flex-1 flex items-center min-w-0">
            <svg className="absolute left-3.5 h-4 w-4 text-slate-400 stroke-[2.2] pointer-events-none" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
            <input
              ref={mobileSearchInputRef}
              type="text"
              value={mobileSearchQuery}
              onChange={(e) => setMobileSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  if (matchingLocalPackages.length > 0) {
                    handleSelectLocalPackage(matchingLocalPackages[0])
                  } else if (matchingGlobalSuggestions.length > 0) {
                    handleSelectGlobalSuggestion(matchingGlobalSuggestions[0])
                  } else if (mobileSearchQuery.trim()) {
                    onGlobalSearch?.(mobileSearchQuery.trim())
                    closeMobileSearch()
                  }
                } else if (e.key === 'Escape') {
                  closeMobileSearch()
                }
              }}
              placeholder={`Search in ${activeSubService ? activeSubService.name : (service?.name || 'services')}...`}
              className="h-10 w-full rounded-full border border-slate-200 bg-slate-50/80 pl-10 pr-9 text-xs font-semibold text-slate-900 placeholder:text-slate-400 focus:border-[#003F86] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#003F86]/10 transition"
              autoFocus
            />
            {mobileSearchQuery && (
              <button
                type="button"
                onClick={() => {
                  setMobileSearchQuery('')
                  mobileSearchInputRef.current?.focus()
                }}
                className="absolute right-3 flex h-5 w-5 items-center justify-center rounded-full bg-slate-200 text-slate-600 hover:bg-slate-300 text-[11px] font-black"
                aria-label="Clear search"
              >
                ✕
              </button>
            )}
          </div>
        </header>
      ) : (
        <header className="sticky top-0 z-40 bg-white border-b border-neutral-100 px-3.5 py-2.5 flex items-center justify-between gap-2 lg:hidden shadow-xs">
          <div className="flex items-center gap-2 min-w-0 flex-1 pr-1">
            <button
              type="button"
              onClick={onShowServices}
              aria-label="Back"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-neutral-800 hover:bg-neutral-100 active:scale-90 transition duration-150"
            >
              <svg className="h-5 w-5 stroke-[2.2]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
              </svg>
            </button>
            <span
              className={`text-sm sm:text-base font-bold text-neutral-900 tracking-tight truncate leading-snug transition-all duration-300 transform ${
                isHeaderScrolled ? 'opacity-100 translate-x-0' : 'opacity-0 -translate-x-2 pointer-events-none absolute left-12 w-0 overflow-hidden'
              }`}
            >
              {activeSubService ? activeSubService.name : getServiceTitle(service)}
            </span>
          </div>
          <div className="flex items-center gap-1 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={openMobileSearch}
              aria-label="Search"
              className="flex h-9 w-9 items-center justify-center rounded-full text-neutral-800 hover:bg-neutral-100 active:scale-90 transition duration-150"
            >
              <svg className="h-5 w-5 stroke-[2.2]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
            </button>
            <button
              type="button"
              onClick={() => {
                if (navigator.share) {
                  navigator.share({ title: service?.name, url: window.location.href }).catch(() => {})
                }
              }}
              aria-label="Share"
              className="flex h-9 w-9 items-center justify-center rounded-full text-neutral-800 hover:bg-neutral-100 active:scale-90 transition duration-150"
            >
              <svg className="h-5 w-5 stroke-[2.2]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z" />
              </svg>
            </button>
          </div>
        </header>
      )}

      {/* Mobile Search Overlay Panel */}
      {isMobileSearchOpen && (
        <div className="fixed inset-x-0 top-[61px] bottom-0 z-50 bg-white overflow-y-auto lg:hidden flex flex-col pb-24 shadow-2xl">
          {!mobileSearchQuery.trim() ? (
            <div>
              {/* Quick Jump Pills for Groups */}
              {groups.length > 0 && (
                <div className="p-3.5 border-b border-slate-100 bg-slate-50/70">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-2">
                    Sections in this service
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {groups.map((group) => (
                      <button
                        key={group.id}
                        type="button"
                        onClick={() => {
                          closeMobileSearch()
                          setActiveGroup(group.id)
                          document.getElementById(`section-${group.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                        }}
                        className="flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-bold text-slate-700 shadow-2xs hover:border-[#003F86] hover:text-[#003F86] active:scale-95 transition"
                      >
                        <span>{formatDisplayName(group.name)}</span>
                        <span className="text-[10px] text-slate-400 font-medium">({group.packages.length})</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* All Packages in This Service */}
              <div className="px-3.5 pt-3 pb-1 border-b border-slate-100 bg-white">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Packages in this service ({packages.length})
                </p>
              </div>
              <div className="divide-y divide-slate-100">
                {packages.map((item, itemIndex) => (
                  <div
                    key={`${item.id ?? item.name}-${itemIndex}`}
                    onClick={() => handleSelectLocalPackage(item)}
                    className="flex items-center justify-between gap-3 p-3.5 hover:bg-slate-50 active:bg-blue-50/40 transition cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <div className="h-12 w-12 shrink-0 overflow-hidden rounded-xl bg-slate-100 border border-slate-200/80">
                        <img loading="lazy" decoding="async"
                          className="h-full w-full object-cover"
                          src={packageImageUrl(item.image || service?.image)} {...thumbImg(packageImageUrl(item.image || service?.image), 160)}
                          alt={item.name}
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold text-slate-900 leading-snug line-clamp-1">{item.name}</p>
                        <div className="mt-1 flex items-center gap-2 text-xs text-slate-600">
                          <span className="font-extrabold text-neutral-900">Rs. {item.price}</span>
                          {item.rating && (
                            <span className="inline-flex items-center gap-0.5 text-blue-700 font-bold text-[11px]">
                              <span>★</span> {item.rating}
                            </span>
                          )}
                          {item.duration && (
                            <span className="text-slate-400">• {item.duration}</span>
                          )}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation()
                        handleSelectLocalPackage(item)
                      }}
                      className="shrink-0 rounded-lg bg-blue-50 px-2.5 py-1 text-[11px] font-bold text-[#003F86] hover:bg-[#003F86] hover:text-white transition"
                    >
                      View →
                    </button>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div>
              {/* Local Matches */}
              {matchingLocalPackages.length > 0 && (
                <div>
                  <div className="px-3.5 py-2 bg-blue-50/70 border-b border-blue-100 flex items-center justify-between">
                    <span className="text-[11px] font-bold text-[#003F86] uppercase tracking-wider">
                      In this service ({matchingLocalPackages.length})
                    </span>
                  </div>
                  <div className="divide-y divide-slate-100">
                    {matchingLocalPackages.map((item, itemIndex) => (
                      <div
                        key={`${item.id ?? item.name}-${itemIndex}`}
                        onClick={() => handleSelectLocalPackage(item)}
                        className="flex items-center justify-between gap-3 p-3.5 hover:bg-slate-50 active:bg-blue-50/40 transition cursor-pointer"
                      >
                        <div className="flex items-center gap-3 min-w-0 flex-1">
                          <div className="h-12 w-12 shrink-0 overflow-hidden rounded-xl bg-slate-100 border border-slate-200/80">
                            <img loading="lazy" decoding="async"
                              className="h-full w-full object-cover"
                              src={packageImageUrl(item.image || service?.image)} {...thumbImg(packageImageUrl(item.image || service?.image), 160)}
                              alt={item.name}
                            />
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-bold text-slate-900 leading-snug line-clamp-1">
                              {highlightMatch(item.name, mobileSearchQuery)}
                            </p>
                            <div className="mt-1 flex items-center gap-2 text-xs text-slate-600">
                              <span className="font-extrabold text-neutral-900">Rs. {item.price}</span>
                              {item.rating && (
                                <span className="inline-flex items-center gap-0.5 text-blue-700 font-bold text-[11px]">
                                  <span>★</span> {item.rating}
                                </span>
                              )}
                              {item.duration && (
                                <span className="text-slate-400">• {item.duration}</span>
                              )}
                            </div>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            handleSelectLocalPackage(item)
                          }}
                          className="shrink-0 rounded-lg bg-blue-50 px-2.5 py-1 text-[11px] font-bold text-[#003F86] hover:bg-[#003F86] hover:text-white transition"
                        >
                          View →
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Global Matches */}
              {matchingGlobalSuggestions.length > 0 && (
                <div>
                  <div className="px-3.5 py-2 bg-slate-100/80 border-b border-slate-200 flex items-center justify-between">
                    <span className="text-[11px] font-bold text-slate-600 uppercase tracking-wider">
                      In other services ({matchingGlobalSuggestions.length})
                    </span>
                  </div>
                  <div className="divide-y divide-slate-100">
                    {matchingGlobalSuggestions.map((suggestion, idx) => (
                      <div
                        key={`${suggestion.name}-${idx}`}
                        onClick={() => handleSelectGlobalSuggestion(suggestion)}
                        className="flex items-center justify-between gap-3 p-3.5 hover:bg-slate-50 active:bg-blue-50/40 transition cursor-pointer"
                      >
                        <div className="flex items-center gap-3 min-w-0 flex-1">
                          <div className="h-11 w-11 shrink-0 overflow-hidden rounded-xl bg-slate-100 border border-slate-200/80">
                            <img loading="lazy" decoding="async" className="h-full w-full object-cover" src={suggestion.image} {...thumbImg(suggestion.image, 96)} alt="" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-bold text-slate-800 leading-snug line-clamp-1">
                              {highlightMatch(suggestion.name, mobileSearchQuery)}
                            </p>
                            <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                              {suggestion.serviceName && (
                                <span className="rounded bg-slate-100 px-1.5 py-0.2 text-[10px] font-bold text-slate-600">
                                  {suggestion.serviceName}
                                </span>
                              )}
                              {suggestion.price && (
                                <span className="font-bold text-slate-800">{suggestion.price}</span>
                              )}
                              {suggestion.rating && (
                                <span>★ {suggestion.rating}</span>
                              )}
                            </div>
                          </div>
                        </div>
                        <svg className="h-4 w-4 text-slate-400 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M9 5l7 7-7 7" />
                        </svg>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* No matches */}
              {matchingLocalPackages.length === 0 && matchingGlobalSuggestions.length === 0 && (
                <div className="px-6 py-12 text-center">
                  <div className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-slate-100 text-slate-400 mb-3">
                    <svg className="h-6 w-6 stroke-[2]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                    </svg>
                  </div>
                  <p className="text-sm font-bold text-slate-800">No results found for &ldquo;{mobileSearchQuery}&rdquo;</p>
                  <p className="mt-1 text-xs text-slate-500">Try a different keyword or explore all services</p>
                  <button
                    type="button"
                    onClick={() => {
                      closeMobileSearch()
                      onShowServices?.()
                    }}
                    className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[#003F86] px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-[#0054A6] transition"
                  >
                    Browse all services
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      <section className="bg-white px-5 pt-4 pb-2 lg:hidden">
        <div className="flex flex-col">
          {activeSubService && (
            <div className="mb-1 flex flex-wrap items-center gap-2 text-xs font-extrabold text-[#3B7712]">
              <span className="uppercase tracking-wider">{service?.name}</span>
              <span>/</span>
              <span className="text-[#003F86]">{activeSubService.name}</span>
            </div>
          )}
          <h1 className="text-2xl sm:text-3xl font-extrabold text-neutral-900 tracking-tight leading-tight">
            {activeSubService ? activeSubService.name : getServiceTitle(service)}
          </h1>
          <div className="mt-1.5 flex items-center gap-1.5 text-sm font-semibold text-neutral-700">
            <button
              className="flex items-center gap-1 text-neutral-800 focus:outline-none"
              onClick={() => setReviewsTarget({ type: 'service', item: service })}
              type="button"
            >
              <RatingStars rating={service.rating || 0} />
              <span className="ml-1 text-neutral-800 font-bold">{service.rating || 'No ratings yet'}</span>
              {service.metadata?.bookings ? (
              <span className="text-neutral-500 font-normal">({service.metadata.bookings})</span>
              ) : null}
            </button>
          </div>

          {/* Automatic Horizontally Scrolling Coupon Carousel */}
          <div className="my-4 overflow-hidden rounded-2xl border border-neutral-200/80 bg-white shadow-xs">
            <div
              className="flex transition-transform duration-500 ease-in-out"
              style={{ transform: `translateX(-${activeCouponIdx * 100}%)` }}
            >
              {activeCouponsList.map((coupon, idx) => (
                <div key={coupon.id || idx} className="w-full shrink-0 p-3.5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3.5 min-w-0 flex-1">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#167634] font-black text-white text-sm shadow-xs">%</span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold text-neutral-900 truncate">{coupon.title}</p>
                      <p className="text-xs font-medium text-neutral-500 mt-0.5 truncate">{coupon.description}</p>
                    </div>
                  </div>
                  <div className="border-l border-neutral-200 pl-3.5 text-center shrink-0">
                    <span className="text-xs font-extrabold text-neutral-800">{idx + 1}/{activeCouponsList.length}</span>
                    <div className="mt-1 flex justify-center gap-1">
                      {activeCouponsList.map((_, dotIdx) => (
                        <span
                          key={dotIdx}
                          onClick={() => setActiveCouponIdx(dotIdx)}
                          className={`h-1.5 w-1.5 rounded-full transition-colors duration-300 cursor-pointer ${
                            dotIdx === activeCouponIdx ? 'bg-neutral-800 scale-110' : 'bg-neutral-300'
                          }`}
                        />
                      ))}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Divider */}
      <div className="h-2.5 bg-[#F4F5F8] lg:hidden" />

      {/* Mobile Service Package Groups / Categories Grid */}
      <section className="px-2 py-5 border-b border-neutral-100 lg:hidden">
        <div className="grid grid-cols-3 gap-x-4 gap-y-5 max-w-md sm:max-w-md mx-auto">
          {groups.map((group) => (
            <button
              key={group.id}
              onClick={() => {
                setActiveGroup(group.id)
                document.getElementById(`section-${group.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
              }}
              type="button"
              className="group flex flex-col items-center text-center cursor-pointer focus:outline-none transition-transform duration-200 active:scale-95"
            >
              <div className="h-[76px] w-[76px] sm:h-[84px] sm:w-[84px] rounded-[11px] bg-slate-100 overflow-hidden shadow-xs border border-neutral-200/80 transition-transform duration-200 group-hover:scale-105 flex items-center justify-center">
                {group.image ? (
                  <img loading="eager" decoding="async" src={group.image} {...thumbImg(group.image, 160)} alt={formatDisplayName(group.name)} className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-110" />
                ) : (
                  <img loading="eager" decoding="async" src={service?.image} {...thumbImg(service?.image, 160)} alt={formatDisplayName(group.name)} className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-110" />
                )}
              </div>
              <span className="mt-2 text-sm sm:text-[13px] font-semibold text-neutral-800 leading-tight line-clamp-2 px-1 group-hover:text-[#003F86] transition-colors">
                {formatDisplayName(group.name)}
              </span>
            </button>
          ))}
        </div>
      </section>

      {/* Divider */}
      <div className="h-2.5 bg-[#F4F5F8] lg:hidden mb-2" />

      {/* Desktop header: title + description on the left, quick facts (rating, services, starting price) on the right. */}
      <section className="hidden lg:block border-b border-blue-100 bg-gradient-to-r from-[#EEF5FF] via-[#F8FBFF] to-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-10 px-5 py-6 lg:px-8">
          <div className="min-w-0 flex-1">
            <button className="group mb-3 inline-flex cursor-pointer items-center gap-1.5 text-blue-700 transition-colors hover:text-[#003F86]" onClick={onShowServices} type="button">
              <svg className="h-3.5 w-3.5 transition-transform group-hover:-translate-x-0.5" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" viewBox="0 0 24 24">
                <path d="M19 12H5M12 19l-7-7 7-7" />
              </svg>
              {/* Size on the span: the global button font reset overrides text-* on the button itself. */}
              <span className="text-xs font-semibold">Back to all services</span>
            </button>
            {activeSubService && (
              <div className="mb-1 flex flex-wrap items-center gap-1.5 text-[11px] font-extrabold text-[#3B7712]">
                <span className="uppercase tracking-wider">{service?.name}</span>
                <span className="text-slate-300">/</span>
                <span className="text-[#003F86]">{activeSubService.name}</span>
              </div>
            )}
            <h1 className="text-[28px] font-extrabold leading-tight tracking-tight text-[#003F86]">
              {activeSubService ? activeSubService.name : getServiceTitle(service)}
            </h1>
          </div>

          {(() => {
            const prices = packages.map((item) => getPackageAmount(item.price)).filter((value) => value > 0)
            const startingPrice = prices.length ? Math.min(...prices) : 0
            const factCard = 'flex min-w-[132px] flex-col justify-center rounded-xl border border-blue-100 bg-white px-4 py-3 shadow-[0_1px_3px_rgba(0,63,134,0.06)]'
            return (
              // Facts on top, the service description right under them (same width as the cards).
              <div className="flex shrink-0 flex-col items-stretch gap-2.5">
              <div className="flex items-stretch gap-3">
                <button
                  className={`${factCard} cursor-pointer text-left transition hover:border-blue-300 hover:shadow-md`}
                  onClick={() => setReviewsTarget({ type: 'service', item: service })}
                  type="button"
                >
                  <span className="flex items-center gap-1.5 text-lg font-extrabold leading-tight text-[#003F86]">
                    <svg aria-hidden="true" className="h-4 w-4 text-amber-400" fill="currentColor" viewBox="0 0 20 20"><path d="M10 1.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L10 14.9l-5.2 2.7 1-5.8L1.5 7.7l5.9-.9L10 1.5z" /></svg>
                    {service.rating || '–'}
                  </span>
                  <span className="mt-0.5 text-xs font-semibold text-slate-500 rating-dotted-underline">{service.rating ? 'See reviews' : 'No ratings yet'}</span>
                </button>
                <div className={factCard}>
                  <span className="text-lg font-extrabold leading-tight text-[#003F86]">{packages.length}</span>
                  <span className="mt-0.5 text-xs font-semibold text-slate-500">{packages.length === 1 ? 'Service' : 'Services'} available</span>
                </div>
                {startingPrice ? (
                  <div className={factCard}>
                    <span className="text-lg font-extrabold leading-tight text-[#003F86]">Rs. {startingPrice.toLocaleString('en-IN')}</span>
                    <span className="mt-0.5 text-xs font-semibold text-slate-500">Starting from</span>
                  </div>
                ) : null}
              </div>
              {service.description ? (
                <p className="w-0 min-w-full text-xs leading-5 text-slate-600">{service.description}</p>
              ) : null}
              </div>
            )
          })()}
        </div>
      </section>

      <section className="mx-auto grid max-w-7xl gap-6 px-4 sm:px-5 py-2 lg:pt-3 lg:pb-8 lg:grid-cols-[300px_minmax(0,1fr)_320px] lg:px-8">
        <aside className="hidden lg:block h-fit rounded-xl border border-blue-100 bg-white p-4 shadow-sm lg:sticky lg:top-[108px]">
          <div className="flex items-center gap-3">
            <p className="shrink-0 text-sm font-bold text-blue-900">Select a service</p>
            <div className="h-px flex-1 bg-[#003F86]/10" />
          </div>

          <div className="mt-3.5 grid grid-cols-[repeat(3,minmax(0,1fr))] items-start gap-x-3 gap-y-3">
            {groups.map((group) => (
              <button
                className="group grid min-h-[120px] min-w-0 grid-rows-[56px_1fr] justify-items-center text-center focus:outline-none cursor-pointer transition duration-200 hover:-translate-y-0.5"
                key={group.id}
                onClick={() => {
                  setActiveGroup(group.id)
                  document.getElementById(`section-${group.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                }}
                type="button"
              >
                <span
                  className={`mx-auto grid h-[56px] w-[56px] place-items-center overflow-hidden rounded-xl border transition-all duration-200 ${
                    displayActiveGroup === group.id ? 'border-[#003F86] shadow-[0_0_0_2px_rgba(0,84,166,0.22)]' : 'border-transparent group-hover:border-blue-200'
                  }`}
                >
                  {group.image ? (
                    <img loading="lazy" decoding="async" className="h-full w-full object-cover rounded-[10px] p-0.5 transition duration-300 group-hover:scale-110" src={group.image} {...thumbImg(group.image, 160)} alt="" />
                  ) : (
                    <img loading="lazy" decoding="async" className="h-full w-full object-cover rounded-[10px] p-0.5 transition duration-300 group-hover:scale-110" src={service?.image} {...thumbImg(service?.image, 160)} alt="" />
                  )}
                </span>
                <span className="mt-2 block min-h-[50px] w-full min-w-0 text-xs font-semibold capitalize leading-4 [overflow-wrap:anywhere]">
                  <span className="relative inline-block max-w-full pb-0.5 transition-colors duration-200 group-hover:text-[#003F86]">
                    {formatDisplayName(group.name)}
                    <span className="absolute bottom-0 left-1/2 h-[2px] w-0 -translate-x-1/2 rounded-full bg-[#003F86] transition-all duration-300 ease-out group-hover:w-full" />
                  </span>
                </span>
              </button>
            ))}
          </div>
        </aside>

        <div className="grid gap-3 sm:gap-5 pb-48 sm:pb-52 lg:pb-0">
          {groups.map((group) => (
            <section
              className="overflow-hidden rounded-xl sm:rounded-lg border border-neutral-200/80 sm:border-blue-100 bg-white shadow-xs sm:shadow-sm scroll-mt-24"
              id={`section-${group.id}`}
              key={group.id}
              onMouseEnter={() => setActiveGroup(group.id)}
            >
              <div className="border-b border-neutral-100 sm:border-blue-100 px-3.5 py-2.5 sm:px-5 sm:py-3 bg-[#F8FAFC]/50 sm:bg-white">
                <h2 className="text-base sm:text-xl font-extrabold text-slate-900 leading-tight">{formatDisplayName(group.name)}</h2>
              </div>

              <div className="divide-y divide-neutral-200/60 sm:divide-black/10">
                {group.packages.map((item, itemIndex) => {
                  const bannerMedia = item.banner_media || item.bannerMedia
                  const isVideo = isVideoMedia(bannerMedia)
                  const domId = `package-${String(item.id || item.name).toLowerCase().replace(/[^a-z0-9]+/g, '-')}`
                  const isHighlighted = highlightedPackageId === (item.id || item.name)

                  return (
                    <div
                      id={domId}
                      className={`flex flex-col transition-all duration-500 scroll-mt-28 ${
                        isHighlighted ? 'bg-blue-50/80 ring-2 ring-[#003F86] rounded-xl shadow-md' : ''
                      }`}
                      key={`${group.id}-${item.id ?? item.name}-${itemIndex}`}
                    >
                      {bannerMedia ? (
                        <div className="px-3.5 pt-3 sm:px-5 sm:pt-4">
                          {isVideo ? (
                            <div className="w-full overflow-hidden rounded-xl bg-black aspect-video max-h-[480px] relative shadow-xs border border-slate-300">
                              <video
                                autoPlay
                                className="h-full w-full object-contain"
                                controls
                                loop
                                muted
                                playsInline
                                preload="auto"
                                src={packageImageUrl(bannerMedia)} {...thumbImg(packageImageUrl(bannerMedia), 960)}
                              />
                            </div>
                          ) : (
                            <div className="w-full overflow-hidden rounded-xl bg-slate-100 relative shadow-xs border border-slate-200/80">
                              <img loading="lazy" decoding="async"
                                alt={`${item.name} banner`}
                                className="block w-full h-auto max-h-[480px] object-contain"
                                src={packageImageUrl(bannerMedia)} {...thumbImg(packageImageUrl(bannerMedia), 960)}
                              />
                            </div>
                          )}
                        </div>
                      ) : null}

                      <article className="group flex items-start justify-between gap-3.5 sm:gap-5 px-4 py-3.5 sm:px-5 sm:py-4">
                        <div className="flex-1 min-w-0 pr-1 sm:pr-2">
                          <h3 className="text-[15px] sm:text-[16.5px] font-bold leading-snug text-[#003F86]">{item.name}</h3>

                          <button
                            className="mt-0.5 flex items-center gap-1 rounded-md text-left text-[10.5px] sm:text-[11.5px] text-blue-800 transition hover:text-blue-700 focus:outline-none"
                            onClick={() => setReviewsTarget({ type: 'package', item })}
                            type="button"
                          >
                            <span className="grid h-3 w-3 sm:h-3.5 sm:w-3.5 place-items-center rounded-full bg-blue-700 text-[7px] sm:text-[9px] font-bold leading-none text-white">
                              ★
                            </span>
                            <span className="rating-dotted-underline font-normal text-neutral-600 sm:font-medium">{item.rating} ({item.jobs || 'New service'})</span>
                          </button>

                          <div className="mt-1.5 flex flex-wrap items-center gap-1.5 sm:gap-2 text-[11.5px] sm:text-xs text-neutral-600">
                            <span className="text-[14.5px] sm:text-[15px] font-extrabold text-neutral-900">Rs. {item.price}</span>
                            {(item.originalPrice || item.original_price) && (
                              <span className="text-[11.5px] sm:text-xs text-neutral-400 line-through font-normal">Rs. {item.originalPrice || item.original_price}</span>
                            )}
                            <span className="text-neutral-300">•</span>
                            <span>{item.duration}</span>
                          </div>

                          {isBuilderPackage(item) ? (
                            <ul className="mt-2 space-y-1 border-t border-dashed border-slate-200 pt-2 text-[12px] sm:text-[12.5px] leading-snug text-neutral-600">
                              {priceBuild(getBuilderConfig(item), getDefaultSelections(getBuilderConfig(item))).lines.map((line) => (
                                <li className="flex gap-1.5" key={line.title}>
                                  <span aria-hidden="true" className="text-neutral-400">•</span>
                                  <span><span className="font-bold text-neutral-800">{line.title}</span>: {line.text}</span>
                                </li>
                              ))}
                            </ul>
                          ) : item.description ? (
                            <p className="mt-1.5 sm:mt-2 text-[12px] sm:text-[12.5px] leading-relaxed text-neutral-500 line-clamp-2">
                              {item.description}
                            </p>
                          ) : null}

                          {isBuilderPackage(item) ? (
                            <button
                              className="mt-2.5 rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-slate-800 hover:border-[#003F86] hover:text-[#003F86] focus:outline-none"
                              onClick={() => {
                                // Already in the cart: open with the customer's current picks so they edit that build.
                                const inCart = cart.find((cartItem) => String(cartItem.id) === String(item.id) && cartItem.builderSelections?.length)
                                setBuilderTarget({ pkg: item, selections: inCart?.builderSelections, quantity: inCart?.quantity })
                              }}
                              type="button"
                            >
                              <span className="text-[12.5px] sm:text-[13px] font-bold">Edit your package</span>
                            </button>
                          ) : (
                            <button
                              className="mt-1.5 sm:mt-2 text-[12.5px] sm:text-[13px] font-extrabold text-blue-700 hover:text-blue-800 focus:outline-none inline-block"
                              onClick={() => setSelectedDetails(item)}
                              type="button"
                            >
                              View details
                            </button>
                          )}
                        </div>

                        <div className="flex flex-col items-center shrink-0 w-[108px] sm:w-36 md:w-40 pt-0.5">
                          <div className="relative aspect-square w-full overflow-hidden rounded-xl bg-slate-100">
                            {item.offer && (
                              <div className="absolute left-2 top-2 z-10 max-w-[calc(100%-1rem)] rounded-md bg-[#167634] px-1.5 sm:px-2 py-0.5 text-center text-[10px] sm:text-xs font-extrabold text-white shadow-sm truncate">
                                {item.offer}
                              </div>
                            )}
                            {/* Image opens the same "View details" modal as the link. */}
                            <button
                              aria-label={`View details of ${item.name}`}
                              className="block h-full w-full cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                              onClick={() => setSelectedDetails(item)}
                              type="button"
                            >
                              <img loading="lazy" decoding="async"
                                className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                                src={packageImageUrl(item.image || service.image)} {...thumbImg(packageImageUrl(item.image || service.image), 240)}
                                alt={item.name}
                              />
                            </button>
                          </div>
                          {isBuilderPackage(item) ? (() => {
                            const builderQty = getBuilderCartCount(item)
                            // One cart line per package (see replaceBuilderCartLine); − / + change that line.
                            // Older carts may still hold several lines, so act on the latest one.
                            const lastBuild = [...cart].reverse().find((cartItem) => String(cartItem.id) === String(item.id))
                            const lastKey = lastBuild ? getCartItemKey(lastBuild) : ''

                            if (!builderQty) {
                              return (
                                <button
                                  className="relative z-10 -mt-3 sm:-mt-5 h-8 sm:h-9 min-w-[84px] sm:min-w-24 rounded-lg border border-blue-300 bg-white px-3 text-blue-700 shadow-md hover:border-blue-500"
                                  onClick={() => onAddToCart({ ...makeBuilderCartItem(item), serviceName: service.name, groupName: formatDisplayName(group.name) })}
                                  type="button"
                                >
                                  <span className="text-[13px] sm:text-sm font-bold">Add</span>
                                </button>
                              )
                            }

                            return (
                                <div className="relative z-10 -mt-3 sm:-mt-5 grid h-8 sm:h-9 min-w-[84px] sm:min-w-24 grid-cols-3 items-center overflow-hidden rounded-lg border border-blue-300 bg-white text-blue-700 shadow-md">
                                  <button aria-label={`Remove one ${item.name}`} className="h-full px-2 hover:bg-blue-50" onClick={() => onUpdateQuantity(lastKey, Number(lastBuild.quantity || 0) - 1)} type="button">
                                    <span className="text-base sm:text-lg font-bold leading-none">−</span>
                                  </button>
                                  <span className="text-center text-[13px] sm:text-sm font-bold text-[#003F86]">{builderQty}</span>
                                  <button aria-label={`Add one more ${item.name}`} className="h-full px-2 hover:bg-blue-50" onClick={() => onUpdateQuantity(lastKey, Number(lastBuild.quantity || 0) + 1)} type="button">
                                    <span className="text-base sm:text-lg font-bold leading-none">+</span>
                                  </button>
                                </div>
                            )
                          })() : (
                          <QuantityStepper
                            className="relative z-10 -mt-3 sm:-mt-5 h-8 sm:h-9 min-w-[84px] sm:min-w-24 text-[13px] sm:text-sm shadow-md"
                            item={{ ...item, serviceName: service.name, groupName: formatDisplayName(group.name), originalPrice: item.originalPrice || item.original_price }}
                            // Packages with options: Add first shows the options so the customer picks one.
                            onAdd={(cartItem) => (
                              getPackageOptions(item).length > 1 && !getPackageQuantity(item)
                                ? setSelectedDetails(item)
                                : onAddToCart(cartItem)
                            )}
                            onUpdateQuantity={onUpdateQuantity}
                            quantity={getPackageQuantity(item)}
                          />
                          )}
                          {getPackageOptions(item).length > 1 ? (
                            <button
                              className="mt-1 text-blue-700 text-center hover:underline focus:outline-none"
                              onClick={() => setSelectedDetails(item)}
                              type="button"
                            >
                              {/* Size on the span: the global button font reset overrides text-* on the button itself. */}
                              <span className="text-[11px] sm:text-xs font-semibold leading-tight">
                                {getPackageOptions(item).length - 1} {getPackageOptions(item).length - 1 === 1 ? 'Option' : 'Options'}
                              </span>
                            </button>
                          ) : null}
                        </div>
                      </article>
                    </div>
                  )
                })}
              </div>
            </section>
          ))}
        </div>

        <aside className="hidden lg:block h-fit lg:sticky lg:top-[108px] space-y-3.5">
          <div className="rounded-xl border border-blue-100 bg-white p-4 shadow-sm">
            <h2 className="text-base font-bold text-[#003F86]">Cart</h2>
            {displayCart.length === 0 ? (
              <div className="mt-3 rounded-lg bg-[#F6FBFF] p-4 text-center">
                <div className="mx-auto grid h-10 w-10 place-items-center rounded-full bg-white text-[#003F86]">
                 <svg aria-hidden="true" className="h-6 w-6" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" viewBox="0 0 24 24"><circle cx="9" cy="20" r="1.5"></circle><circle cx="18" cy="20" r="1.5"></circle><path d="M3 4h2l2.2 10.4a2 2 0 0 0 2 1.6h7.7a2 2 0 0 0 1.9-1.4L21 7H6"></path></svg>
                </div>
                <p className="mt-2 text-xs font-semibold text-blue-700">No items in your cart</p>
              </div>
            ) : (
              <div className="mt-3 grid gap-2.5">
                {displayCart.map((item) => {
                  const qty = Number(item.quantity || 0)
                  const lineTotal = getPackageAmount(item.price) * qty
                  const cartKey = getCartItemKey(item)

                  // "Make your own package" build: stepper, picks as a list and an Edit package link.
                  if (item.builderSelections?.length) {
                    const originalTotal = getPackageAmount(item.originalPrice || item.original_price) * qty
                    const sourcePackage = (service?.packages || []).find((pkg) => String(pkg.id) === String(item.id)) || item
                    return (
                      <div className="border-b border-blue-50 pb-2.5 text-[#003F86] last:border-b-0" key={cartKey}>
                        <div className="flex items-start justify-between gap-2">
                          <p className="min-w-0 flex-1 text-[13px] font-bold leading-snug">{item.name}</p>
                          <div className="shrink-0 text-right tabular-nums leading-tight">
                            <p className="text-[13px] font-bold">Rs. {lineTotal.toLocaleString('en-IN')}</p>
                            {originalTotal > lineTotal ? (
                              <p className="text-[11px] text-slate-400 line-through">Rs. {originalTotal.toLocaleString('en-IN')}</p>
                            ) : null}
                          </div>
                        </div>
                        <BuilderCartDetails
                          item={item}
                          onEdit={() => setBuilderTarget({ pkg: sourcePackage, selections: item.builderSelections, quantity: qty })}
                          trailing={(
                          <div className="flex h-7 items-center overflow-hidden rounded-md border border-blue-200 bg-white text-blue-700">
                            <button aria-label={`Remove one ${item.name}`} className="grid h-full w-7 place-items-center hover:bg-blue-50" onClick={() => onUpdateQuantity(cartKey, qty - 1)} type="button">
                              <span className="text-sm font-bold leading-none">−</span>
                            </button>
                            <span className="min-w-6 text-center text-xs font-bold">{qty}</span>
                            <button aria-label={`Add one more ${item.name}`} className="grid h-full w-7 place-items-center hover:bg-blue-50" onClick={() => onUpdateQuantity(cartKey, qty + 1)} type="button">
                              <span className="text-sm font-bold leading-none">+</span>
                            </button>
                          </div>
                          )}
                        />
                      </div>
                    )
                  }

                  return (
                    <div className="flex items-start justify-between gap-3 text-xs text-[#003F86]" key={getCartItemKey(item)}>
                      <div className="min-w-0">
                        <p className="font-semibold leading-snug">
                          {qty} x {item.name}
                        </p>
                        {getItemBuilderLines(item).map((line) => (
                          <p className="mt-0.5 text-[11px] font-normal leading-snug text-slate-500" key={line}>{line}</p>
                        ))}
                      </div>
                      <p className="shrink-0 font-semibold tabular-nums">
                        Rs. {lineTotal.toLocaleString('en-IN')}
                      </p>
                    </div>
                  )
                })}
                <div className="border-t border-blue-100 pt-2.5">
                  <div className="flex justify-between text-sm font-bold text-[#003F86]">
                    <span>Total</span>
                    <span>Rs. {Number(cartTotal).toLocaleString('en-IN')}</span>
                  </div>
                  <button
                    className="mt-2.5 w-full rounded-lg bg-[#003F86] py-2 text-white hover:bg-[#0054A6]"
                    onClick={onOpenCart}
                    type="button"
                  >
                    {/* Size on the span: the global button font reset overrides text-* on the button itself. */}
                    <span className="text-sm font-bold">Continue</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="rounded-xl border border-blue-100 bg-white p-4 shadow-sm">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <svg className="h-5 w-5 text-[#16A34A] shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                    <path d="m9 12 2 2 4-4" />
                  </svg>
                  <h3 className="text-[15px] font-bold leading-tight text-[#0F172A]">{promiseContent?.title || 'Rehanshi Promise'}</h3>
                </div>
                <div className="mt-3.5 grid gap-2.5">
                  {promiseItems.map((item) => (
                    <p className="flex items-center gap-2.5 whitespace-nowrap text-[13px] font-medium text-slate-800" key={item}>
                      <span className="grid h-4 w-4 shrink-0 place-items-center rounded-full bg-[#16A34A] text-[9px] font-bold text-white">
                        ✓
                      </span>
                      <span>{item}</span>
                    </p>
                  ))}
                </div>
              </div>
              <div className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-[#E8F8EE] text-center">
                <span className="text-[9px] font-black uppercase leading-3 text-[#16A34A]">
                  Verified
                  <span className="block">Quality</span>
                </span>
              </div>
            </div>
          </div>

          <a
            href="/contact"
            className="flex items-center justify-between gap-3 rounded-xl border border-blue-100 bg-white p-3.5 shadow-sm hover:border-blue-200 hover:shadow-md transition-all group cursor-pointer text-left"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#1877F2] text-white shadow-xs">
                <svg className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M3 18v-6a9 9 0 0 1 18 0v6" />
                  <path d="M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3zM3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3z" />
                  <path d="M14 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2" />
                </svg>
              </div>
              <div className="min-w-0">
                <h4 className="text-[14px] font-bold text-slate-900 group-hover:text-[#003F86] transition-colors leading-tight">Need help?</h4>
                <p className="text-[12px] text-slate-500 font-medium mt-0.5 truncate">Contact our support team</p>
              </div>
            </div>
            <svg className="h-4 w-4 shrink-0 text-slate-400 group-hover:text-[#003F86] group-hover:translate-x-0.5 transition-all" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
            </svg>
          </a>
        </aside>
      </section>

      <PackageDetailsModal
        key={selectedDetails?.name || 'no-package'}
        item={selectedDetails}
        brands={brands}
        cart={cart}
        onAdd={(addedItem) => {
          const cartItem = isBuilderPackage(addedItem) && !addedItem.builderSelections ? makeBuilderCartItem(addedItem) : addedItem
          onAddToCart({ ...cartItem, serviceName: service.name, originalPrice: cartItem.originalPrice || cartItem.original_price })
        }}
        onClose={() => {
          setSelectedDetails(null)
          onClearSelectedPackage?.()
        }}
        optionPackages={selectedDetails ? getPackageOptions(selectedDetails) : []}
        onOpenReviews={(item) => setReviewsTarget({ type: 'package', item })}
        onSaveReview={onSaveReview}
        onUpdateQuantity={onUpdateQuantity}
        isLoggedIn={isLoggedIn}
        onLogin={onLogin}
        user={user}
        getRateSubServiceIds={(pkg) => {
          // A shortcut sub-service (Fan & Light) shares the rate items of the one it points at (Electrician).
          const ownId = pkg?.sub_service_id
          if (!ownId) return []
          const subs = service?.sub_services || service?.subServices || []
          const redirectId = subs.find((sub) => String(sub.id) === String(ownId))?.metadata?.redirect?.sub_service_id
          return [...new Set([String(ownId), redirectId ? String(redirectId) : ''].filter(Boolean))]
        }}
        reviews={reviews}
        serviceName={service.name}
      />

      {builderTarget ? (
        <PackageBuilderModal
          initialSelections={builderTarget.selections}
          // One cart line per package: saving replaces the package's line (keeping its quantity) instead of adding another.
          onAddToCart={(cartItem) => replaceBuilderCartLine({
            cart,
            cartItem: { ...cartItem, serviceName: service.name },
            quantity: builderTarget.quantity,
            onAddToCart,
            onUpdateQuantity,
          })}
          onClose={() => setBuilderTarget(null)}
          pkg={builderTarget.pkg}
        />
      ) : null}

      {reviewsTarget && (
        <ReviewsModal
          onClose={() => setReviewsTarget(null)}
          packages={packages}
          reviews={reviews}
          service={service}
          target={reviewsTarget}
        />
      )}

      {/* Floating Menu Pill Button (Mobile Only) */}
      <div className={`fixed left-1/2 -translate-x-1/2 z-[65] lg:hidden transition-all duration-300 ${displayCart.length > 0 ? 'bottom-[122px]' : 'bottom-6'}`}>
        <button
          onClick={() => setIsMenuModalOpen(true)}
          type="button"
          aria-label="Open menu"
          className="flex items-center gap-2.5 rounded-full bg-[#222222] hover:bg-[#111111] active:scale-95 text-white px-5 py-2.5 text-sm font-extrabold shadow-xl shadow-black/35 border border-white/15 transition duration-200"
        >
          <svg className="h-4 w-4 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
            <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
          </svg>
          <span className="tracking-wide">Menu</span>
        </button>
      </div>

      {/* Sticky Bottom Cart Bar (Mobile Only) */}
      {displayCart.length > 0 && (
        <div className="fixed bottom-0 left-0 right-0 z-[60] bg-white border-t border-neutral-200/80 shadow-[0_-4px_20px_rgba(0,0,0,0.12)] lg:hidden transition-all duration-300 transform translate-y-0">
          <div className="bg-[#E7F7ED] px-4 py-2 text-[#156E30] text-xs sm:text-sm font-extrabold flex items-center justify-between">
            <span className="flex items-center gap-2">
              <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-[#167634] text-[11px] text-white font-black shadow-xs">%</span>
              <span>{cartTotal >= 1300 ? '🎉 Visitation fee waived off!' : `Add Rs.${1300 - cartTotal} more to save on visitation fee`}</span>
            </span>
            
          </div>
          <div className="p-3.5 px-4 flex items-center justify-between gap-4 bg-white">
            <div>
              <div className="flex items-baseline gap-2">
                <span className="text-xl font-black tracking-tight text-slate-900">Rs.{cartTotal}</span>
                {originalCartTotal > cartTotal && (
                  <span className="text-sm font-semibold text-slate-400 line-through">Rs.{originalCartTotal}</span>
                )}
              </div>
              <p className="text-[11px] font-bold text-[#6338E0] tracking-tight">{displayCart.reduce((acc, item) => acc + (item.quantity || 1), 0)} {displayCart.reduce((acc, item) => acc + (item.quantity || 1), 0) === 1 ? 'item' : 'items'} added</p>
            </div>
            <button
              onClick={onOpenCart}
              type="button"
              className="rounded-xl bg-[#6338E0] hover:bg-[#5229C0] active:scale-95 text-white px-8 py-3 text-sm sm:text-base font-bold shadow-md shadow-[#6338E0]/30 transition duration-200 shrink-0"
              style={{ backgroundColor: '#6338E0' }}
            >
              View Cart
            </button>
          </div>
        </div>
      )}

      {/* Menu / Subservice Modal (Mobile Only, Image 2) */}
      {isMenuModalOpen && (
        <div
          className="fixed inset-0 z-[80] flex flex-col items-center justify-center bg-black/65 p-4 lg:hidden animate-[fadeIn_0.2s_ease-out]"
          onClick={() => setIsMenuModalOpen(false)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="w-full max-w-[410px] sm:max-w-[380px] rounded-2xl bg-white p-5 shadow-2xl animate-[scaleUp_0.2s_ease-out]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="grid grid-cols-3 gap-x-2 gap-y-6 max-h-[65vh] overflow-y-auto custom-thin-scrollbar p-1">
              {menuModalItems.map((item) => (
                <button
                  key={item.id}
                  onClick={() => handleMenuSelect(item)}
                  type="button"
                  className="group flex flex-col items-center text-center cursor-pointer focus:outline-none transition-transform duration-200 active:scale-95"
                >
                  <div className="h-[76px] w-[76px] sm:h-[82px] sm:w-[82px] rounded-[15px] border border-black/5 shadow-xs p-2 flex items-center justify-center overflow-hidden transition-transform duration-200 group-hover:scale-105">
                    {item.image && (typeof item.image === 'string') && (item.image.startsWith('http') || item.image.startsWith('/') || item.image.endsWith('.png') || item.image.endsWith('.svg') || item.image.endsWith('.webp') || item.image.endsWith('.jpg') || item.image.endsWith('.jpeg')) ? (
                      <img loading="lazy" decoding="async"
                        src={packageImageUrl(item.image)} {...thumbImg(packageImageUrl(item.image), 96)}
                        alt={item.name}
                        className="h-12 w-12 sm:h-14 sm:w-14 object-contain transition-transform duration-300 group-hover:scale-110 drop-shadow-xs"
                      />
                    ) : (
                      <span className="text-3xl select-none">{item.image || ''}</span>
                    )}
                  </div>
                  <span className="mt-2 text-xs sm:text-[13px] font-semibold text-neutral-800 leading-tight line-clamp-2 px-1 group-hover:text-[#6338E0] transition-colors">
                    {item.name}
                  </span>
                </button>
              ))}
            </div>
          </div>

          <button
            onClick={() => setIsMenuModalOpen(false)}
            type="button"
            aria-label="Close menu modal"
            className="mt-6 h-12 w-12 rounded-full bg-white text-neutral-900 shadow-xl flex items-center justify-center transition-transform active:scale-90 hover:scale-105"
          >
            <svg className="h-6 w-6 stroke-[2.5]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
      )}

      <div className="hidden lg:block">
        <Footer appSettings={appSettings} services={service ? [service] : []} />
      </div>
    </main>
  )
}

export default ServiceDetailPage
