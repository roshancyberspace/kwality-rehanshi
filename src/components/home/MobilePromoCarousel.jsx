import { useEffect, useRef, useState } from 'react'
import { buildBackendUrl, toBrowserPath } from '../../config/urls'
import { thumbImg } from '../../utils/thumbnails'

const resolveImageUrl = (image) => {
  if (!image) return ''
  if (/^https?:\/\//i.test(image) || image.startsWith('blob:') || image.startsWith('data:')) {
    return image
  }
  return buildBackendUrl(image)
}

const resolveHref = (url) => {
  if (!url) return null
  const trimmed = String(url).trim()
  if (!trimmed) return null
  if (/^https?:\/\//i.test(trimmed) || trimmed.startsWith('mailto:') || trimmed.startsWith('tel:')) {
    return trimmed
  }
  if (trimmed.startsWith('/')) return trimmed
  return `/${trimmed.replace(/^\/+/, '')}`
}

// Banner colours are picked in admin. The header text on the banner is white, so a light banner colour is darkened
// just enough for white text to stay readable (WCAG AA); any admin text colour that would then be unreadable on it
// falls back to white.
const parseColor = (value) => {
  const text = String(value || '').trim()
  const hex = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(text)
  if (hex) {
    const digits = hex[1].length === 3 ? hex[1].split('').map((d) => d + d).join('') : hex[1]
    return [0, 2, 4].map((i) => parseInt(digits.slice(i, i + 2), 16))
  }
  const rgb = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i.exec(text)
  return rgb ? rgb.slice(1, 4).map(Number) : null
}
const luminance = (rgb) => {
  const [r, g, b] = rgb.map((v) => {
    const c = v / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const contrast = (a, b) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}
const WHITE = [255, 255, 255]
const readableBg = (color) => {
  let rgb = parseColor(color)
  if (!rgb) return color
  // 5.5 rather than 4.5 so slightly translucent white text (white/90) passes too.
  for (let step = 0; step < 40 && contrast(rgb, WHITE) < 5.5; step += 1) {
    rgb = rgb.map((v) => Math.round(v * 0.94))
  }
  return `#${rgb.map((v) => v.toString(16).padStart(2, '0')).join('')}`
}
const readableText = (color, bg) => {
  const fg = parseColor(color)
  const back = parseColor(bg)
  if (!fg || !back) return color
  return contrast(fg, back) >= 4.5 ? color : '#ffffff'
}
const readableHtml = (html, bg) => String(html || '')
  .replace(/(\scolor=["'])([^"']+)(["'])/gi, (match, start, color, end) => `${start}${readableText(color, bg)}${end}`)
  .replace(/((?:^|[;"'\s])color\s*:\s*)(#[0-9a-f]{3,6}|rgba?\([^)]*\))/gi, (match, start, color) => `${start}${readableText(color, bg)}`)

const stripHtml = (value = '') => String(value).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim()

function SlideContent({ slide, bg }) {
  const subtitle = slide.subtitle || ''
  const titleHtml = readableHtml(slide.title, bg)
  const bodyHtml = readableHtml(slide.body, bg)
  const buttonText = slide.buttonText || slide.button_text || ''
  const href = resolveHref(slide.buttonUrl || slide.button_url)
  const buttonColor = readableText(slide.buttonColor || slide.button_color || '#FFFFFF', bg)
  const imageUrl = resolveImageUrl(slide.image)

  const cta = buttonText ? (
    <span className="inline-flex items-center gap-1 text-[13px] font-semibold leading-none tracking-wide">
      <span style={{ color: buttonColor }}>{buttonText}</span>
      <svg
        aria-hidden="true"
        className="h-3.5 w-3.5"
        fill="none"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="2.5"
        style={{ color: buttonColor }}
        viewBox="0 0 24 24"
      >
        <path d="M5 12h14M13 6l6 6-6 6" />
      </svg>
    </span>
  ) : null

  const richTextClass =
    'banner-rich-text break-words text-[15px] font-extrabold leading-[1.2] text-white ' +
    '[&_*]:!text-[15px] [&_*]:!leading-[1.2] [&_*]:!font-extrabold ' +
    '[&_p]:m-0 [&_font]:!text-[15px] [&_span]:!text-[15px] [&_b]:font-extrabold [&_strong]:font-extrabold'

  return (
    <div className="relative flex min-h-[176px] items-center overflow-hidden px-4 pb-6 pt-3">
      {/* Large image fills the right side and melts into the banner colour, so there is no visible seam. */}
      {imageUrl ? (
        <div className="pointer-events-none absolute inset-y-0 right-0 w-[60%]">
          {/* Fade the image itself (mask) instead of overlaying a colour: no 1px edge line between image and banner. */}
          <img decoding="async"
            alt={stripHtml(titleHtml) || subtitle || 'Promo'}
            className="h-full w-full object-cover object-center"
            draggable={false}
            src={imageUrl} {...thumbImg(imageUrl, 480)}
            style={{
              WebkitMaskImage: 'linear-gradient(to right, transparent 0%, rgba(0,0,0,0.45) 14%, #000 38%)',
              maskImage: 'linear-gradient(to right, transparent 0%, rgba(0,0,0,0.45) 14%, #000 38%)',
            }}
          />
        </div>
      ) : null}

      <div className="relative z-10 flex min-w-0 max-w-[52%] flex-col items-start justify-center gap-1.5 py-1">
        {subtitle ? (
          <p className="text-[11px] font-medium leading-none text-white">{subtitle}</p>
        ) : null}

        {titleHtml ? (
          <div className={richTextClass} dangerouslySetInnerHTML={{ __html: titleHtml }} />
        ) : null}

        {bodyHtml ? (
          <div className={`${richTextClass} !font-semibold [&_*]:!font-semibold`} dangerouslySetInnerHTML={{ __html: bodyHtml }} />
        ) : null}

        {cta && href ? (
          <a
            className="mt-0.5 inline-flex w-fit"
            href={href}
            onClick={(event) => {
              if (href.startsWith('/') && !href.startsWith('//')) {
                event.preventDefault()
                window.history.pushState({}, '', toBrowserPath(href))
                window.dispatchEvent(new PopStateEvent('popstate'))
                window.scrollTo({ top: 0, behavior: 'smooth' })
              }
            }}
          >
            {cta}
          </a>
        ) : (
          cta
        )}
      </div>

    </div>
  )
}

function MobilePromoCarousel({ slides: slidesProp = [], overlayTop = null }) {
  const slides = Array.isArray(slidesProp) ? slidesProp.filter((slide) => slide?.image) : []
  const scrollRef = useRef(null)
  const [activeIndex, setActiveIndex] = useState(0)

  const activeBg = readableBg(slides[activeIndex]?.bgColor || slides[activeIndex]?.bg_color || '#6D28D9')

  const syncActiveIndex = () => {
    const row = scrollRef.current
    if (!row) return
    const width = row.clientWidth
    if (!width) return
    const next = Math.round(row.scrollLeft / width)
    setActiveIndex(Math.min(Math.max(next, 0), Math.max(slides.length - 1, 0)))
  }

  // Autoplay starts on the visitor's first interaction (scroll, touch, key). Rotating the whole coloured header while
  // the page is still loading keeps it from ever settling visually, which hurts Speed Index and distracts on load.
  const [autoplay, setAutoplay] = useState(false)
  useEffect(() => {
    if (autoplay || slides.length <= 1) return undefined
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return undefined
    const events = ['pointerdown', 'touchstart', 'scroll', 'keydown', 'wheel']
    const start = () => setAutoplay(true)
    events.forEach((name) => window.addEventListener(name, start, { once: true, passive: true }))
    return () => events.forEach((name) => window.removeEventListener(name, start))
  }, [autoplay, slides.length])

  useEffect(() => {
    const row = scrollRef.current
    if (!row || slides.length <= 1 || !autoplay) return undefined

    const interval = setInterval(() => {
      const width = row.clientWidth
      if (!width) return
      const next = (Math.round(row.scrollLeft / width) + 1) % slides.length
      row.scrollTo({ left: next * width, behavior: 'smooth' })
      setActiveIndex(next)
    }, 4000)

    return () => clearInterval(interval)
  }, [slides.length, autoplay])

  if (!slides.length) return null

  return (
    <div className="w-full max-w-full overflow-x-hidden lg:hidden" style={{ backgroundColor: activeBg }}>
      {overlayTop ? <div className="relative z-10">{overlayTop}</div> : null}

      <div className="relative w-full max-w-full overflow-x-hidden overflow-y-visible">
        <div
          ref={scrollRef}
          className="flex w-full snap-x snap-mandatory overflow-x-auto overflow-y-visible scroll-smooth [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          onScroll={syncActiveIndex}
        >
          {slides.map((slide) => {
            const bg = readableBg(slide.bgColor || slide.bg_color) || activeBg
            return (
              <div
                className="w-full min-w-full max-w-full shrink-0 snap-start"
                key={slide.id || slide.image}
                style={{ backgroundColor: bg, '--banner-bg': bg }}
              >
                <SlideContent slide={slide} bg={bg} />
              </div>
            )
          })}
        </div>

        {slides.length > 1 && (
          <div className="pointer-events-none absolute inset-x-0 bottom-1.5 z-[2] flex items-center justify-center gap-1.5">
            {slides.map((slide, index) => (
              <span
                className={`h-1.5 rounded-full transition-all ${
                  index === activeIndex ? 'w-4 bg-white' : 'w-1.5 bg-white/45'
                }`}
                key={slide.id || slide.image || index}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

export default MobilePromoCarousel
