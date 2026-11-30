// Per-route SEO metadata. Pure functions only (no window / import.meta), so the same rules
// drive the browser (applySeo) and the build-time snapshot + sitemap script (scripts/seo-prerender.mjs).

export const SITE_NAME = 'KwalityCare'
export const DEFAULT_CITY = 'Lucknow'

const FALLBACK_BUSINESS = {
  legalName: 'Kwality Care',
  phone: '+91 9580888741',
  email: 'rehanshi.in@gmail.com',
  street: 'Plot No 41, Kh. No. 375, Near Rama Degree College, Nakshatrashala, Gaurav Vihar Colony, Satrikh Road, Chinhat',
  locality: 'Lucknow',
  region: 'Uttar Pradesh',
  postalCode: '226028',
  country: 'IN',
}

// Routes that must never appear in search results (private, transactional or account pages).
const PRIVATE_PREFIXES = ['/admin', '/profile', '/cart', '/checkout', '/place-booking', '/booking-confirmation', '/staff-login', '/vendor', '/vendors/', '/invoice']

const trimSlash = (value = '') => String(value).replace(/\/+$/, '')
const clip = (text = '', max = 158) => {
  const clean = String(text || '').replace(/\s+/g, ' ').trim()
  if (clean.length <= max) return clean
  const cut = clean.slice(0, max - 1)
  return `${cut.slice(0, cut.lastIndexOf(' ') > 80 ? cut.lastIndexOf(' ') : cut.length)}…`
}

export const slugify = (value = '') =>
  String(value)
    .toLowerCase()
    .trim()
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')

/** Normalises a path: no query/hash, no trailing slash, lowercase. */
export const normalizePath = (path = '/') => {
  const clean = String(path || '/').split('?')[0].split('#')[0].toLowerCase()
  const trimmed = clean.length > 1 ? clean.replace(/\/+$/, '') : clean
  return trimmed || '/'
}

/** Reads a setting from either the raw API shape ({group: [{key, value}]}) or the app shape ({group: {key: {value}}}). */
const readSetting = (settings, group, key) => {
  const rows = settings?.[group]
  if (!rows) return ''
  if (Array.isArray(rows)) return String(rows.find((row) => row.key === key)?.value || '').trim()
  const entry = rows[key]
  return String((entry && typeof entry === 'object' ? entry.value : entry) || '').trim()
}

