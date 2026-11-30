import { SITE_NAME } from './seoConfig'

const upsertMeta = (attribute, key, content) => {
  let element = document.head.querySelector(`meta[${attribute}="${key}"]`)
  if (!content) {
    element?.remove()
    return
  }
  if (!element) {
    element = document.createElement('meta')
    element.setAttribute(attribute, key)
    document.head.appendChild(element)
  }
  element.setAttribute('content', content)
}

const upsertCanonical = (href) => {
  let element = document.head.querySelector('link[rel="canonical"]')
  if (!href) {
    element?.remove()
    return
  }
  if (!element) {
    element = document.createElement('link')
    element.setAttribute('rel', 'canonical')
    document.head.appendChild(element)
  }
  element.setAttribute('href', href)
}

/** Writes title, meta, canonical, Open Graph / Twitter tags and JSON-LD for the current route. */
export const applySeo = (seo) => {
  if (!seo || typeof document === 'undefined') return

  document.title = seo.title
  upsertMeta('name', 'description', seo.description)
  upsertMeta('name', 'robots', seo.robots)
  upsertCanonical(seo.canonical)

  upsertMeta('property', 'og:site_name', SITE_NAME)
  upsertMeta('property', 'og:locale', 'en_IN')
  upsertMeta('property', 'og:type', seo.type || 'website')
  upsertMeta('property', 'og:title', seo.title)
  upsertMeta('property', 'og:description', seo.description)
  upsertMeta('property', 'og:url', seo.canonical)
  upsertMeta('property', 'og:image', seo.image)
  upsertMeta('property', 'og:image:alt', seo.title)
  const defaultImage = /\/og-image\.jpg$/.test(seo.image || '')
  upsertMeta('property', 'og:image:width', defaultImage ? '1200' : '')
  upsertMeta('property', 'og:image:height', defaultImage ? '630' : '')
  upsertMeta('name', 'twitter:card', 'summary_large_image')
  upsertMeta('name', 'twitter:title', seo.title)
  upsertMeta('name', 'twitter:description', seo.description)
  upsertMeta('name', 'twitter:image', seo.image)
  upsertMeta('name', 'twitter:image:alt', seo.title)

  let script = document.head.querySelector('script[data-seo-jsonld]')
  if (!seo.jsonLd?.length) {
    script?.remove()
    return
  }
  if (!script) {
    script = document.createElement('script')
    script.type = 'application/ld+json'
    script.setAttribute('data-seo-jsonld', '')
    document.head.appendChild(script)
  }
  script.textContent = JSON.stringify({ '@context': 'https://schema.org', '@graph': seo.jsonLd })
}
