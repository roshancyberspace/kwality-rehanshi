// What the customer picked in a "Make your own package" booking: grouped by section, one row per pick with its
// price, plus the package discount so the rows add up to the line's rate. Used by admin booking details, the
// invoice and the customer's order details. `compact` = invoice styling (tiny, inherits the invoice colour).
function BuilderPicksList({ picks = [], originalPrice = 0, price = 0, compact = false }) {
  if (!picks.length) return null

  const sections = picks.reduce((groups, pick) => {
    const key = pick.section || ''
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push(pick)
    return groups
  }, new Map())
  const hasPrices = picks.some((pick) => pick.price !== null)
  const discount = Math.max(0, Math.round((Number(originalPrice) || 0) - (Number(price) || 0)))
  const money = (value) => Number(value || 0).toLocaleString('en-IN')

  const textClass = compact ? 'text-[9.5px] font-normal leading-[1.3]' : 'text-xs leading-snug text-slate-600'
  const sectionClass = compact ? 'mt-0.5 text-[9.5px] font-semibold' : 'mt-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400'

  return (
    <div className={compact ? 'mt-0.5' : 'mt-1'}>
      {[...sections.entries()].map(([section, sectionPicks]) => (
        <div key={section || 'picks'}>
          {section ? <p className={sectionClass}>{section}</p> : null}
          <ul className={compact ? '' : 'mt-0.5 space-y-0.5'}>
            {sectionPicks.map((pick, index) => (
              <li className={`flex items-baseline justify-between gap-3 ${textClass}`} key={`${pick.label}-${index}`}>
                <span className="min-w-0">• {pick.label}</span>
                {hasPrices && pick.price !== null ? <span className="shrink-0 tabular-nums">Rs. {money(pick.price)}</span> : null}
              </li>
            ))}
          </ul>
        </div>
      ))}
      {hasPrices && discount > 0 ? (
        <p className={`flex justify-between gap-3 ${textClass} ${compact ? 'mt-0.5' : 'mt-1 font-semibold text-emerald-700'}`}>
          <span>Package discount</span>
          <span className="tabular-nums">− Rs. {money(discount)}</span>
        </p>
      ) : null}
    </div>
  )
}

export default BuilderPicksList
