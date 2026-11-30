import { useMemo } from 'react'
import { getDefaultSelections, priceBuild } from '../../../utils/packageBuilder'

// Admin editor for "Make your own package": sections (Waxing, Facial...) -> items (Full arms...) -> optional
// types (RICA gold wax...) each with its own price. Saved as service_packages.builder; see PackageBuilder.php.

const newId = () => Math.random().toString(36).slice(2, 10)
const emptyVariant = () => ({ id: newId(), name: '', price: '' })
const emptyItem = () => ({ id: newId(), name: '', price: '', selected: false, default_variant: null, variants: [] })
const emptySection = () => ({ id: newId(), title: '', picker_title: '', max_select: 0, items: [emptyItem()] })

const toConfig = (value) => {
  let config = value
  if (typeof config === 'string' && config.trim()) {
    try { config = JSON.parse(config) } catch { config = null }
  }
  if (!config || typeof config !== 'object') return { enabled: false, title: '', discount_percent: 0, sections: [] }
  return {
    enabled: [true, 1, '1', 'true'].includes(config.enabled),
    title: config.title || '',
    discount_percent: config.discount_percent ?? 0,
    sections: Array.isArray(config.sections) ? config.sections : [],
  }
}

const move = (list, index, step) => {
  const target = index + step
  if (target < 0 || target >= list.length) return list
  const next = [...list]
  ;[next[index], next[target]] = [next[target], next[index]]
  return next
}

const inputClass = 'w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-semibold outline-none placeholder:font-medium placeholder:text-slate-400 focus:border-[#67B529] focus:ring-2 focus:ring-[#67B529]/20'
const iconButton = 'grid h-8 w-8 shrink-0 place-items-center rounded-md border border-slate-200 bg-white text-sm font-bold text-slate-500 hover:bg-slate-50 hover:text-slate-800 disabled:cursor-not-allowed disabled:opacity-30'
const removeIconButton = 'grid h-8 w-8 shrink-0 place-items-center rounded-md border border-red-100 bg-white text-sm font-bold text-red-500 hover:bg-red-50'
const linkButton = 'text-xs font-bold text-[#4E9B1F] hover:underline'
const isTicked = (value) => [true, 1, '1', 'true'].includes(value)

