import { getItemBuilderLines } from '../../utils/packageBuilder'
import BuilderCartDetails from '../services/BuilderCartDetails'
const toAmount = (value) => (typeof value === 'number' ? value : Number(String(value ?? '').replace(/[^\d.]/g, '')) || 0)

function SelectedServices({ displayCart, onShowServices, onUpdateQuantity }) {
  return (
    <div className="rounded-xl border border-blue-100 bg-white p-4 shadow-sm lg:rounded-lg lg:border-neutral-200/90 lg:p-4 lg:shadow-xs">
      <div className="flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900 lg:text-base">
          Selected services
          {displayCart.length > 0 ? (
            <span className="hidden rounded-full bg-[#F4EFFF] px-2 py-0.5 text-[11px] font-bold text-[#6338E0] lg:inline">
              {displayCart.reduce((total, item) => total + Number(item.quantity || 0), 0)} item{displayCart.reduce((total, item) => total + Number(item.quantity || 0), 0) === 1 ? '' : 's'}
            </span>
          ) : null}
        </h2>
        <button className="text-xs font-bold text-blue-700 hover:text-blue-900 transition-colors lg:rounded-md lg:border lg:border-[#6338E0]/30 lg:px-2.5 lg:py-1 lg:text-[#6338E0] lg:hover:bg-[#FAF8FF] lg:hover:text-[#6338E0]" onClick={onShowServices} type="button">
          <span className="lg:hidden">Add more</span>
          <span className="hidden lg:inline">+ Add more</span>
        </button>
      </div>

      {displayCart.length === 0 ? (
        <div className="mt-4 rounded-xl bg-[#F6FBFF] border border-blue-50 px-6 py-10 text-center">
          <div className="mx-auto mb-4 grid h-16 w-16 place-items-center rounded-2xl bg-white border border-blue-100 text-[#003F86] shadow-sm">
            <svg aria-hidden="true" className="h-8 w-8" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.8">
              <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 3h1.386c.51 0 .955.343 1.087.835l.383 1.437M7.5 14.25a3 3 0 00-3 3h15.75m-12.75-3h11.218c1.121-2.3 2.1-4.684 2.924-7.138a60.114 60.114 0 00-16.536-1.84M7.5 14.25L5.106 5.272M6 20.25a.75.75 0 11-1.5 0 .75.75 0 011.5 0zm12.75 0a.75.75 0 11-1.5 0 .75.75 0 011.5 0z" />
            </svg>
          </div>
          <p className="text-base font-bold text-[#003F86]">Your cart is waiting to be filled</p>
          <p className="mx-auto mt-1.5 max-w-sm text-sm font-medium leading-relaxed text-blue-700/80">
            Explore our home services and add what you need — booking takes just a few taps.
          </p>
          <button
            className="mt-5 rounded-lg bg-[#003F86] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#0054A6] transition shadow-sm"
            onClick={onShowServices}
            type="button"
          >
            Browse services
          </button>
        </div>
      ) : (
        <div className="mt-3 divide-y divide-neutral-100 lg:mt-2">
          {displayCart.map((item) => (
            <article className="flex gap-3 py-3 lg:items-center lg:gap-4 lg:py-4" key={item.cartKey ?? item.id ?? item.name}>
              <img loading="lazy" decoding="async" className="h-14 w-14 shrink-0 rounded-lg object-contain p-1 bg-slate-50 lg:h-[72px] lg:w-[72px] lg:rounded-lg lg:border lg:border-neutral-200 lg:object-cover lg:p-0" src={item.image} alt={item.name} />
              <div className="flex flex-1 items-center justify-between gap-3 min-w-0">
                <div className="min-w-0">
                  <h3 className="text-sm font-bold leading-snug text-slate-900 truncate lg:text-base">{item.name}</h3>
                  {item.builderSelections?.length ? (
                    <BuilderCartDetails item={item} />
                  ) : getItemBuilderLines(item).map((line) => (
                    <p className="mt-0.5 text-[11px] leading-snug text-slate-500 lg:text-xs" key={line}>{line}</p>
                  ))}
                  <p className="mt-0.5 flex items-center gap-1 text-xs text-blue-700 lg:text-[13px] lg:text-neutral-500">
                    <svg aria-hidden="true" className="hidden h-3.5 w-3.5 lg:block" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                      <circle cx="12" cy="12" r="9" />
                      <path strokeLinecap="round" strokeLinejoin="round" d="M12 7v5l3 2" />
                    </svg>
                    {item.duration}
                  </p>
                  <p className="mt-1 flex flex-wrap items-baseline gap-x-2 text-sm font-bold text-slate-900 lg:mt-1.5 lg:text-base">
                    <span>Rs. {item.lineTotal}</span>
                    {toAmount(item.originalPrice) > toAmount(item.price) ? (
                      <span className="hidden text-xs font-medium text-neutral-400 line-through lg:inline">
                        Rs. {toAmount(item.originalPrice) * Number(item.quantity || 1)}
                      </span>
                    ) : null}
                    {Number(item.quantity) > 1 ? (
                      <span className="hidden text-xs font-medium text-neutral-500 lg:inline">
                        (Rs. {toAmount(item.price)} × {item.quantity})
                      </span>
                    ) : null}
                  </p>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <div className="flex h-7 w-[76px] items-center justify-between rounded-md border border-blue-200 px-1.5 lg:h-8 lg:w-[88px] lg:rounded-md lg:border-[#6338E0]/30 lg:px-2">
                    <button aria-label="Decrease quantity" className="h-full w-6 text-sm font-bold leading-none text-blue-900 hover:text-[#6338E0] lg:h-6 lg:rounded lg:text-base lg:hover:bg-[#F4EFFF]" onClick={() => onUpdateQuantity(item.cartKey ?? item.id ?? item.name, item.quantity - 1)} type="button">
                      -
                    </button>
                    <span className="text-xs font-bold text-blue-900 tabular-nums lg:text-sm">{item.quantity}</span>
                    <button aria-label="Increase quantity" className="h-full w-6 text-sm font-bold leading-none text-blue-900 hover:text-[#6338E0] lg:h-6 lg:rounded lg:text-base lg:hover:bg-[#F4EFFF]" onClick={() => onUpdateQuantity(item.cartKey ?? item.id ?? item.name, item.quantity + 1)} type="button">
                      +
                    </button>
                  </div>
                  <button
                    aria-label={`Remove ${item.name}`} title="Remove" className="text-[10px] font-semibold uppercase tracking-wide text-red-400 hover:text-red-600 transition-colors lg:rounded-md lg:border lg:border-transparent lg:p-1.5 lg:text-red-400 lg:hover:border-red-100 lg:hover:bg-red-50"
                    onClick={() => onUpdateQuantity(item.cartKey ?? item.id ?? item.name, 0)}
                    type="button"
                  >
                    <span className="lg:hidden">Remove</span>
                    <svg aria-hidden="true" className="hidden h-4 w-4 lg:block" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                    </svg>
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  )
}

export default SelectedServices
