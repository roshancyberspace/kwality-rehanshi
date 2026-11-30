// "Make your own package" helpers. Mirrors backend/app/Support/PackageBuilder.php: the server re-prices every
// build, so the maths here (sum of picks, minus the package discount, rounded to the rupee) must stay identical.

export const getBuilderConfig = (pkg) => {
  const config = pkg?.builder
  if (!config || typeof config !== 'object') return null
  const enabled = [true, 1, '1', 'true'].includes(config.enabled)
  const sections = Array.isArray(config.sections) ? config.sections.filter((section) => section?.items?.length) : []
  return enabled && sections.length ? { ...config, sections } : null
}

export const isBuilderPackage = (pkg) => Boolean(getBuilderConfig(pkg))

export const getDefaultSelections = (config) => (config?.sections || []).flatMap((section) => (
  (section.items || [])
    .filter((item) => [true, 1, '1', 'true'].includes(item.selected))
    .map((item) => ({ item: item.id, variant: item.default_variant ?? item.variants?.[0]?.id ?? null }))
))

const findVariant = (item, variantId) => {
  const variants = item.variants || []
  return variants.find((variant) => variant.id === variantId)
    || variants.find((variant) => variant.id === item.default_variant)
    || variants[0]
    || null
}

export const getItemPrice = (item, variantId) => {
  const variant = findVariant(item, variantId)
  return Number(variant ? variant.price : item.price) || 0
}

// selections: [{ item, variant }] -> price, originalPrice, savings, lines (one per section) and the cleaned picks.
export const priceBuild = (config, selections = []) => {
  const index = new Map()
  ;(config?.sections || []).forEach((section) => {
    ;(section.items || []).forEach((item) => index.set(item.id, { section, item }))
  })

  const picked = new Map()
  const perSection = {}
  selections.forEach((selection) => {
    const entry = index.get(selection?.item)
    if (!entry || picked.has(selection.item)) return
    const max = Number(entry.section.max_select) || 0
    if (max > 0 && (perSection[entry.section.id] || 0) >= max) return
    perSection[entry.section.id] = (perSection[entry.section.id] || 0) + 1
    const variant = findVariant(entry.item, selection.variant)
    picked.set(selection.item, {
      section: entry.section.title,
      item: entry.item,
      variant,
      price: Number(variant ? variant.price : entry.item.price) || 0,
    })
  })

  const picks = [...picked.values()]
  const originalPrice = Math.round(picks.reduce((total, pick) => total + pick.price, 0) * 100) / 100
  const discount = Number(config?.discount_percent) || 0
  const price = Math.round((originalPrice * (100 - discount)) / 100)

  const grouped = picks.reduce((collection, pick) => {
    const label = pick.variant ? `${pick.item.name} - ${pick.variant.name}` : pick.item.name
    collection[pick.section] = [...(collection[pick.section] || []), label]
    return collection
  }, {})

  return {
    lines: Object.entries(grouped).map(([title, names]) => ({ title, text: names.join(', ') })),
    originalPrice,
    price,
    savings: Math.max(0, Math.round(originalPrice - price)),
    selections: picks.map((pick) => ({ item: pick.item.id, variant: pick.variant?.id ?? null })),
  }
}

// A cart line for one build. Different builds of the same package are separate cart lines (cartKey).
export const makeBuilderCartItem = (pkg, selections) => {
  const config = getBuilderConfig(pkg)
  const build = priceBuild(config, selections?.length ? selections : getDefaultSelections(config))
  const signature = build.selections.map((pick) => `${pick.item}:${pick.variant ?? ''}`).sort().join('|')

  return {
    ...pkg,
    cartKey: `${pkg.id}::${signature}`,
    price: build.price,
    originalPrice: build.originalPrice > build.price ? build.originalPrice : null,
    original_price: build.originalPrice > build.price ? build.originalPrice : null,
    builderSelections: build.selections,
    builderLines: build.lines.map((line) => `${line.title}: ${line.text}`),
  }
}

// Booked item name plus what was picked, for places that show one line per item (vendor jobs, admin, invoices).
export const withBuilderSummary = (name, item) => {
  const lines = getItemBuilderLines(item)
  return lines.length ? `${name} (${lines.join('; ')})` : name
}

// One label per pick ("Full arms - RICA gold") for a cart line, in the package's section order.
// Falls back to splitting the stored section lines when the package config isn't on the item.
export const getBuilderPickLabels = (item) => {
  const config = getBuilderConfig(item)
  const selections = item?.builderSelections || item?.builder_selections
  if (config && Array.isArray(selections) && selections.length) {
    const chosen = new Map(selections.map((pick) => [pick.item, pick.variant]))
    return config.sections.flatMap((section) => (section.items || [])
      .filter((entry) => chosen.has(entry.id))
      .map((entry) => {
        const variant = (entry.variants || []).length ? findVariant(entry, chosen.get(entry.id)) : null
        return variant ? `${entry.name} - ${variant.name}` : entry.name
      }))
  }
  return getItemBuilderLines(item).flatMap((line) => line.replace(/^[^:]*:\s*/, '').split(', ')).filter(Boolean)
}

// Every pick of a booked build as { section, label, price }. Bookings store builder_picks (with the price paid);
// older ones only have builder_lines ("Section: a, b"), so those give names without prices (price: null).
export const getBuilderPicks = (item) => {
  const picks = item?.builder_picks || item?.builderPicks
  if (Array.isArray(picks) && picks.length) {
    return picks.map((pick) => ({
      section: pick.section || '',
      label: pick.variant ? `${pick.name} - ${pick.variant}` : pick.name,
      price: pick.price === null || pick.price === undefined ? null : Number(pick.price),
    }))
  }
  return getItemBuilderLines(item).flatMap((line) => {
    const colon = line.indexOf(':')
    const section = colon >= 0 ? line.slice(0, colon).trim() : ''
    const names = colon >= 0 ? line.slice(colon + 1) : line
    return names.split(', ').map((label) => label.trim()).filter(Boolean).map((label) => ({ section, label, price: null }))
  })
}

// Builder lines for any cart/booking item shape (cart: builderLines, saved booking: builder_lines).
export const getItemBuilderLines = (item) => {
  const lines = item?.builderLines || item?.builder_lines
  return Array.isArray(lines) ? lines.filter(Boolean) : []
}