function PackageBuilderField({ field, onChange, value }) {
  const config = useMemo(() => toConfig(value), [value])
  const update = (patch) => onChange(field.name, { ...config, ...patch })
  const setSections = (sections) => update({ sections })
  const setSection = (sectionIndex, patch) => setSections(config.sections.map((section, index) => (index === sectionIndex ? { ...section, ...patch } : section)))
  const setItems = (sectionIndex, items) => setSection(sectionIndex, { items })
  const setItem = (sectionIndex, itemIndex, patch) => setItems(
    sectionIndex,
    config.sections[sectionIndex].items.map((item, index) => (index === itemIndex ? { ...item, ...patch } : item)),
  )

  const preview = useMemo(() => {
    const cleaned = {
      ...config,
      sections: config.sections.map((section) => ({
        ...section,
        items: (section.items || []).filter((item) => item.name?.trim()).map((item) => ({
          ...item,
          variants: (item.variants || []).filter((variant) => variant.name?.trim()),
        })),
      })),
    }
    return priceBuild(cleaned, getDefaultSelections(cleaned))
  }, [config])

  return (
    <div className="col-span-full grid gap-3">
      <label className="inline-flex cursor-pointer select-none items-center gap-3 justify-self-start">
        <input
          checked={config.enabled}
          className="peer sr-only"
          onChange={(event) => update({ enabled: event.target.checked, sections: config.sections.length ? config.sections : [emptySection()] })}
          type="checkbox"
        />
        {/* Toggle switch, same look as other admin checkboxes */}
        <span aria-hidden="true" className={`relative inline-flex h-5 w-9 shrink-0 rounded-full transition peer-focus-visible:ring-2 peer-focus-visible:ring-[#67B529]/40 ${config.enabled ? 'bg-[#67B529]' : 'bg-slate-300'}`}>
          <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all ${config.enabled ? 'left-4.5' : 'left-0.5'}`} />
        </span>
        <span className="text-sm font-bold text-slate-700">
          {field.label}
          {field.hint ? <span className="ml-1.5 text-xs font-semibold text-slate-400">· {field.hint}</span> : null}
        </span>
      </label>

      {config.enabled ? (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="text-xs font-bold text-slate-600">Popup title</span>
              <input className={`${inputClass} mt-1`} onChange={(event) => update({ title: event.target.value })} placeholder="Build your own package" value={config.title} />
            </label>
            <label className="block">
              <span className="text-xs font-bold text-slate-600">Package discount (%)</span>
              <input className={`${inputClass} mt-1`} max="100" min="0" onChange={(event) => update({ discount_percent: event.target.value })} type="number" value={config.discount_percent} />
            </label>
          </div>

          {config.sections.map((section, sectionIndex) => {
            const items = section.items || []
            const maxSelect = Number(section.max_select) || 0
            const maxOptions = [0, 1, 2, 3, 4, 5]
            if (!maxOptions.includes(maxSelect)) maxOptions.push(maxSelect)

            return (
              <div className="overflow-hidden rounded-xl border border-slate-200 bg-white" key={section.id}>
                {/* Section header: number, name, move / remove */}
                <div className="flex items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-3 py-2">
                  <p className="flex items-center gap-2 text-sm font-black text-slate-800">
                    <span className="grid h-5 w-5 place-items-center rounded-full bg-[#67B529] text-[11px] text-white">{sectionIndex + 1}</span>
                    {section.title || 'New section'}
                    <span className="text-xs font-semibold text-slate-400">· {items.length} service{items.length === 1 ? '' : 's'}</span>
                  </p>
                  <div className="flex gap-1">
                    <button className={iconButton} disabled={sectionIndex === 0} onClick={() => setSections(move(config.sections, sectionIndex, -1))} title="Move section up" type="button">↑</button>
                    <button className={iconButton} disabled={sectionIndex === config.sections.length - 1} onClick={() => setSections(move(config.sections, sectionIndex, 1))} title="Move section down" type="button">↓</button>
                    <button className={removeIconButton} onClick={() => setSections(config.sections.filter((_, index) => index !== sectionIndex))} title="Remove section" type="button">✕</button>
                  </div>
                </div>

                <div className="grid gap-3 p-3">
                  <div className="grid gap-3 sm:grid-cols-[1fr_1fr_10rem]">
                    <label className="block">
                      <span className="text-xs font-bold text-slate-600">Section title</span>
                      <input className={`${inputClass} mt-1`} onChange={(event) => setSection(sectionIndex, { title: event.target.value })} placeholder="e.g. Wiring, Waxing, Deep cleaning" value={section.title} />
                    </label>
                    <label className="block">
                      <span className="text-xs font-bold text-slate-600">Type picker title <span className="font-semibold text-slate-400">(optional)</span></span>
                      <input className={`${inputClass} mt-1`} onChange={(event) => setSection(sectionIndex, { picker_title: event.target.value })} placeholder={section.title ? `Choose the type of ${section.title}` : 'e.g. Choose the type'} value={section.picker_title || ''} />
                    </label>
                    <label className="block">
                      <span className="text-xs font-bold text-slate-600">Customer can pick</span>
                      <select className={`${inputClass} mt-1`} onChange={(event) => setSection(sectionIndex, { max_select: Number(event.target.value) })} value={maxSelect}>
                        {maxOptions.map((count) => (
                          <option key={count} value={count}>{count === 0 ? 'Any number' : count === 1 ? 'Only one' : `Up to ${count}`}</option>
                        ))}
                      </select>
                    </label>
                  </div>

                  {/* Services table */}
                  <div className="grid gap-2">
                    {items.length ? (
                      <div className="hidden grid-cols-[1.25rem_1fr_7rem_6rem_6.75rem] gap-2 px-2.5 text-[11px] font-bold uppercase tracking-wide text-slate-400 sm:grid">
                        <span>#</span><span>Service</span><span>Price (Rs.)</span><span>Default</span><span />
                      </div>
                    ) : null}

                    {items.map((item, itemIndex) => {
                      const variants = item.variants || []
                      const previousVariants = itemIndex > 0 ? items[itemIndex - 1].variants || [] : []
                      const setVariant = (variantIndex, patch) => setItem(sectionIndex, itemIndex, {
                        variants: variants.map((entry, index) => (index === variantIndex ? { ...entry, ...patch } : entry)),
                      })

                      return (
                        <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-2.5" key={item.id}>
                          <div className="grid items-center gap-2 sm:grid-cols-[1.25rem_1fr_7rem_6rem_6.75rem]">
                            <span className="hidden text-xs font-black text-slate-400 sm:block">{itemIndex + 1}</span>
                            <input className={inputClass} onChange={(event) => setItem(sectionIndex, itemIndex, { name: event.target.value })} placeholder={section.title ? `${section.title} service name` : 'Service name'} value={item.name} />
                            {variants.length ? (
                              <span className="text-xs font-semibold text-slate-500">Per type ↓</span>
                            ) : (
                              <input className={inputClass} min="0" onChange={(event) => setItem(sectionIndex, itemIndex, { price: event.target.value })} placeholder="Rs. 0" type="number" value={item.price ?? ''} />
                            )}
                            <label className="flex cursor-pointer items-center gap-1.5 text-xs font-bold text-slate-600" title="Ticked in the default package shown on the card">
                              <input checked={isTicked(item.selected)} className="h-4 w-4 accent-[#67B529]" onChange={(event) => setItem(sectionIndex, itemIndex, { selected: event.target.checked })} type="checkbox" />
                              In default
                            </label>
                            <div className="flex gap-1 sm:justify-end">
                              <button className={iconButton} disabled={itemIndex === 0} onClick={() => setItems(sectionIndex, move(items, itemIndex, -1))} title="Move up" type="button">↑</button>
                              <button className={iconButton} disabled={itemIndex === items.length - 1} onClick={() => setItems(sectionIndex, move(items, itemIndex, 1))} title="Move down" type="button">↓</button>
                              <button className={removeIconButton} onClick={() => setItems(sectionIndex, items.filter((_, index) => index !== itemIndex))} title="Remove service" type="button">✕</button>
                            </div>
                          </div>

                          {variants.length ? (
                            <div className="mt-2 rounded-lg border border-[#67B529]/25 bg-white p-2.5 sm:ml-7">
                              <div className="mb-1.5 grid grid-cols-[3.25rem_1fr_7rem_2rem] gap-2 text-[11px] font-bold uppercase tracking-wide text-slate-400">
                                <span>Default</span><span>Type (customer picks one)</span><span>Price (Rs.)</span><span />
                              </div>
                              <div className="grid gap-1.5">
                                {variants.map((variant, variantIndex) => (
                                  <div className="grid grid-cols-[3.25rem_1fr_7rem_2rem] items-center gap-2" key={variant.id}>
                                    <input
                                      checked={(item.default_variant ?? variants[0]?.id) === variant.id}
                                      className="mx-auto h-4 w-4 accent-[#67B529]"
                                      name={`default-${item.id}`}
                                      onChange={() => setItem(sectionIndex, itemIndex, { default_variant: variant.id })}
                                      title="Default type"
                                      type="radio"
                                    />
                                    <input className={inputClass} onChange={(event) => setVariant(variantIndex, { name: event.target.value })} placeholder={item.name ? `Type of ${item.name}, e.g. Basic / Premium` : 'Type name, e.g. Basic / Premium'} value={variant.name} />
                                    <input className={inputClass} min="0" onChange={(event) => setVariant(variantIndex, { price: event.target.value })} placeholder="Rs. 0" type="number" value={variant.price ?? ''} />
                                    <button className={removeIconButton} onClick={() => setItem(sectionIndex, itemIndex, { variants: variants.filter((_, index) => index !== variantIndex) })} title="Remove type" type="button">✕</button>
                                  </div>
                                ))}
                              </div>
                              <button className={`${linkButton} mt-2`} onClick={() => setItem(sectionIndex, itemIndex, { variants: [...variants, emptyVariant()] })} type="button">+ Add another type</button>
                            </div>
                          ) : (
                            <div className="mt-1.5 flex flex-wrap gap-4 sm:ml-7">
                              <button className={linkButton} onClick={() => setItem(sectionIndex, itemIndex, { variants: [emptyVariant(), emptyVariant()] })} title="e.g. Basic / Premium, each with its own price" type="button">+ Add types (different prices)</button>
                              {previousVariants.length ? (
                                <button
                                  className={linkButton}
                                  onClick={() => setItem(sectionIndex, itemIndex, { variants: previousVariants.map((entry) => ({ ...entry, id: newId() })), default_variant: null })}
                                  type="button"
                                >
                                  Copy types from above
                                </button>
                              ) : null}
                            </div>
                          )}
                        </div>
                      )
                    })}

                    <button
                      className="rounded-lg border border-dashed border-slate-300 bg-white px-3 py-2 text-sm font-bold text-slate-600 hover:border-[#67B529] hover:text-[#4E9B1F]"
                      onClick={() => setItems(sectionIndex, [...items, emptyItem()])}
                      type="button"
                    >
                      + Add service
                    </button>
                  </div>
                </div>
              </div>
            )
          })}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <button className="rounded-lg border border-[#67B529] bg-white px-3 py-1.5 text-sm font-bold text-[#4E9B1F] hover:bg-[#67B529]/10" onClick={() => setSections([...config.sections, emptySection()])} type="button">
              + Add section
            </button>
            <p className="text-xs font-semibold text-slate-600">
              Default package: <span className="font-bold text-slate-900">Rs. {preview.price}</span>
              {preview.originalPrice > preview.price ? <span className="ml-1 text-slate-400 line-through">Rs. {preview.originalPrice}</span> : null}
              <span className="ml-1 text-slate-400">(saved as the package price)</span>
            </p>
          </div>
        </>
      ) : null}
    </div>
  )
}

export default PackageBuilderField
