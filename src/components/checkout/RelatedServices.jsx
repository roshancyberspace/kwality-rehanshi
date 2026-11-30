import { useMemo } from 'react'
import { buildBackendUrl } from '../../config/urls'
import { getCartItemKey, getPackageAmount } from '../services/ServiceCartUtils'

const MAX_ITEMS = 8

// For every cart item: its sub-service's packages first, then the rest of its service. Lists are
// interleaved so each service in the cart gets a share of the suggestions.
const pickRelatedPackages = (cart, servicePackages) => {
  const inCart = new Set(cart.map(getCartItemKey))
  const available = servicePackages.filter((pkg) => !inCart.has(getCartItemKey(pkg)) && pkg.status !== 'Inactive')

  const perItem = cart.map((item) => {
    const sameSubService = item.sub_service_id
      ? available.filter((pkg) => String(pkg.sub_service_id) === String(item.sub_service_id))
      : []
    const sameService = item.service_id
      ? available.filter((pkg) => String(pkg.service_id) === String(item.service_id) && !sameSubService.includes(pkg))
      : []

    return [...sameSubService, ...sameService]
  })

  const picked = []
  const seen = new Set()
  for (let round = 0; picked.length < MAX_ITEMS; round += 1) {
    let added = false
    for (const list of perItem) {
      const next = list.slice(round).find((pkg) => !seen.has(getCartItemKey(pkg)))
      if (next && picked.length < MAX_ITEMS) {
        seen.add(getCartItemKey(next))
        picked.push(next)
        added = true
      }
    }
    if (!added) break
  }

  return picked
}

function RelatedServices({ cart, onAddToCart, servicePackages = [] }) {
  const related = useMemo(
    () => pickRelatedPackages(cart || [], servicePackages),
    [cart, servicePackages],
  )

  if (!related.length) return null

  return (
    <section className="hidden lg:block">
      <div className="flex items-baseline justify-between gap-3 px-0.5">
        <h2 className="text-xl font-bold text-slate-900">You may also like</h2>
        <span className="text-xs font-medium text-neutral-500">Similar to services in your cart</span>
      </div>

      <div className="mt-3 grid grid-cols-4 gap-x-4 gap-y-5">
        {related.map((pkg) => {
          const price = getPackageAmount(pkg.price)
          const originalPrice = getPackageAmount(pkg.originalPrice ?? pkg.original_price)
          const reviewCount = pkg.reviews_count ?? pkg.review_count ?? pkg.rating_count ?? pkg.reviewCount

          return (
            <article className="min-w-0" key={pkg.id ?? pkg.name}>
              <div className="relative aspect-[5/4] overflow-hidden rounded-xl bg-slate-100">
                {pkg.image ? (
                  <img alt={pkg.name} className="h-full w-full object-cover" decoding="async" loading="lazy" src={buildBackendUrl(pkg.image)} onError={(event) => { event.currentTarget.style.display = 'none' }} />
                ) : null}
              </div>
              <h3 className="mt-2 line-clamp-2 text-sm font-semibold leading-snug text-slate-900" title={pkg.name}>
                {pkg.name}
              </h3>
              {pkg.rating || pkg.duration ? (
                <p className="mt-1 text-xs text-neutral-500">
                  {pkg.rating ? <span className="text-slate-800">★ {pkg.rating}</span> : null}
                  {pkg.rating && reviewCount ? <span> ({reviewCount})</span> : null}
                  {pkg.rating && pkg.duration ? <span className="px-1">·</span> : null}
                  {pkg.duration ? <span>{pkg.duration}</span> : null}
                </p>
              ) : null}
              <div className="mt-1 flex items-center justify-between gap-2">
                <p className="flex min-w-0 flex-wrap items-baseline gap-x-2 text-sm">
                  <span className="font-bold text-slate-900">Rs.{price}</span>
                  {originalPrice > price ? (
                    <span className="text-xs text-neutral-400 line-through">Rs.{originalPrice}</span>
                  ) : null}
                </p>
                <button
                  aria-label={`Add ${pkg.name}`}
                  className="grid h-8 w-8 shrink-0 place-items-center rounded-md border border-[#6338E0] text-[#6338E0] transition hover:bg-[#6338E0] hover:text-white active:scale-95"
                  onClick={() => onAddToCart?.({ ...pkg, serviceName: pkg.serviceName })}
                  title="Add to cart"
                  type="button"
                >
                  <svg className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 5v14M5 12h14" />
                  </svg>
                </button>
              </div>
            </article>
          )
        })}
      </div>
    </section>
  )
}

export default RelatedServices
