import { useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { useBodyScrollLock } from '../../utils/modalScrollLock'
import { getBuilderConfig, getDefaultSelections, getItemPrice, makeBuilderCartItem, priceBuild } from '../../utils/packageBuilder'

const rupees = (value) => `Rs. ${Math.round(Number(value) || 0).toLocaleString('en-IN')}`

function VariantPicker({ item, onClose, onPick, selectedVariant, title }) {
  return (
    <div className="absolute inset-0 z-20 flex items-end justify-center bg-slate-900/50 sm:items-center" onClick={onClose} role="presentation">
      <div
        aria-label={title}
        aria-modal="true"
        className="relative w-full max-w-md rounded-t-2xl bg-white p-5 shadow-2xl sm:rounded-2xl"
        onClick={(event) => event.stopPropagation()}
        role="dialog"
      >
        <button
          aria-label="Close"
          className="absolute right-3 top-3 grid h-8 w-8 place-items-center rounded-full bg-slate-100 text-lg font-bold text-slate-700 hover:bg-slate-200"
          onClick={onClose}
          type="button"
        >
          ×
        </button>
        <h3 className="pr-10 text-lg font-bold text-slate-900">{title}</h3>
        <p className="mt-0.5 text-xs text-slate-500">{item.name}</p>
        <div className="mt-4 grid gap-1">
          {(item.variants || []).map((variant) => (
            <label
              className="flex cursor-pointer items-center justify-between gap-3 rounded-lg px-1 py-2.5 hover:bg-slate-50"
              key={variant.id}
            >
              <span className="flex items-center gap-3">
                <input
                  checked={selectedVariant === variant.id}
                  className="h-4.5 w-4.5 accent-[#003F86]"
                  name={`variant-${item.id}`}
                  onChange={() => onPick(variant.id)}
                  type="radio"
                />
                <span className="text-sm text-slate-800">{variant.name}</span>
              </span>
              <span className="text-sm font-semibold tabular-nums text-slate-700">{rupees(variant.price)}</span>
            </label>
          ))}
        </div>
      </div>
    </div>
  )
}

// "Make your own package": tick services in each section, pick a type where offered, add the build to the cart.
function PackageBuilderModal({ initialSelections, onAddToCart, onClose, pkg }) {
  useBodyScrollLock(true)
  const config = useMemo(() => getBuilderConfig(pkg), [pkg])
  const startSelections = initialSelections?.length ? initialSelections : getDefaultSelections(config)

  // Chosen type per item is kept even while the item is unticked, so ticking it again restores the choice.
  const [variants, setVariants] = useState(() => {
    const next = {}
    ;(config?.sections || []).forEach((section) => (section.items || []).forEach((item) => {
      next[item.id] = item.default_variant ?? item.variants?.[0]?.id ?? null
    }))
    startSelections.forEach((pick) => { if (pick.variant) next[pick.item] = pick.variant })
    return next
  })
  const [selected, setSelected] = useState(() => new Set(startSelections.map((pick) => pick.item)))
  const [picker, setPicker] = useState(null)

  const orderedSelections = useMemo(() => (config?.sections || []).flatMap((section) => (
    (section.items || []).filter((item) => selected.has(item.id)).map((item) => ({ item: item.id, variant: variants[item.id] ?? null }))
  )), [config, selected, variants])
  const build = useMemo(() => priceBuild(config, orderedSelections), [config, orderedSelections])

  if (!config) return null

  const toggleItem = (section, item) => {
    setSelected((current) => {
      const next = new Set(current)
      if (next.has(item.id)) {
        next.delete(item.id)
        return next
      }
      const max = Number(section.max_select) || 0
      // One-pick sections swap the choice; larger limits simply stop at the limit.
      if (max === 1) {
        section.items.forEach((other) => next.delete(other.id))
      } else if (max > 1 && section.items.filter((other) => next.has(other.id)).length >= max) {
        return current
      }
      next.add(item.id)
      return next
    })
  }

  const pickVariant = (section, item, variantId) => {
    setVariants((current) => ({ ...current, [item.id]: variantId }))
    if (!selected.has(item.id)) toggleItem(section, item)
    setPicker(null)
  }

  const addBuild = () => {
    if (!build.selections.length) return
    onAddToCart(makeBuilderCartItem(pkg, build.selections))
    onClose()
  }

  const pickerSection = picker ? config.sections.find((section) => section.id === picker.sectionId) : null
  const pickerItem = pickerSection?.items.find((item) => item.id === picker.itemId)

  return createPortal(
    <div
      className="fixed inset-0 z-[80] flex items-end justify-center bg-slate-900/65 p-0 backdrop-blur-xs sm:items-center sm:p-5"
      onClick={onClose}
      role="presentation"
    >
      <div
        aria-label={config.title || 'Build your own package'}
        aria-modal="true"
        className="relative flex max-h-[92vh] w-full max-w-xl flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl sm:rounded-2xl"
        onClick={(event) => event.stopPropagation()}
        role="dialog"
      >
        <button
          aria-label="Close"
          className="absolute right-3 top-3 z-10 grid h-9 w-9 place-items-center rounded-full bg-white text-xl font-bold text-slate-700 shadow-md hover:bg-slate-50"
          onClick={onClose}
          type="button"
        >
          ×
        </button>

        <header className="shrink-0 bg-[#EAF3FF] px-5 pb-4 pt-6">
          <h2 className="pr-10 text-xl font-extrabold text-slate-900 sm:text-2xl">{config.title || 'Build your own package'}</h2>
          {pkg.duration ? <p className="mt-1 text-xs font-medium text-slate-600">Service time: {pkg.duration}</p> : null}
        </header>

        <div className="flex-1 overflow-y-auto overscroll-contain custom-thin-scrollbar">
          {config.sections.map((section) => {
            const max = Number(section.max_select) || 0
            const chosenCount = section.items.filter((item) => selected.has(item.id)).length

            return (
              <section className="border-b-8 border-slate-100 px-5 py-4 last:border-b-0" key={section.id}>
                <div className="flex items-baseline justify-between gap-3">
                  <h3 className="text-lg font-bold text-slate-900">{section.title}</h3>
                  {max > 0 ? <span className="text-[11px] font-semibold text-slate-500">Choose up to {max}</span> : null}
                </div>
                <div className="mt-2 grid gap-1">
                  {section.items.map((item) => {
                    const isChecked = selected.has(item.id)
                    const isBlocked = !isChecked && max > 1 && chosenCount >= max
                    const variant = (item.variants || []).find((entry) => entry.id === variants[item.id]) || item.variants?.[0]

                    return (
                      <div className="flex items-center justify-between gap-3 py-2" key={item.id}>
                        <label className={`flex min-w-0 flex-1 items-start gap-3 ${isBlocked ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'}`}>
                          <input
                            checked={isChecked}
                            className="mt-0.5 h-5 w-5 shrink-0 rounded accent-[#003F86]"
                            disabled={isBlocked}
                            onChange={() => toggleItem(section, item)}
                            type="checkbox"
                          />
                          <span className="min-w-0">
                            <span className="block text-[15px] font-semibold leading-snug text-slate-900">{item.name}</span>
                            <span className="block text-sm text-slate-500 tabular-nums">{rupees(getItemPrice(item, variants[item.id]))}</span>
                          </span>
                        </label>

                        {item.variants?.length ? (
                          <button
                            className="flex max-w-[45%] shrink-0 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-800 hover:border-[#003F86]"
                            onClick={() => setPicker({ sectionId: section.id, itemId: item.id })}
                            title={variant?.name}
                            type="button"
                          >
                            <span className="truncate">{variant?.name}</span>
                            <span aria-hidden="true" className="text-xs">▾</span>
                          </button>
                        ) : null}
                      </div>
                    )
                  })}
                </div>
              </section>
            )
          })}
        </div>

        <footer className="shrink-0">
          {build.savings > 0 ? (
            <p className="bg-[#167634] px-4 py-2 text-center text-xs font-semibold text-white">
              You are saving {rupees(build.savings)} in this package
            </p>
          ) : null}
          <div className="flex items-center justify-between gap-3 border-t border-slate-200 bg-white px-5 py-3">
            <div className="tabular-nums">
              <span className="text-lg font-extrabold text-slate-900">{rupees(build.price)}</span>
              {build.originalPrice > build.price ? (
                <span className="ml-2 text-sm text-slate-400 line-through">{rupees(build.originalPrice)}</span>
              ) : null}
            </div>
            <button
              className="h-11 min-w-40 rounded-xl bg-[#003F86] px-6 text-sm font-bold text-white hover:bg-[#00326b] disabled:cursor-not-allowed disabled:bg-slate-300"
              disabled={!build.selections.length}
              onClick={addBuild}
              type="button"
            >
              {build.selections.length ? 'Add to cart' : 'Select a service'}
            </button>
          </div>
        </footer>

        {pickerItem ? (
          <VariantPicker
            item={pickerItem}
            onClose={() => setPicker(null)}
            onPick={(variantId) => pickVariant(pickerSection, pickerItem, variantId)}
            selectedVariant={variants[pickerItem.id]}
            title={pickerSection.picker_title || `Choose the type of ${pickerSection.title}`}
          />
        ) : null}
      </div>
    </div>,
    document.body,
  )
}

export default PackageBuilderModal
