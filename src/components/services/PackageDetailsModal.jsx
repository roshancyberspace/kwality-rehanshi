import { Fragment, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { LazyAuthModal as AuthModal, LazyGuestAuthSheet as GuestAuthSheet } from '../auth/LazyAuth'
import { buildBackendUrl } from '../../config/urls'

// Same split as the navbar: phones/tablets log in with the OTP sheet, desktop with the login modal.
const isMobileOrTabletViewport = () => typeof window !== 'undefined' && window.matchMedia('(max-width: 1023px)').matches
import { getCartItemKey } from './ServiceCartUtils'
import { useBodyScrollLock } from '../../utils/modalScrollLock'
import { thumbImg } from '../../utils/thumbnails'

const getOriginalPrice = (item) => item.originalPrice || item.original_price

const normalizeText = (value = '') => String(value).trim().toLowerCase()

const formatReviewDate = (dateValue) => {
  if (!dateValue) return ''
  const date = new Date(dateValue)
  if (Number.isNaN(date.getTime())) return dateValue
  return date.toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' })
}

const formatCount = (count) => {
  if (count >= 1000000) return `${Math.round(count / 100000) / 10}M`
  if (count >= 1000) return `${Math.round(count / 1000)}K`
  return String(count)
}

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

const getRatingDistribution = (reviews, section) => {
  const liveCounts = [5, 4, 3, 2, 1].map((rating) => reviews.filter((review) => Math.round(Number(review.rating)) === rating).length)
  if (reviews.length) return liveCounts
  return [0, 0, 0, 0, 0]
}

const emptyReviewForm = (customerName = '') => ({
  customerName,
  rating: '5',
  text: '',
})

const getBrandDisplayItems = (section, brands = []) => {
  if (section.section_key !== 'brands') return section.items || []

  const selectedBrandNames = section.items || []
  const activeBrands = brands.filter((brand) => brand.status !== 'Inactive')
  const brandByName = new Map(activeBrands.map((brand) => [normalizeText(brand.name), brand]))
  const displayBrands = selectedBrandNames.map((item) => {
    const brandName = item?.name || item
    return brandByName.get(normalizeText(brandName)) || { name: brandName }
  })

  if (!displayBrands.length) return []

  return displayBrands.some((brand) => normalizeText(brand.name || brand) === '& more')
    ? displayBrands
    : [...displayBrands, { name: '& more' }]
}

function BrandLogo({ brand }) {
  const [logoFailed, setLogoFailed] = useState(false)
  const brandName = brand?.name || brand
  const normalizedName = normalizeText(brandName)

  if (brand?.logo && !logoFailed) {
    return (
      <img decoding="async"
        alt={`${brandName} logo`}
        className="max-h-12 max-w-[150px] object-contain"
        loading="lazy"
        onError={() => setLogoFailed(true)}
        src={brand.logo}
      />
    )
  }

  if (normalizedName === 'lg') {
    return (
      <span className="flex items-center gap-2 text-3xl font-black text-blue-700">
        <span className="grid h-10 w-10 place-items-center rounded-full bg-[#a50034] text-base text-white">LG</span>
        LG
      </span>
    )
  }

  if (normalizedName === 'voltas') return <span className="text-3xl font-black italic text-[#3a92cc]">VOLTAS</span>
  if (normalizedName === 'haier') return <span className="text-3xl font-black text-[#006db8]">Haier</span>
  if (normalizedName === 'hitachi') return <span className="text-2xl font-black tracking-wide text-[#003F86]">HITACHI</span>
  if (normalizedName === 'panasonic') return <span className="text-2xl font-black text-[#0046ad]">Panasonic</span>
  if (normalizedName === 'samsung') return <span className="text-2xl font-black tracking-wide text-[#0b5cab]">SAMSUNG</span>
  if (normalizedName === 'toshiba') return <span className="text-2xl font-black text-[#e60012]">TOSHIBA</span>
  if (normalizedName === 'daikin') {
    return (
      <span className="flex items-center gap-2 text-2xl font-black italic text-[#00a6d6]">
        <span className="h-0 w-0 border-b-[24px] border-r-[24px] border-b-[#1aa6b7] border-r-transparent" />
        DAIKIN
      </span>
    )
  }
  if (normalizedName === 'blue star') {
    return (
      <span className="flex items-center gap-2 border-2 border-[#006fba] px-2 py-1 text-sm font-black text-[#006fba]">
        <span className="grid h-5 w-5 place-items-center border border-[#006fba] text-xs">★</span>
        BLUE STAR
      </span>
    )
  }
  if (normalizedName === 'mitsubishi electric') {
    return (
      <span className="flex items-center gap-2">
        <span className="grid grid-cols-2 gap-0.5">
          <span className="h-3 w-3 rotate-45 bg-[#e60012]" />
          <span className="h-3 w-3 rotate-45 bg-[#e60012]" />
          <span className="col-span-2 mx-auto h-3 w-3 rotate-45 bg-[#e60012]" />
        </span>
        <span className="text-sm font-black uppercase leading-4 text-[#003F86]">
          Mitsubishi
          <span className="block">Electric</span>
        </span>
      </span>
    )
  }
  if (normalizedName === 'godrej') return <span className="font-serif text-3xl font-black italic text-[#65b82e]">Godrej</span>

  return <span className="text-2xl font-black text-blue-700">{brandName}</span>
}

function RatingStars({ rating = 5, sizeClass = 'text-base' }) {
  const roundedRating = Math.round(Number(rating) || 5)

  return (
    <span className={`inline-flex items-center gap-0.5 leading-none text-yellow-400 ${sizeClass}`} aria-label={`${rating} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((star) => (
        <span key={star} className={star <= roundedRating ? 'text-yellow-400' : 'text-blue-200'} aria-hidden="true">
          ★
        </span>
      ))}
    </span>
  )
}

const getBannerImage = (item, sections) => {
  const summarySection = sections.find((section) => section.image)
  const sectionWithImage = sections.find((section) => section.image)

  return summarySection?.image
    || sectionWithImage?.image
    || item.banner_media
    || item.bannerMedia
    || item.metadata?.banner_image
    || item.metadata?.bannerImage
    || item.image
}

// Top of the modal: the package's gallery when it has one, otherwise the same image as its card.
const getHeroImages = (item, sections) => {
  let gallery = item.gallery
  if (typeof gallery === 'string') {
    try { gallery = JSON.parse(gallery) } catch { gallery = [] }
  }
  const urls = (Array.isArray(gallery) ? gallery : []).filter(Boolean)
  if (urls.length) return urls.map((url) => buildBackendUrl(url))
  const fallback = item.image || getBannerImage(item, sections)
  return fallback ? [buildBackendUrl(fallback)] : []
}

// Auto-playing slider: a progress segment per image fills (4s, see .animate-hero-progress), then the next
// slide shows, looping. Swipe still works (scroll-snap); holding a finger on it pauses it.
// A single image renders as a plain picture.
function HeroSlider({ alt, images }) {
  const trackRef = useRef(null)
  const [active, setActive] = useState(0)
  const [isPaused, setIsPaused] = useState(false)

  const goTo = (index) => {
    const track = trackRef.current
    if (!track) return
    const next = (index + images.length) % images.length
    // Wrapping round to the first image jumps straight there instead of scrolling back past every slide.
    track.scrollTo({ left: next * track.clientWidth, behavior: next === 0 ? 'auto' : 'smooth' })
  }

  if (!images.length) return null

  return (
    <div className="relative">
      <div
        className="flex snap-x snap-mandatory overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        onTouchEnd={() => setIsPaused(false)}
        onTouchStart={() => setIsPaused(true)}
        onScroll={(event) => {
          const track = event.currentTarget
          setActive(Math.round(track.scrollLeft / Math.max(1, track.clientWidth)))
        }}
        ref={trackRef}
      >
        {images.map((src, index) => (
          <img
            alt={images.length > 1 ? `${alt} ${index + 1}` : alt}
            className="block aspect-[16/9] max-h-[34vh] w-full shrink-0 snap-center object-cover object-center"
            decoding="async"
            key={`${src}-${index}`}
            loading={index === 0 ? 'eager' : 'lazy'}
            src={src}
            {...thumbImg(src, 960)}
          />
        ))}
      </div>

      {images.length > 1 ? (
        // Progress segments along the bottom edge; done = full, active = filling, upcoming = empty.
        <div className="pointer-events-none absolute inset-x-3 bottom-3 flex gap-1.5">
          {images.map((src, index) => (
            <div className="h-[3px] flex-1 overflow-hidden rounded-full bg-white/40 shadow-[0_0_2px_rgba(0,0,0,0.25)]" key={`bar-${src}-${index}`}>
              {index < active ? <div className="h-full w-full bg-white" /> : null}
              {index === active ? (
                <div
                  className={`animate-hero-progress h-full w-full bg-white ${isPaused ? 'is-paused' : ''}`}
                  // key restarts the fill whenever this slide becomes active again.
                  key={`fill-${active}`}
                  onAnimationEnd={() => goTo(active + 1)}
                />
              ) : null}
            </div>
          ))}
        </div>
      ) : null}
    </div>
  )
}

const buildFallbackSections = (item) => {
  const sections = []
  if (item.description) {
    sections.push({
      section_key: 'summary',
      section_type: 'summary',
      title: 'Package summary',
      body: item.description,
      items: [],
      metadata: { offer: item.offer },
      sort_order: 1,
    })
  }
  const included = item.included
  if (included?.length) {
    sections.push({
      section_key: 'included',
      section_type: 'list',
      title: 'Included in this service',
      items: included,
      metadata: { tone: 'positive' },
      sort_order: 2,
    })
  }
  const notIncluded = item.notIncluded || item.not_included
  if (notIncluded?.length) {
    sections.push({
      section_key: 'not_included',
      section_type: 'list',
      title: 'Not included',
      items: notIncluded,
      sort_order: 3,
    })
  }
  if (item.process?.length) {
    sections.push({
      section_key: 'process',
      section_type: 'steps',
      title: 'Our process',
      items: item.process,
      sort_order: 4,
    })
  }
  if (item.warranty) {
    sections.push({
      section_key: 'warranty',
      section_type: 'note',
      title: 'Warranty and important notes',
      body: item.warranty,
      sort_order: 5,
    })
  }
  return sections
}

const toList = (value) => (Array.isArray(value)
  ? value
  : String(value || '').split(',')
).map((entry) => String(entry).trim()).filter(Boolean)

// "Highlights" card: sparkle + label, then a checklist.
function HighlightsSection({ item }) {
  const points = toList(item.highlights)
  if (!points.length) return null

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Highlights</p>
      <ul className="mt-3 grid gap-2.5 sm:grid-cols-2">
        {points.map((point, index) => (
          <li className="flex items-start gap-2.5 text-sm leading-snug text-slate-700" key={`${point}-${index}`}>
            <span className="mt-px grid h-4.5 w-4.5 shrink-0 place-items-center rounded-full bg-green-100 text-green-700">
              <svg aria-hidden="true" className="h-3 w-3" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" viewBox="0 0 24 24">
                <path d="M5 12.5l4.5 4.5L19 7.5" />
              </svg>
            </span>
            <span>{point}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}

function ListSection({ section }) {
  const positive = section.metadata?.tone === 'positive' || section.section_key === 'included'

  return (
    <section className={`rounded-lg border bg-white p-4 h-full shadow-2xs ${positive ? 'border-[#67B529]/30 bg-gradient-to-b from-white to-[#67B529]/5' : 'border-blue-100 bg-gradient-to-b from-white to-blue-50/20'}`}>
      <div className="flex items-center gap-2.5">
        <span className={`grid h-6 w-6 place-items-center rounded-full text-xs font-black shadow-xs ${positive ? 'bg-[#3F7D17] text-white' : 'bg-blue-100 text-blue-800'}`}>
          {positive ? '✓' : '✕'}
        </span>
        <h3 className="text-sm md:text-base font-bold text-[#003F86]">{section.title}</h3>
      </div>
      {section.body && <p className="mt-2 text-xs md:text-sm leading-5 text-blue-800">{section.body}</p>}
      <ul className="mt-2.5 grid gap-1.5 text-xs md:text-sm leading-5 text-blue-950 font-medium">
        {(section.items || []).map((point) => (
          <li className="flex items-start gap-2.5" key={point}>
            <span className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${positive ? 'bg-[#3F7D17]' : 'bg-slate-400'}`} />
            <span>{point}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}

function StepsSection({ section }) {
  return (
    <section className="rounded-lg border border-blue-100 bg-white p-4 shadow-2xs">
      <h3 className="text-sm md:text-base font-bold text-[#003F86]">{section.title}</h3>
      {section.body && <p className="mt-1 text-xs leading-5 text-blue-800">{section.body}</p>}
      <div className="mt-3.5 grid">
        {(section.items || []).map((step, index) => !String(step || '').trim() ? null : (
          <div className="grid grid-cols-[28px_1fr] gap-3" key={`${step}-${index}`}>
            <div className="flex flex-col items-center">
              <span className="grid h-6 w-6 place-items-center rounded-full bg-[#003F86] text-xs font-bold text-white shadow-xs">{index + 1}</span>
              {index < section.items.length - 1 && <span className="h-full min-h-6 w-0.5 bg-[#003F86]/20 my-0.5" />}
            </div>
            <div className="pb-3.5">
              <p className="font-bold text-xs md:text-sm text-blue-950">{step}</p>
              {String(section.metadata?.step_texts?.[index] || '').trim() ? (
                <p className="mt-0.5 text-xs leading-4 text-slate-600">{section.metadata.step_texts[index]}</p>
              ) : null}
              {section.metadata?.step_images?.[index] ? (
                <img
                  alt={step}
                  className="mt-2 block max-h-48 w-full max-w-sm rounded-md object-cover"
                  decoding="async"
                  loading="lazy"
                  src={buildBackendUrl(section.metadata.step_images[index])} {...thumbImg(buildBackendUrl(section.metadata.step_images[index]), 480)}
                />
              ) : null}
            </div>
          </div>
        ))}
      </div>
    </section>
  )
}

function CardsSection({ section }) {
  return (
    <section className="rounded-lg border border-blue-100 bg-white p-4 shadow-2xs">
      <h3 className="text-sm md:text-base font-bold text-[#003F86]">{section.title}</h3>
      {section.body && <p className="mt-1.5 text-xs leading-5 text-blue-800">{section.body}</p>}
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        {(section.items || []).map((item, index) => (
          <div className="rounded-lg bg-[#F6FBFF] p-3 border border-blue-100/60" key={item}>
            <div className="grid h-8 w-8 place-items-center rounded-md border-2 border-[#003F86] text-xs font-bold text-[#003F86]">{index + 1}</div>
            <p className="mt-2.5 text-sm font-bold leading-5 text-blue-950">{item}</p>
          </div>
        ))}
      </div>
    </section>
  )
}

function GridSection({ brands, section }) {
  const items = getBrandDisplayItems(section, brands)
  const isBrandGrid = section.section_key === 'brands'

  return (
    <section className="rounded-lg border border-blue-100 bg-white p-4 shadow-2xs">
      <h3 className={isBrandGrid ? 'text-sm md:text-base font-bold text-[#003F86]' : 'text-sm md:text-base font-bold text-[#003F86]'}>{isBrandGrid ? 'We service all brands' : section.title}</h3>
      {items.length ? (
        <div className={`mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3`}>
          {items.map((item) => (
            <div className="grid min-h-14 place-items-center p-2 text-center" key={item.name || item}>
              {isBrandGrid ? <BrandLogo brand={item} /> : <span className="text-xs font-bold text-blue-900">{item}</span>}
            </div>
          ))}
        </div>
      ) : (
        <p className="mt-2 text-xs font-semibold text-blue-700">No brands selected for this package.</p>
      )}
      {section.body && <p className="mt-3 text-xs leading-4 text-slate-600">{section.body}</p>}
    </section>
  )
}

function FaqSection({ section, openFaq, setOpenFaq }) {
  const faqs = section.metadata?.faqs || (section.items || []).map((question) => ({ question, answer: section.body || 'Details will be shared by the professional during service.' }))

  return (
    <section className="rounded-lg border border-blue-100 bg-white p-4 shadow-2xs">
      <h3 className="text-sm md:text-base font-bold text-[#003F86]">{section.title}</h3>
      <div className="mt-1 divide-y divide-blue-100">
        {faqs.map((faq, index) => (
          <div key={faq.question}>
            <button
              className="flex w-full items-center justify-between gap-3 py-3 text-left text-xs md:text-sm font-semibold text-[#003F86] hover:text-blue-700"
              onClick={() => setOpenFaq(openFaq === index ? null : index)}
              type="button"
            >
              <span>{faq.question}</span>
              <span className="text-base font-bold text-blue-400">{openFaq === index ? '-' : '+'}</span>
            </button>
            {openFaq === index && <p className="pb-3 pr-6 text-xs leading-5 text-slate-600">{faq.answer}</p>}
          </div>
        ))}
      </div>
    </section>
  )
}

function ReviewSummarySection({ isLoggedIn = false, item, onLogin, onSaveReview, reviews = [], section, serviceName = '', user }) {
  const [showAllReviews, setShowAllReviews] = useState(false)
  const [isReviewFormOpen, setIsReviewFormOpen] = useState(false)
  const [loginView, setLoginView] = useState(null)
  const [editingReview, setEditingReview] = useState(null)
  const [reviewForm, setReviewForm] = useState(emptyReviewForm())
  const [isSavingReview, setIsSavingReview] = useState(false)
  const packageName = normalizeText(item.name)
  const parentServiceName = normalizeText(serviceName || item.service?.name)
  const matchedReviews = reviews.filter((review) => {
    const reviewServiceName = normalizeText(review.serviceName || review.service_name)
    return reviewServiceName && (reviewServiceName === packageName || reviewServiceName === parentServiceName)
  })
  const visibleReviews = showAllReviews ? matchedReviews : matchedReviews.slice(0, 3)
  const hiddenReviewCount = Math.max(0, matchedReviews.length - 3)
  const distribution = getRatingDistribution(matchedReviews, section)
  const totalDistribution = distribution.reduce((sum, count) => sum + count, 0) || 1
  const displayReviewCount = matchedReviews.length || parseReviewCount(section.metadata?.reviews)
  const displayRating = matchedReviews.length
    ? (matchedReviews.reduce((sum, review) => sum + (Number(review.rating) || 0), 0) / matchedReviews.length).toFixed(2)
    : section.metadata?.rating || item.rating || ''
  const getUserName = (person) => person?.name || person?.full_name || person?.customer_name || ''
  const openReviewForm = (customerName = getUserName(user)) => {
    setEditingReview(null)
    setReviewForm(emptyReviewForm(customerName))
    setIsReviewFormOpen(true)
  }
  const startAddReview = () => {
    if (!isLoggedIn && onLogin) {
      setLoginView(isMobileOrTabletViewport() ? 'sheet' : 'modal')
      return
    }
    openReviewForm()
  }
  // Called only after a successful login; the review form then opens straight away.
  const handleLoggedIn = async (session) => {
    await onLogin?.(session)
    setLoginView(null)
    openReviewForm(getUserName(session?.user) || getUserName(session))
  }
  const startEditReview = (review) => {
    setEditingReview(review)
    setIsReviewFormOpen(true)
    setReviewForm({
      customerName: review.customerName || '',
      rating: review.rating || '5',
      text: review.text || '',
    })
  }
  const handleReviewSubmit = async (event) => {
    event.preventDefault()
    if (!reviewForm.customerName.trim() || !reviewForm.text.trim() || !onSaveReview) return

    setIsSavingReview(true)
    try {
      await onSaveReview({
        id: editingReview?.id,
        customerName: reviewForm.customerName.trim(),
        partnerName: editingReview?.partnerName || '',
        rating: reviewForm.rating,
        reviewedAt: editingReview?.reviewedAt || new Date().toISOString().slice(0, 10),
        serviceName: item.name,
        text: reviewForm.text.trim(),
      })
      setEditingReview(null)
      setReviewForm(emptyReviewForm())
      setIsReviewFormOpen(false)
    } finally {
      setIsSavingReview(false)
    }
  }

  return (
    <section className="rounded-lg border border-blue-100 bg-white p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-xl font-bold">{section.title}</h3>
        {onSaveReview && !isReviewFormOpen && (
          <button className="rounded-md bg-[#003F86] px-4 py-2 text-sm font-bold text-white hover:bg-[#0054A6]" onClick={startAddReview} type="button">
            Add review
          </button>
        )}
      </div>

      {/* While writing a review the rating summary steps aside for the form. */}
      {!isReviewFormOpen && (
      <div className="mt-5 rounded-lg bg-white p-1">
        <div className="flex items-start gap-1">
          <span className="pt-2 text-xl text-[#003F86]">★</span>
          <div>
            <p className="text-5xl font-bold leading-none">{displayRating}</p>
            <p className="mt-2 text-sm text-blue-800">{formatCount(displayReviewCount)} reviews</p>
          </div>
        </div>

        <div className="mt-8 grid gap-5">
          {[5, 4, 3, 2, 1].map((rating, index) => (
            <div className="grid grid-cols-[48px_1fr_56px] items-center gap-4 text-sm" key={rating}>
              <span className="font-bold text-[#003F86]">★ {rating}</span>
              <div className="h-1 overflow-hidden rounded-full bg-blue-100">
                <div
                  className="h-full rounded-full bg-[#003F86]"
                  style={{ width: `${Math.min(100, Math.max(2, (distribution[index] / totalDistribution) * 100))}%` }}
                />
              </div>
              <span className="text-right text-blue-800">{formatCount(distribution[index])}</span>
            </div>
          ))}
        </div>
      </div>
      )}

      {loginView ? createPortal(
        // Own top layer above the details modal; clicks must not reach the modal backdrop that closes it.
        <div className="fixed inset-0 z-[90]" onClick={(event) => event.stopPropagation()} role="presentation">
          {loginView === 'sheet' ? (
            <GuestAuthSheet
              onAuthenticated={handleLoggedIn}
              onClose={() => setLoginView(null)}
              subtitle="Login to add your review."
              title="Login to add review"
            />
          ) : (
            <AuthModal
              defaultMode="login"
              onClose={() => setLoginView(null)}
              onLogin={handleLoggedIn}
            />
          )}
        </div>,
        document.body,
      ) : null}

      {onSaveReview && isReviewFormOpen && (
        <form className="mt-4" onSubmit={handleReviewSubmit}>
          <div className="flex items-center justify-between gap-3">
            <h4 className="text-lg font-bold">{editingReview ? 'Edit review' : 'Add review'}</h4>
            <button className="text-sm font-bold text-blue-700 hover:text-[#003F86]" onClick={() => {
              setEditingReview(null)
              setReviewForm(emptyReviewForm())
              setIsReviewFormOpen(false)
            }} type="button">
              Cancel
            </button>
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_120px]">
            <label className="grid gap-1 text-sm font-semibold">
              Name
              <input
                className="rounded-md border border-blue-100 bg-white px-3 py-2 text-sm outline-none focus:border-[#003F86]"
                onChange={(event) => setReviewForm((current) => ({ ...current, customerName: event.target.value }))}
                placeholder="Customer name"
                value={reviewForm.customerName}
              />
            </label>
            <label className="grid gap-1 text-sm font-semibold">
              Rating
              <select
                className="rounded-md border border-blue-100 bg-white px-3 py-2 text-sm outline-none focus:border-[#003F86]"
                onChange={(event) => setReviewForm((current) => ({ ...current, rating: event.target.value }))}
                value={reviewForm.rating}
              >
                {[5, 4, 3, 2, 1].map((rating) => <option key={rating} value={rating}>{rating}</option>)}
              </select>
            </label>
          </div>
          <label className="mt-3 grid gap-1 text-sm font-semibold">
            Review
            <textarea
              className="min-h-28 rounded-md border border-blue-100 bg-white px-3 py-2 text-sm leading-6 outline-none focus:border-[#003F86]"
              onChange={(event) => setReviewForm((current) => ({ ...current, text: event.target.value }))}
              placeholder="Write customer review"
              value={reviewForm.text}
            />
          </label>
          <button
            className="mt-4 rounded-md bg-[#3F7D17] px-5 py-2 text-sm font-bold text-white hover:bg-[#5CA827] disabled:cursor-not-allowed disabled:bg-blue-100"
            disabled={isSavingReview || !reviewForm.customerName.trim() || !reviewForm.text.trim()}
            type="submit"
          >
            {isSavingReview ? 'Saving...' : editingReview ? 'Update review' : 'Save review'}
          </button>
        </form>
      )}

      <div className="mt-8 flex items-center justify-between gap-3">
        <h4 className="text-3xl font-bold">All reviews</h4>
        <button className="text-sm font-bold text-blue-700" type="button">Filter</button>
      </div>
      <div className="mt-5 flex flex-wrap gap-3">
        {['Most detailed', 'In my area', 'Frequent users'].map((filter) => (
          <button className="rounded-lg border border-blue-100 px-4 py-2 text-sm font-bold text-blue-800 hover:border-[#003F86]" key={filter} type="button">
            {filter}
          </button>
        ))}
      </div>

      {matchedReviews.length > 0 && (
        <div className="mt-6 divide-y divide-black/10 border-y border-blue-100">
          {visibleReviews.map((review) => (
            <article className="py-5" key={review.id || `${review.customerName}-${review.reviewedAt}-${review.text}`}>
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-xl font-bold">{review.customerName}</p>
                  <p className="mt-1 text-sm text-blue-700">
                    {formatReviewDate(review.reviewedAt)}
                    <span> • For {review.serviceName || item.name}</span>
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="rounded-md bg-[#3F7D17] px-2.5 py-1 text-sm font-bold text-white">★ {review.rating || '5'}</span>
                  {onSaveReview && (
                    <button className="text-sm font-bold text-blue-700" onClick={() => startEditReview(review)} type="button">
                      Edit
                    </button>
                  )}
                </div>
              </div>
              {review.text && <p className="mt-4 text-base leading-7 text-[#003F86]">{review.text}</p>}
            </article>
          ))}
          {hiddenReviewCount > 0 && (
            <button
              className="mt-5 w-fit rounded-md border border-blue-100 px-4 py-2 text-sm font-bold hover:bg-[#F6FBFF]"
              onClick={() => setShowAllReviews((current) => !current)}
              type="button"
            >
              {showAllReviews ? 'Show less' : `View more (${hiddenReviewCount})`}
            </button>
          )}
        </div>
      )}
      {!matchedReviews.length && <p className="mt-5 rounded-lg bg-[#F6FBFF] p-5 text-sm text-blue-700">No customer reviews added yet.</p>}
    </section>
  )
}

function SummarySection({ item, section }) {
  const goodToKnow = (section.items || []).filter((point) => String(point || '').trim())

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
      <div className={`grid items-start gap-4 ${goodToKnow.length ? 'md:grid-cols-[1fr_220px]' : ''}`}>
        <div>
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">{section.title}</p>
          <div className="mt-1.5 flex flex-wrap items-baseline gap-2.5">
            <p className="text-2xl font-extrabold text-[#0B2A55]">Rs. {item.price}</p>
            {getOriginalPrice(item) && <p className="text-sm font-medium text-slate-400 line-through">Rs. {getOriginalPrice(item)}</p>}
            {(section.metadata?.offer || item.offer) && (
              <span className="rounded-full bg-green-50 px-2.5 py-0.5 text-xs font-bold text-green-700 ring-1 ring-inset ring-green-200">
                {section.metadata?.offer || item.offer}
              </span>
            )}
          </div>
          {section.body && <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-600">{section.body}</p>}
        </div>

        {goodToKnow.length ? (
        <div className="rounded-lg border border-blue-100 bg-blue-50/40 p-3">
          <p className="text-xs font-bold text-[#003F86] uppercase tracking-wider">{section.subtitle || 'Good to know'}</p>
          <ul className="mt-2 grid gap-1.5 text-xs font-medium text-slate-700">
            {goodToKnow.map((point) => (
              <li className="flex items-start gap-1.5" key={point}>
                <span className="text-blue-600 font-bold">•</span>
                <span>{point}</span>
              </li>
            ))}
          </ul>
        </div>
        ) : null}
      </div>
    </section>
  )
}

function NoteSection({ section }) {
  return (
    <section className="rounded-lg border border-blue-100 bg-white p-4 shadow-2xs">
      <h3 className="text-sm md:text-base font-bold text-[#003F86]">{section.title}</h3>
      {section.body && <p className="mt-1.5 text-xs md:text-sm leading-5 text-slate-600">{section.body}</p>}
    </section>
  )
}

function DynamicSection({ brands, item, onSaveReview, openFaq, reviewAuth, reviews, section, serviceName, setOpenFaq }) {
  if (section.section_type === 'summary') return <SummarySection item={item} section={section} />
  if (section.section_type === 'steps') return <StepsSection section={section} />
  if (section.section_type === 'cards') return <CardsSection section={section} />
  if (section.section_type === 'grid') return <GridSection brands={brands} section={section} />
  if (section.section_type === 'faq') return <FaqSection openFaq={openFaq} section={section} setOpenFaq={setOpenFaq} />
  if (section.section_type === 'review_summary') return <ReviewSummarySection {...reviewAuth} item={item} onSaveReview={onSaveReview} reviews={reviews} section={section} serviceName={serviceName} />
  if (section.section_type === 'note') return <NoteSection section={section} />
  return <ListSection section={section} />
}

const getDiscountPercent = (item) => {
  const original = Number(getOriginalPrice(item) || 0)
  const price = Number(item.price || 0)
  return original > price && price > 0 ? Math.round(((original - price) / original) * 100) : 0
}

// Horizontally scrollable option cards (swipe / scroll manually, or use the arrows when there are more than fit).
function OptionsCarousel({ activeName, cart, onAdd, onSelect, onUpdateQuantity, options }) {
  const scrollerRef = useRef(null)
  const [canScrollLeft, setCanScrollLeft] = useState(false)
  const [canScrollRight, setCanScrollRight] = useState(false)

  useEffect(() => {
    const scroller = scrollerRef.current
    if (!scroller) return undefined

    const update = () => {
      setCanScrollLeft(scroller.scrollLeft > 4)
      setCanScrollRight(scroller.scrollLeft + scroller.clientWidth < scroller.scrollWidth - 4)
    }
    update()
    scroller.addEventListener('scroll', update, { passive: true })
    window.addEventListener('resize', update)

    return () => {
      scroller.removeEventListener('scroll', update)
      window.removeEventListener('resize', update)
    }
  }, [options.length])

  const scrollByCards = (direction) => {
    scrollerRef.current?.scrollBy({ left: direction * 190, behavior: 'smooth' })
  }

  const arrowClass = 'absolute top-1/2 z-10 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-full border border-slate-200 bg-white text-sm font-bold text-slate-800 shadow-md transition hover:bg-slate-50'

  return (
    <section className="min-w-0 max-w-full">
      <h3 className="text-[13px] md:text-sm font-bold text-[#003F86]">Choose an option</h3>

      <div className="relative mt-2">
        {canScrollLeft ? (
          <button aria-label="Scroll options left" className={`${arrowClass} -left-2`} onClick={() => scrollByCards(-1)} type="button">←</button>
        ) : null}

        <div
          className="flex w-full snap-x snap-mandatory scroll-px-2 gap-2 overflow-x-auto overscroll-x-contain scroll-smooth px-0.5 pb-1.5 pt-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          ref={scrollerRef}
        >
          {options.map((option) => {
            const quantity = cart.find((cartItem) => cartItem.name === option.name)?.quantity || 0
            const percent = getDiscountPercent(option)
            const isActive = option.name === activeName

            return (
              <div
                className={`relative flex w-[148px] shrink-0 snap-start flex-col rounded-lg border bg-white px-2.5 pb-2.5 pt-2 ${isActive ? 'border-[#003F86] ring-1 ring-[#003F86]' : 'border-slate-200'}`}
                key={option.id || option.name}
              >
                {option.badge ? (
                  <span className="absolute -top-2 left-2.5 rounded-t-md bg-[#1d4ed8] px-1.5 py-px text-[9px] font-bold text-white">{option.badge}</span>
                ) : null}

                {/* Name always takes 2 lines and Add sits at the bottom, so every card lines up the same. */}
                <button
                  className="flex flex-1 flex-col items-start text-left focus:outline-none"
                  onClick={() => onSelect(option)}
                  title="View details"
                  type="button"
                >
                  <p className="line-clamp-2 min-h-[2.75em] text-[12.5px] font-bold leading-[1.375] text-slate-900">{option.name}</p>
                  {option.rating ? (
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      <span className="text-slate-600">★</span> {option.rating}{option.jobs ? ` (${option.jobs})` : ''}
                    </p>
                  ) : null}
                  <p className="mt-1 whitespace-nowrap text-[12.5px] font-bold text-slate-900">
                    Rs. {option.price}
                    {getOriginalPrice(option) ? <span className="ml-1 text-[11px] font-medium text-slate-400 line-through">Rs. {getOriginalPrice(option)}</span> : null}
                    {percent ? <span className="ml-1 text-[10px] font-bold text-emerald-700">{percent}% off</span> : null}
                  </p>
                  {option.duration ? <p className="text-[10.5px] text-slate-500">{option.duration}</p> : null}
                </button>

                <div className="mt-auto pt-2">
                  {quantity ? (
                    <div className="grid h-7 w-[76px] grid-cols-3 items-center overflow-hidden rounded-md border border-[#003F86] text-xs font-bold text-[#003F86]">
                      <button aria-label={`Remove one ${option.name}`} className="h-full hover:bg-[#003F86] hover:text-white" onClick={() => onUpdateQuantity?.(getCartItemKey(option), quantity - 1)} type="button"><span className="text-sm leading-none">−</span></button>
                      <span className="grid h-full place-items-center border-x border-[#003F86]/20">{quantity}</span>
                      <button aria-label={`Add one more ${option.name}`} className="h-full hover:bg-[#003F86] hover:text-white" onClick={() => onAdd(option)} type="button"><span className="text-sm leading-none">+</span></button>
                    </div>
                  ) : (
                    <button
                      className="h-7 w-14 rounded-md border border-slate-300 bg-white text-[#003F86] hover:border-[#003F86] hover:bg-blue-50"
                      onClick={() => onAdd(option)}
                      type="button"
                    >
                      {/* Size on the span: the global button font reset overrides text-* on the button. */}
                      <span className="text-xs font-bold">Add</span>
                    </button>
                  )}
                </div>
              </div>
            )
          })}
        </div>

        {canScrollRight ? (
          <button aria-label="Scroll options right" className={`${arrowClass} -right-2`} onClick={() => scrollByCards(1)} type="button">→</button>
        ) : null}
      </div>
    </section>
  )
}

function PackageDetailsModal({
  brands = [],
  cart = [],
  item: initialItem,
  onAdd,
  onClose,
  onOpenReviews,
  onSaveReview,
  onUpdateQuantity,
  getRateSubServiceIds,
  isLoggedIn = false,
  onLogin,
  user,
  optionPackages = [],
  reviews = [],
  serviceName = '',
}) {
  // Choosing an option card switches the details below to that package.
  const [activeItem, setActiveItem] = useState(null)
  const item = activeItem || initialItem
  const reviewAuth = { isLoggedIn, onLogin, user }
  useBodyScrollLock(Boolean(item))
  const [openFaq, setOpenFaq] = useState(null)
  const [isClosing, setIsClosing] = useState(false)
  const closeTimerRef = useRef(null)

  useEffect(() => {
    setIsClosing(false)
    setOpenFaq(null)

    return () => {
      if (closeTimerRef.current) {
        window.clearTimeout(closeTimerRef.current)
      }
    }
  }, [item?.name])

  // The package whose details are open is not repeated in its own option list.
  const otherOptions = optionPackages.filter((option) => (
    option.id != null && item?.id != null ? String(option.id) !== String(item.id) : option.name !== item?.name
  ))

  if (!item) {
    return null
  }

  const closeSmoothly = () => {
    if (closeTimerRef.current) {
      window.clearTimeout(closeTimerRef.current)
    }
    setIsClosing(true)
    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = null
      onClose()
    }, 180)
  }

  const sections = (item.detailSections?.length ? item.detailSections : item.detail_sections?.length ? item.detail_sections : buildFallbackSections(item))
    .filter((section) => section.status !== 'Inactive')
    .filter((section) => section.is_visible !== false)
    .sort((first, second) => (first.sort_order || 0) - (second.sort_order || 0))
  const heroImages = getHeroImages(item, sections)
  const hasSummarySection = sections.some((section) => section.section_type === 'summary')
  const quantity = cart.find((cartItem) => cartItem.name === item.name)?.quantity || 0

  return (
    <div
      className={`fixed inset-0 z-[68] bg-slate-900/65 backdrop-blur-xs flex items-end justify-center p-0 sm:items-center sm:p-5 ${isClosing ? 'animate-modal-fade-out' : 'animate-modal-fade'}`}
      onClick={closeSmoothly}
      role="presentation"
    >
      <button
        aria-label="Close"
        className="absolute right-4 top-2.5 z-10 grid h-9 w-9 place-items-center rounded-full bg-white text-sm font-bold text-slate-800 shadow-md sm:hidden"
        onClick={(event) => {
          event.stopPropagation()
          closeSmoothly()
        }}
        type="button"
      >
        ✕
      </button>
      <div className="relative w-full max-w-xl sm:max-w-[540px]">
      <div
        className={`relative flex h-[calc(100dvh-3.5rem)] w-full max-w-xl flex-col overflow-hidden rounded-t-2xl rounded-b-none bg-[#F6FBFF] shadow-2xl sm:h-auto sm:max-h-[calc(100dvh-7rem)] lg:max-h-[90vh] sm:max-w-[540px] sm:rounded-xl sm:border sm:border-white/20 ${isClosing ? 'animate-sheet-out' : 'animate-sheet-in'}`}
        onClick={(event) => event.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={item.name}
      >
        {/* Everything above the footer scrolls together, hero image included */}
        <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {/* Image keeps its own proportions, so there are no empty bands above or below it */}
        <header className="w-full shrink-0 bg-slate-50">
          <HeroSlider alt={item.name} images={heroImages} key={item.id ?? item.name} />
        </header>

        <div className="bg-white px-4 pb-4 pt-4 sm:px-6 sm:pb-5 sm:pt-5">
          <div className="mb-2 flex flex-wrap items-center gap-3">
            {item.badge ? (
              <span className="inline-flex rounded-full bg-[#67B529]/10 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-[#3f7d12] ring-1 ring-inset ring-[#67B529]/30 sm:text-[11px]">
                {item.badge}
              </span>
            ) : null}
            <button
              className="inline-flex items-center gap-1 text-[13px] font-semibold text-blue-700 transition hover:text-blue-900 hover:underline underline-offset-2 focus:outline-none"
              onClick={() => {
                const serviceId = item.service_id || item.service?.id || ''
                const srvName = item.service_name || item.service?.name || ''
                // Rate list narrows to this package's sub-service (plus the one a shortcut sub-service points at).
                const subServiceIds = getRateSubServiceIds ? getRateSubServiceIds(item) : [item.sub_service_id].filter(Boolean)
                const subServiceName = item.sub_service_name || item.sub_service?.name || ''
                const subServiceQuery = subServiceIds.length
                  ? `&sub_service_id=${subServiceIds.join(',')}&sub_service_name=${encodeURIComponent(subServiceName)}`
                  : ''
                window.open(`/rate-list?service_id=${serviceId}&service_name=${encodeURIComponent(srvName)}${subServiceQuery}&package_name=${encodeURIComponent(item.name)}`, '_blank')
              }}
              type="button"
            >
              Item Rate List
              <svg aria-hidden="true" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                <path d="M5 12h14M13 6l6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
          </div>
          <h2 className="max-w-3xl text-xl font-extrabold leading-snug tracking-tight text-[#0B2A55] sm:text-[22px]">
            {item.name}
          </h2>
          <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[13px] text-slate-600">
            <button
              className="inline-flex items-center gap-1 rounded-md bg-[#167634] px-1.5 py-0.5 text-xs font-bold text-white transition hover:bg-[#12602a] focus:outline-none"
              onClick={() => onOpenReviews?.(item)}
              title="See reviews"
              type="button"
            >
              ★ {item.rating}
            </button>
            {item.jobs ? <span className="font-medium">{item.jobs}</span> : null}
            {item.duration ? (
              <>
                <span aria-hidden="true" className="h-1 w-1 rounded-full bg-slate-300" />
                <span className="inline-flex items-center gap-1 font-medium">
                  <svg aria-hidden="true" className="h-3.5 w-3.5 text-slate-400" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                    <circle cx="12" cy="12" r="9" />
                    <path d="M12 7v5l3 2" strokeLinecap="round" />
                  </svg>
                  {item.duration}
                </span>
              </>
            ) : null}
          </div>
        </div>

        <div className="border-t border-slate-100 p-4 sm:p-6">
          <div className="grid grid-cols-[minmax(0,1fr)] gap-3.5">
            {otherOptions.length ? (
              <OptionsCarousel
                activeName={item.name}
                cart={cart}
                onAdd={onAdd}
                onSelect={setActiveItem}
                onUpdateQuantity={onUpdateQuantity}
                options={otherOptions}
              />
            ) : null}
            {hasSummarySection ? null : <HighlightsSection item={item} />}
            {sections.map((section) => {
              if (section.section_key === 'included') {
                const notIncludedSection = sections.find((s) => s.section_key === 'not_included')
                if (notIncludedSection) {
                  return (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 items-stretch" key="included-and-not-included">
                      <div className="h-full">
                        <DynamicSection
                          brands={brands}
                          reviewAuth={reviewAuth}
                          item={item}
                          onSaveReview={onSaveReview}
                          openFaq={openFaq}
                          reviews={reviews}
                          section={section}
                          serviceName={serviceName}
                          setOpenFaq={setOpenFaq}
                        />
                      </div>
                      <div className="h-full">
                        <DynamicSection
                          brands={brands}
                          reviewAuth={reviewAuth}
                          item={item}
                          onSaveReview={onSaveReview}
                          openFaq={openFaq}
                          reviews={reviews}
                          section={notIncludedSection}
                          serviceName={serviceName}
                          setOpenFaq={setOpenFaq}
                        />
                      </div>
                    </div>
                  )
                }
              }

              if (section.section_key === 'not_included' && sections.some((s) => s.section_key === 'included')) {
                return null
              }

              return (
                <Fragment key={section.id || section.section_key || section.title}>
                  <DynamicSection
                    brands={brands}
                    reviewAuth={reviewAuth}
                    item={item}
                    onSaveReview={onSaveReview}
                    openFaq={openFaq}
                    reviews={reviews}
                    section={section}
                    serviceName={serviceName}
                    setOpenFaq={setOpenFaq}
                  />
                  {section.section_type === 'summary' ? <HighlightsSection item={item} /> : null}
                </Fragment>
              )
            })}
          </div>
        </div>

        </div>

        {/* Compact Footer Bar */}
        <div className="shrink-0 flex items-center justify-between gap-4 border-t border-slate-200 bg-white px-4 py-3 sm:px-6 shadow-[0_-4px_16px_rgba(0,0,0,0.06)]">
          <div>
            <div className="flex items-baseline gap-2">
              <p className="text-lg sm:text-xl font-extrabold text-[#0B2A55]">Rs. {item.price}</p>
              {getOriginalPrice(item) && <p className="text-xs text-slate-400 font-medium line-through">Rs. {getOriginalPrice(item)}</p>}
            </div>
            {Number(getOriginalPrice(item)) > Number(item.price) ? (
              <p className="mt-0.5 text-xs font-semibold text-green-700">
                You save Rs. {Number(getOriginalPrice(item)) - Number(item.price)}
              </p>
            ) : (
              <p className="mt-0.5 text-xs text-slate-500">Total price</p>
            )}
          </div>
          {quantity ? (
            <div className="grid h-9.5 min-w-32 grid-cols-3 items-center overflow-hidden rounded-lg border-2 border-[#003F86] bg-white text-sm font-bold text-[#003F86] shadow-xs">
              <button
                aria-label={`Remove one ${item.name}`}
                className="grid h-full place-items-center text-lg hover:bg-[#003F86] hover:text-white transition"
                onClick={() => onUpdateQuantity?.(getCartItemKey(item), quantity - 1)}
                type="button"
              >
                -
              </button>
              <span className="grid h-full place-items-center border-x border-[#003F86]/20 text-sm font-extrabold">{quantity}</span>
              <button
                aria-label={`Add one more ${item.name}`}
                className="grid h-full place-items-center text-lg hover:bg-[#003F86] hover:text-white transition"
                onClick={() => onAdd(item)}
                type="button"
              >
                +
              </button>
            </div>
          ) : (
            <button
              className="rounded-xl bg-[#003F86] px-7 py-3 text-sm font-bold text-white shadow-md shadow-blue-900/20 transition duration-150 hover:bg-blue-900 active:scale-[0.98]"
              onClick={() => onAdd(item)}
              type="button"
            >
              Add to cart
            </button>
          )}
        </div>
      </div>
        {/* Close sits just outside the modal: above its top-right corner, beside it on wide screens. */}
        <button
          aria-label="Close"
          className="absolute -top-11 right-0 z-30 hidden h-9 w-9 place-items-center rounded-full bg-white text-slate-800 shadow-lg transition hover:scale-105 sm:grid lg:-right-12 lg:top-0"
          onClick={(event) => {
            event.preventDefault()
            event.stopPropagation()
            closeSmoothly()
          }}
          type="button"
          title="Close modal"
        >
          <svg aria-hidden="true" className="h-4 w-4" fill="none" stroke="currentColor" strokeLinecap="round" strokeWidth="2.5" viewBox="0 0 24 24"><path d="M18 6L6 18M6 6l12 12" /></svg>
        </button>
      </div>
    </div>
  )
}

export default PackageDetailsModal
