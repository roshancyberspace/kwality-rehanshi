import { BACKEND_BASE_URL } from '../config/urls'

// Must match App\Http\Controllers\ImageThumbnailController (backend).
const WIDTHS = [96, 160, 240, 320, 480, 640, 960, 1280]
const FOLDERS = [
  'admin-notifications-images',
  'app-contents-images',
  'brands-images',
  'categories-images',
  'mobile-banners-images',
  'rate-items-images',
  'service-images',
  'service-package-sections-images',
  'service-packages-images',
  'settings-images',
  'sub-service-icons',
  'testimonials-images',
]
const UPLOAD_PATTERN = new RegExp(`^(https?://[^?#]*?/)(?:(${FOLDERS.join('|')})/([^?#]+\\.(?:jpe?g|png|webp|gif)))$`, 'i')
const backendRoot = `${BACKEND_BASE_URL.replace(/\/+$/, '')}/`

// Backend roots that serve /thumbs: the configured one, plus the production backend (uploads are stored as absolute URLs).
const isBackendRoot = (root) => root === backendRoot || /^https:\/\/(www\.)?kwalitycare\.in\/backend\/public\/$/i.test(root)

const pickWidth = (target) => WIDTHS.find((width) => width >= target) || WIDTHS[WIDTHS.length - 1]

/** Thumbnail URL for an uploaded image at a given pixel width, or null when the image is not one of our uploads. */
export const thumbnailUrl = (url, width) => {
  if (!url || typeof url !== 'string') return null
  const match = url.trim().match(UPLOAD_PATTERN)
  if (!match || !isBackendRoot(match[1])) return null
  return `${match[1]}thumbs/${pickWidth(width)}/${match[2]}/${match[3]}.webp`
}

// When a thumbnail cannot be served (e.g. not deployed yet), show the original upload instead.
const fallbackToOriginal = (original) => (event) => {
  const img = event.currentTarget
  if (img.dataset.thumbFailed) return
  img.dataset.thumbFailed = '1'
  img.removeAttribute('srcset')
  img.src = original
}

/**
 * Props to spread on an <img> after its src: a resized WebP (1x and 2x) for uploaded images, original otherwise.
 * @param {string} url   original image URL
 * @param {number} width rendered width in CSS pixels
 */
export const thumbImg = (url, width) => {
  const small = thumbnailUrl(url, width)
  if (!small) return {}
  const large = thumbnailUrl(url, width * 2)
  return {
    src: small,
    srcSet: large && large !== small ? `${small} 1x, ${large} 2x` : undefined,
    onError: fallbackToOriginal(url),
  }
}
