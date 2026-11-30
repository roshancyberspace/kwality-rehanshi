// Runs after `vite build`. For every indexable route it writes an HTML snapshot whose <head> already carries
// that page's title, description, canonical, Open Graph tags and JSON-LD (crawlers and link previews that do
// not execute JavaScript see the right metadata), plus sitemap.xml and robots.txt.
//
// Output (served by public/.htaccess):
//   dist/index.html                 home page snapshot
//   dist/_seo/<route>.html          e.g. dist/_seo/services/ac-service.html for /services/ac-service
//   dist/sitemap.xml, dist/robots.txt
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadEnv } from 'vite'
import { buildSeo, sitemapEntries, serviceUrlPath, SITE_NAME } from '../src/seo/seoConfig.js'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const outDirArg = process.argv.indexOf('--outDir')
const distDir = outDirArg > -1 ? path.resolve(process.argv[outDirArg + 1]) : path.join(root, 'dist')
const modeArg = process.argv.indexOf('--mode')
const mode = modeArg > -1 ? process.argv[modeArg + 1] : 'production'
const env = loadEnv(mode, root, '')
const baseUrl = String(env.VITE_FRONTEND_BASE_URL || 'https://kwalitycare.in').replace(/\/+$/, '')
const apiUrl = String(env.VITE_API_BASE_URL || '').replace(/\/+$/, '')

const escapeHtml = (value = '') => String(value)
  .replace(/&/g, '&amp;')
  .replace(/"/g, '&quot;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
const escapeXml = escapeHtml

const loadContent = async () => {
  if (process.env.SEO_SKIP_FETCH || !apiUrl) return {}
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      const response = await fetch(`${apiUrl}/frontend-content`, { signal: AbortSignal.timeout(20000), headers: { Accept: 'application/json' } })
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      return await response.json()
    } catch (error) {
      console.warn(`[seo] frontend-content attempt ${attempt} failed: ${error.message}`)
    }
  }
  console.warn('[seo] building snapshots without live service data (static pages only)')
  return {}
}

const renderHead = (seo) => {
  const tags = [
    `<title>${escapeHtml(seo.title)}</title>`,
    `<meta name="description" content="${escapeHtml(seo.description)}" />`,
    `<meta name="robots" content="${escapeHtml(seo.robots)}" />`,
    seo.canonical ? `<link rel="canonical" href="${escapeHtml(seo.canonical)}" />` : '',
    `<meta property="og:site_name" content="${SITE_NAME}" />`,
    '<meta property="og:locale" content="en_IN" />',
    `<meta property="og:type" content="${escapeHtml(seo.type || 'website')}" />`,
    `<meta property="og:title" content="${escapeHtml(seo.title)}" />`,
    `<meta property="og:description" content="${escapeHtml(seo.description)}" />`,
    seo.canonical ? `<meta property="og:url" content="${escapeHtml(seo.canonical)}" />` : '',
    `<meta property="og:image" content="${escapeHtml(seo.image)}" />`,
    `<meta property="og:image:alt" content="${escapeHtml(seo.title)}" />`,
    /\/og-image\.jpg$/.test(seo.image) ? '<meta property="og:image:width" content="1200" />' : '',
    /\/og-image\.jpg$/.test(seo.image) ? '<meta property="og:image:height" content="630" />' : '',
    '<meta name="twitter:card" content="summary_large_image" />',
    `<meta name="twitter:title" content="${escapeHtml(seo.title)}" />`,
    `<meta name="twitter:description" content="${escapeHtml(seo.description)}" />`,
    `<meta name="twitter:image" content="${escapeHtml(seo.image)}" />`,
    `<meta name="twitter:image:alt" content="${escapeHtml(seo.title)}" />`,
    seo.jsonLd?.length
      ? `<script type="application/ld+json" data-seo-jsonld>${JSON.stringify({ '@context': 'https://schema.org', '@graph': seo.jsonLd }).replace(/</g, '\\u003c')}</script>`
      : '',
  ]
  return tags.filter(Boolean).map((tag) => `    ${tag}`).join('\n')
}

// Plain-HTML fallback (only shown without JavaScript): page heading, summary and crawlable links.
const renderBody = (seo, services) => {
  const heading = seo.title.split(' | ')[0].split(' – ')[0]
  const links = services
    .map((service) => `<li><a href="${serviceUrlPath(service)}">${escapeHtml(service.name)}</a></li>`)
    .join('')
  return `<noscript><main><h1>${escapeHtml(heading)}</h1><p>${escapeHtml(seo.description)}</p>`
    + `<nav><a href="/">Home</a> · <a href="/services">All services</a> · <a href="/contact">Contact</a> · <a href="/become-service-provider">Become a partner</a></nav>`
    + (links ? `<ul>${links}</ul>` : '')
    + '</main></noscript>'
}

// Route -> lazily loaded page module, so a snapshot can preload its own chunk instead of waiting for the app bundle.
const ROUTE_MODULES = [
  [(route) => route.startsWith('/services/'), 'src/pages/services/ServiceDetailPage.jsx'],
  [(route) => route === '/services', 'src/pages/services/ServicesPage.jsx'],
  [(route) => route === '/contact', 'src/pages/contact/ContactPage.jsx'],
  [(route) => route === '/rate-list', 'src/pages/services/ItemRateListPage.jsx'],
  [(route) => route === '/become-service-provider', 'src/pages/vendor/BecomeServiceProviderPage.jsx'],
  [(route) => route === '/privacy-policy', 'src/pages/legal/PrivacyPolicyPage.jsx'],
  [(route) => route === '/terms-and-condition', 'src/pages/legal/TermsAndConditionPage.jsx'],
]

