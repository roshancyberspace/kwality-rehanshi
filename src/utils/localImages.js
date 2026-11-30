// Bundled images that also ship as small WebP copies (the PNG originals are 1-2 MB).
const OPTIMIZED = new Set(['acservices', 'facel', 'sofacleing', 'cleaning', 'haircut', 'logo2', 'white-logo'])

/**
 * Fixes paths saved from admin as "/public/x.png" or "public/x.png" (the build serves /public at the site root)
 * and swaps our own heavy PNGs for their WebP versions. Remote images are returned unchanged.
 */
export const resolveLocalImage = (url) => {
  if (!url) return url
  const value = String(url).trim()
  const isOwnSite = /^https?:\/\/(www\.)?kwalitycare\.in\//i.test(value)
  if (/^(https?:)?\/\//i.test(value) && !isOwnSite) return value

  const path = (isOwnSite ? value.replace(/^https?:\/\/[^/]+/i, '') : value).replace(/^\.?\/?(public\/)?/i, '/')
  const match = path.match(/^\/([\w-]+)\.png$/i)
  if (match && OPTIMIZED.has(match[1].toLowerCase())) return `/${match[1]}.webp`
  return isOwnSite ? value : path
}