export const businessInfo = (settings = {}) => {
  const address = readSetting(settings, 'invoice', 'address') || readSetting(settings, 'contact', 'address')
  return {
    ...FALLBACK_BUSINESS,
    legalName: readSetting(settings, 'invoice', 'business_name') || FALLBACK_BUSINESS.legalName,
    phone: readSetting(settings, 'contact', 'phone') || readSetting(settings, 'invoice', 'phone') || FALLBACK_BUSINESS.phone,
    email: readSetting(settings, 'contact', 'email') || readSetting(settings, 'invoice', 'email') || FALLBACK_BUSINESS.email,
    street: address ? address.replace(/,?\s*Lucknow\s*\d*\.?\s*$/i, '').trim() : FALLBACK_BUSINESS.street,
    sameAs: ['facebook', 'instagram', 'linkedin', 'youtube']
      .map((key) => readSetting(settings, 'social_links', key))
      .filter((url) => /^https?:\/\//i.test(url)),
  }
}

export const serviceUrlPath = (service) => `/services/${slugify(service.slug || service.name)}`
export const subServiceUrlPath = (service, sub) => `${serviceUrlPath(service)}/${slugify(sub.slug || sub.name)}`

const activeServices = (services = []) => services.filter((service) => service && (service.status || 'Active') === 'Active')
const activeSubs = (service) => (service.sub_services || service.subServices || []).filter((sub) => (sub.status || 'Active') === 'Active')

const priceRange = (packages = []) => {
  const prices = packages
    .map((pkg) => Number(pkg.price ?? pkg.sale_price ?? 0))
    .filter((price) => Number.isFinite(price) && price > 0)
  return prices.length ? { low: Math.min(...prices), high: Math.max(...prices), count: prices.length } : null
}

// Keeps titles within ~60 characters (what Google shows) by dropping the less important parts first.
const fitTitle = (...candidates) => candidates.find((title) => title.length <= 60) || candidates[candidates.length - 1]

const formatInr = (value) => `₹${Number(value).toLocaleString('en-IN', { maximumFractionDigits: 0 })}`

const absolute = (baseUrl, path = '/') => `${trimSlash(baseUrl)}${path === '/' ? '/' : path}`
const absoluteImage = (baseUrl, image) => {
  if (!image) return `${trimSlash(baseUrl)}/og-image.jpg`
  if (/^https?:\/\//i.test(image)) return image
  return `${trimSlash(baseUrl)}/${String(image).replace(/^\/+/, '')}`
}

const organizationLd = (baseUrl, business) => ({
  '@type': ['LocalBusiness', 'HomeAndConstructionBusiness'],
  '@id': `${absolute(baseUrl)}#business`,
  name: SITE_NAME,
  legalName: business.legalName,
  url: absolute(baseUrl),
  logo: { "@type": "ImageObject", url: `${trimSlash(baseUrl)}/icon-512.png`, width: 512, height: 512 },
  image: `${trimSlash(baseUrl)}/og-image.jpg`,
  telephone: business.phone,
  email: business.email,
  priceRange: '₹₹',
  address: {
    '@type': 'PostalAddress',
    streetAddress: business.street,
    addressLocality: business.locality,
    addressRegion: business.region,
    postalCode: business.postalCode,
    addressCountry: business.country,
  },
  areaServed: { '@type': 'City', name: DEFAULT_CITY },
  ...(business.sameAs.length ? { sameAs: business.sameAs } : {}),
})

const websiteLd = (baseUrl) => ({
  '@type': 'WebSite',
  '@id': `${absolute(baseUrl)}#website`,
  name: SITE_NAME,
  url: absolute(baseUrl),
  inLanguage: 'en-IN',
  publisher: { '@id': `${absolute(baseUrl)}#business` },
})

const breadcrumbLd = (baseUrl, trail) => ({
  '@type': 'BreadcrumbList',
  itemListElement: trail.map(([name, path], index) => ({
    '@type': 'ListItem',
    position: index + 1,
    name,
    item: absolute(baseUrl, path),
  })),
})

const serviceLd = (baseUrl, { name, description, image, path, serviceType, prices }) => ({
  '@type': 'Service',
  '@id': `${absolute(baseUrl, path)}#service`,
  name,
  description,
  serviceType: serviceType || name,
  url: absolute(baseUrl, path),
  image: absoluteImage(baseUrl, image),
  provider: { '@id': `${absolute(baseUrl)}#business` },
  areaServed: { '@type': 'City', name: DEFAULT_CITY },
  ...(prices
    ? {
        offers: {
          '@type': 'AggregateOffer',
          priceCurrency: 'INR',
          lowPrice: prices.low,
          highPrice: prices.high,
          offerCount: prices.count,
          availability: 'https://schema.org/InStock',
        },
      }
    : {}),
})

const privateSeo = (baseUrl, title) => ({
  title: `${title} | ${SITE_NAME}`,
  description: `${title} – ${SITE_NAME}.`,
  robots: 'noindex, nofollow',
  canonical: null,
  image: absoluteImage(baseUrl),
  type: 'website',
  jsonLd: [],
})

/**
 * Builds the SEO metadata for a route.
 * @param {string} rawPath  app route path (e.g. /services/ac-service)
 * @param {{baseUrl: string, services?: array, packages?: array, settings?: object}} ctx
 */
export const buildSeo = (rawPath, ctx = {}) => {
  const baseUrl = trimSlash(ctx.baseUrl || 'https://kwalitycare.in')
  const path = normalizePath(rawPath)
  const services = activeServices(ctx.services || [])
  const packages = ctx.packages || []
  const business = businessInfo(ctx.settings)
  const org = organizationLd(baseUrl, business)
  const page = (seo) => ({
    robots: 'index, follow, max-image-preview:large',
    type: 'website',
    image: absoluteImage(baseUrl),
    ...seo,
    canonical: absolute(baseUrl, seo.canonicalPath || path),
    jsonLd: seo.jsonLd || [],
  })

  if (PRIVATE_PREFIXES.some((prefix) => path === prefix || path.startsWith(prefix.endsWith('/') ? prefix : `${prefix}/`))) {
    const label = path.startsWith('/admin') ? 'Admin' : path.startsWith('/vendor') ? 'Vendor Panel' : path.startsWith('/staff-login') ? 'Staff Login' : path.startsWith('/cart') ? 'Cart' : path.startsWith('/checkout') ? 'Checkout' : 'My Account'
    return privateSeo(baseUrl, label)
  }

  if (path === '/') {
    const names = services.slice(0, 6).map((service) => service.name)
    return page({
      title: `Home Services in ${DEFAULT_CITY} – Salon, AC, Cleaning | ${SITE_NAME}`,
      description: clip(`Book verified professionals in ${DEFAULT_CITY} for ${names.length ? names.join(', ') : 'salon at home, AC service, cleaning, appliance repair'} and more. Upfront prices, doorstep service, easy online booking.`),
      jsonLd: [
        org,
        websiteLd(baseUrl),
        ...(services.length
          ? [{
              '@type': 'ItemList',
              name: `Home services in ${DEFAULT_CITY}`,
              itemListElement: services.map((service, index) => ({
                '@type': 'ListItem',
                position: index + 1,
                name: service.name,
                url: absolute(baseUrl, serviceUrlPath(service)),
              })),
            }]
          : []),
      ],
    })
  }

  if (path === '/services') {
    return page({
      title: `All Home Services in ${DEFAULT_CITY} | ${SITE_NAME}`,
      description: clip(`Explore ${services.length || 'all'} home services in ${DEFAULT_CITY}: ${services.map((service) => service.name).join(', ')}. Trained professionals with transparent pricing.`),
      jsonLd: [
        org,
        breadcrumbLd(baseUrl, [['Home', '/'], ['Services', '/services']]),
        ...(services.length
          ? [{
              '@type': 'ItemList',
              itemListElement: services.map((service, index) => ({
                '@type': 'ListItem',
                position: index + 1,
                name: service.name,
                url: absolute(baseUrl, serviceUrlPath(service)),
              })),
            }]
          : []),
      ],
    })
  }

  if (path.startsWith('/services/')) {
    const [, , serviceSlug, subSlug] = path.split('/')
    const service = services.find((item) => slugify(item.slug || item.name) === serviceSlug)
    if (!service) {
      // Unknown service (or data not loaded yet): keep it out of the index rather than serve a soft 404.
      return { ...privateSeo(baseUrl, 'Service'), title: `Home Services | ${SITE_NAME}`, robots: services.length ? 'noindex, follow' : 'index, follow' }
    }

    const servicePackages = packages.filter((pkg) => String(pkg.service_id) === String(service.id))
    const sub = subSlug ? activeSubs(service).find((item) => slugify(item.slug || item.name) === subSlug || String(item.id) === subSlug) : null

    if (subSlug && sub) {
      const subPath = subServiceUrlPath(service, sub)
      const prices = priceRange(servicePackages.filter((pkg) => String(pkg.sub_service_id) === String(sub.id)))
      const description = clip(`${sub.description || `${sub.name} by trained ${service.name} professionals.`} ${prices ? `Starting at ${formatInr(prices.low)}. ` : ''}Book ${sub.name} at home in ${DEFAULT_CITY} with ${SITE_NAME}.`)
      return page({
        title: fitTitle(
          `${sub.name} in ${DEFAULT_CITY} | ${service.name} – ${SITE_NAME}`,
          `${sub.name} at Home in ${DEFAULT_CITY} | ${SITE_NAME}`,
          `${sub.name} in ${DEFAULT_CITY} | ${SITE_NAME}`,
          `${sub.name} | ${SITE_NAME}`,
        ),
        description,
        canonicalPath: subPath,
        image: absoluteImage(baseUrl, sub.icon || service.image),
        jsonLd: [
          org,
          serviceLd(baseUrl, { name: sub.name, description, image: sub.icon || service.image, path: subPath, serviceType: service.name, prices }),
          breadcrumbLd(baseUrl, [['Home', '/'], ['Services', '/services'], [service.name, serviceUrlPath(service)], [sub.name, subPath]]),
        ],
      })
    }

    const servicePath = serviceUrlPath(service)
    const prices = priceRange(servicePackages)
    const subs = activeSubs(service)
    const description = clip(`${service.description || `Professional ${service.name} at your doorstep.`} ${prices ? `Starting at ${formatInr(prices.low)}. ` : ''}Book ${service.name} in ${DEFAULT_CITY} online with ${SITE_NAME}.`)
    return page({
      title: fitTitle(
        `${service.name} in ${DEFAULT_CITY} | Book at Home – ${SITE_NAME}`,
        `${service.name} in ${DEFAULT_CITY} | ${SITE_NAME}`,
        `${service.name} | ${SITE_NAME}`,
      ),
      description,
      canonicalPath: servicePath,
      image: absoluteImage(baseUrl, service.image),
      jsonLd: [
        org,
        {
          ...serviceLd(baseUrl, { name: service.name, description, image: service.image, path: servicePath, prices }),
          ...(subs.length
            ? {
                hasOfferCatalog: {
                  '@type': 'OfferCatalog',
                  name: service.name,
                  itemListElement: subs.map((item) => ({
                    '@type': 'Offer',
                    itemOffered: { '@type': 'Service', name: item.name, url: absolute(baseUrl, subServiceUrlPath(service, item)) },
                  })),
                },
              }
            : {}),
        },
        breadcrumbLd(baseUrl, [['Home', '/'], ['Services', '/services'], [service.name, servicePath]]),
      ],
    })
  }

  const staticPages = {
    '/contact': {
      title: `Contact ${SITE_NAME} | Home Services Support in ${DEFAULT_CITY}`,
      description: clip(`Get in touch with ${SITE_NAME} for bookings, service queries or support in ${DEFAULT_CITY}. Call ${business.phone} or email ${business.email}.`),
      jsonLd: [org, { '@type': 'ContactPage', name: `Contact ${SITE_NAME}`, url: absolute(baseUrl, '/contact'), about: { '@id': `${absolute(baseUrl)}#business` } }, breadcrumbLd(baseUrl, [['Home', '/'], ['Contact', '/contact']])],
    },
    '/rate-list': {
      title: `Service Rate List & Spare Part Prices | ${SITE_NAME}`,
      description: clip(`Check the ${SITE_NAME} rate card for spare parts and service charges in ${DEFAULT_CITY}. Transparent, upfront pricing for every job.`),
      jsonLd: [org, breadcrumbLd(baseUrl, [['Home', '/'], ['Rate List', '/rate-list']])],
    },
    '/become-service-provider': {
      title: `Become a Service Partner in ${DEFAULT_CITY} | Join ${SITE_NAME}`,
      description: clip(`Join ${SITE_NAME} as a service professional in ${DEFAULT_CITY}. Get regular jobs near you, flexible hours and weekly earnings. Register and complete KYC online.`),
      jsonLd: [org, breadcrumbLd(baseUrl, [['Home', '/'], ['Become a Service Partner', '/become-service-provider']])],
    },
    '/privacy-policy': {
      title: `Privacy Policy | ${SITE_NAME}`,
      description: clip(`How ${SITE_NAME} collects, uses and protects your personal information when you book home services or work with us as a partner.`),
      jsonLd: [breadcrumbLd(baseUrl, [['Home', '/'], ['Privacy Policy', '/privacy-policy']])],
    },
    '/terms-and-condition': {
      title: `Terms and Conditions | ${SITE_NAME}`,
      description: clip(`Terms and conditions for booking home services and using the ${SITE_NAME} website and apps.`),
      jsonLd: [breadcrumbLd(baseUrl, [['Home', '/'], ['Terms and Conditions', '/terms-and-condition']])],
    },
  }
  const aliases = { '/terms-and-conditions': '/terms-and-condition' }
  const staticPath = aliases[path] || path
  if (staticPages[staticPath]) {
    return page({ ...staticPages[staticPath], canonicalPath: staticPath })
  }

  if (path.startsWith('/rate-list')) {
    return page({ ...staticPages['/rate-list'], canonicalPath: '/rate-list' })
  }

  if (path === '/vendor-account-deletion' || path === '/account-deletion') {
    return { ...privateSeo(baseUrl, 'Account Deletion'), robots: 'noindex, follow' }
  }

  // Unknown URL: the app shows the home page, but it must not be indexed as a duplicate.
  return { ...privateSeo(baseUrl, 'Page not found'), robots: 'noindex, follow' }
}

/** Indexable URLs for the sitemap, with a last-modified date where the data has one. */
export const sitemapEntries = (ctx = {}) => {
  const services = activeServices(ctx.services || [])
  const today = new Date().toISOString().slice(0, 10)
  const day = (value) => (value ? String(value).slice(0, 10) : today)
  const entries = [
    { path: '/', changefreq: 'daily', priority: '1.0', lastmod: today },
    { path: '/services', changefreq: 'daily', priority: '0.9', lastmod: today },
  ]

  services.forEach((service) => {
    entries.push({ path: serviceUrlPath(service), changefreq: 'weekly', priority: '0.8', lastmod: day(service.updated_at), image: service.image })
    activeSubs(service).forEach((sub) => {
      entries.push({ path: subServiceUrlPath(service, sub), changefreq: 'weekly', priority: '0.7', lastmod: day(sub.updated_at || service.updated_at), image: sub.icon })
    })
  })

  entries.push(
    { path: '/rate-list', changefreq: 'weekly', priority: '0.6', lastmod: today },
    { path: '/contact', changefreq: 'monthly', priority: '0.6', lastmod: today },
    { path: '/become-service-provider', changefreq: 'monthly', priority: '0.6', lastmod: today },
    { path: '/privacy-policy', changefreq: 'yearly', priority: '0.3', lastmod: today },
    { path: '/terms-and-condition', changefreq: 'yearly', priority: '0.3', lastmod: today },
  )

  return entries
}