// The app stylesheet is render-blocking: put it in the HTML itself so the first paint does not wait for a second
// request (about 35 kB gzipped). The file stays in /assets for anything that still links to it.
const inlineEntryCss = (html) => html.replace(/<link rel="stylesheet"(?: crossorigin)? href="\/(assets\/index-[\w-]+\.css)">/, (tag, file) => {
  const cssPath = path.join(distDir, file)
  if (!fs.existsSync(cssPath)) return tag
  const css = fs.readFileSync(cssPath, 'utf8').replace(/<\/style/gi, '<\\/style')
  return `<style data-inline="${file}">${css}</style>`
})

const readManifest = () => {
  const file = path.join(distDir, '.vite', 'manifest.json')
  if (!fs.existsSync(file)) return null
  const manifest = JSON.parse(fs.readFileSync(file, 'utf8'))
  // Not needed at runtime and it lists every source file; keep it off the server.
  fs.rmSync(path.join(distDir, '.vite'), { recursive: true, force: true })
  return manifest
}

const chunkPreloads = (manifest, route) => {
  const source = ROUTE_MODULES.find(([match]) => match(route))?.[1]
  const entry = manifest?.[source]
  if (!entry) return ''
  const files = new Set([entry.file])
  ;(entry.imports || []).forEach((key) => manifest[key]?.file && files.add(manifest[key].file))
  const css = (entry.css || []).map((file) => `    <link rel="stylesheet" href="/${file}" />`)
  return [...[...files].map((file) => `    <link rel="modulepreload" crossorigin href="/${file}" />`), ...css].join('\n')
}

const fillTemplate = (template, seo, services, preloads = '') => template
  .replace(/<!-- seo:start -->[\s\S]*?<!-- seo:end -->/, `<!-- seo:start -->\n${renderHead(seo)}${preloads ? `\n${preloads}` : ''}\n    <!-- seo:end -->`)
  .replace(/<!-- seo-body:start -->[\s\S]*?<!-- seo-body:end -->/, `<!-- seo-body:start -->${renderBody(seo, services)}<!-- seo-body:end -->`)

const renderSitemap = (entries) => {
  const urls = entries.map((entry) => {
    const loc = `${baseUrl}${entry.path === '/' ? '/' : entry.path}`
    const image = entry.image && /^https?:\/\//.test(entry.image)
      ? `\n    <image:image><image:loc>${escapeXml(entry.image)}</image:loc></image:image>`
      : ''
    return `  <url>\n    <loc>${escapeXml(loc)}</loc>\n    <lastmod>${entry.lastmod}</lastmod>\n    <changefreq>${entry.changefreq}</changefreq>\n    <priority>${entry.priority}</priority>${image}\n  </url>`
  })
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n${urls.join('\n')}\n</urlset>\n`
}

// Non-production builds (staging) must never be indexed.
const renderRobots = () => mode !== 'production' ? 'User-agent: *\nDisallow: /\n' : [
  'User-agent: *',
  'Allow: /',
  'Disallow: /admin',
  'Disallow: /profile',
  'Disallow: /cart',
  'Disallow: /checkout',
  'Disallow: /place-booking',
  'Disallow: /staff-login',
  'Disallow: /vendor',
  'Disallow: /vendors/',
  // /backend/ stays crawlable: Google needs the API and service images to render pages.
  '',
  `Sitemap: ${baseUrl}/sitemap.xml`,
  '',
].join('\n')

const main = async () => {
  const templatePath = path.join(distDir, 'index.html')
  if (!fs.existsSync(templatePath)) throw new Error(`Build output not found: ${templatePath}`)
  const template = inlineEntryCss(fs.readFileSync(templatePath, 'utf8'))
  const manifest = readManifest()
  const content = await loadContent()
  const ctx = {
    baseUrl,
    services: content.services || [],
    packages: content.service_packages || [],
    settings: content.settings || {},
  }
  const services = ctx.services.filter((service) => (service.status || 'Active') === 'Active')
  const entries = sitemapEntries(ctx)

  const seoDir = path.join(distDir, '_seo')
  fs.rmSync(seoDir, { recursive: true, force: true })

  let written = 0
  for (const entry of entries) {
    const html = fillTemplate(template, buildSeo(entry.path, ctx), services, chunkPreloads(manifest, entry.path))
    if (entry.path === '/') {
      fs.writeFileSync(templatePath, html)
    } else {
      const file = path.join(seoDir, `${entry.path.replace(/^\/+/, '')}.html`)
      fs.mkdirSync(path.dirname(file), { recursive: true })
      fs.writeFileSync(file, html)
    }
    written += 1
  }

  fs.writeFileSync(path.join(distDir, 'sitemap.xml'), renderSitemap(entries))
  fs.writeFileSync(path.join(distDir, 'robots.txt'), renderRobots())
  console.log(`[seo] ${written} page snapshots, sitemap.xml (${entries.length} URLs) and robots.txt written for ${baseUrl}`)
}

main().catch((error) => {
  console.error('[seo] prerender failed:', error)
  process.exit(1)
})
