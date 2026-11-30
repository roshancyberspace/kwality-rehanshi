import { useState } from 'react'
import { createPortal } from 'react-dom'
import { useBodyScrollLock } from '../../utils/modalScrollLock'

const TAX_FEES_LABEL = 'Tax & Fees'

const TAX_FEES_TERMS = [
  'Tax & Fees covers the applicable taxes along with the visitation and platform service fee for your booking.',
  'The fee is charged once per booking and is shown in your bill before you pay. There are no hidden charges.',
  'It helps cover technician dispatch, platform operations, safety checks and customer support.',
  'Spare parts and any extra work are not part of this fee. They are charged separately, only after you approve them.',
  'If a booking is cancelled before a professional is assigned, or cancelled by us, this fee is not charged or is refunded.',
  'Fee amounts and applicable taxes may change from time to time; the amount shown in your bill at the time of booking applies.',
]

function TaxFeesSheet({ amount, onClose }) {
  useBodyScrollLock(true)

  return createPortal(
    <div
      aria-labelledby="tax-fees-title"
      aria-modal="true"
      className="fixed inset-0 z-[120] flex items-end justify-center bg-slate-950/50 lg:items-center lg:p-6"
      onClick={onClose}
      role="dialog"
    >
      {/* Bottom sheet on mobile/tablet, centered modal on desktop */}
      <div
        className="max-h-[85vh] w-full overflow-y-auto rounded-t-2xl bg-white p-5 pb-7 text-[#003F86] shadow-2xl lg:max-w-md lg:rounded-2xl lg:pb-5"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-slate-300 lg:hidden" />
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-lg font-black" id="tax-fees-title">{TAX_FEES_LABEL}</h3>
            {amount !== undefined && amount !== null && amount !== '' ? (
              <p className="mt-0.5 text-sm font-semibold text-slate-500">Charged on this booking: Rs. {amount}</p>
            ) : null}
          </div>
          <button
            aria-label="Close"
            className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-slate-100 text-slate-600 hover:bg-slate-200"
            onClick={onClose}
            type="button"
          >
            ✕
          </button>
        </div>

        <p className="mt-4 text-xs font-bold uppercase tracking-wider text-slate-400">Terms &amp; conditions</p>
        <ul className="mt-2 space-y-2.5 text-[13px] font-medium leading-5 text-slate-700">
          {TAX_FEES_TERMS.map((term) => (
            <li className="flex gap-2" key={term}>
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#3F7D17]" />
              <span>{term}</span>
            </li>
          ))}
        </ul>

        <button
          className="mt-5 w-full rounded-xl bg-[#003F86] py-3 text-sm font-bold text-white hover:bg-[#002f64]"
          onClick={onClose}
          type="button"
        >
          Got it
        </button>
      </div>
    </div>,
    document.body,
  )
}

// "Tax & Fees" label with a dotted underline; tapping it opens the terms (bottom sheet on mobile, modal on desktop).
export default function TaxFeesInfo({ amount, className = '' }) {
  const [isOpen, setIsOpen] = useState(false)

  return (
    <>
      <button
        className={`cursor-pointer border-b border-dotted border-current bg-transparent p-0 text-left font-inherit ${className}`}
        onClick={() => setIsOpen(true)}
        type="button"
      >
        {TAX_FEES_LABEL}
      </button>
      {isOpen ? <TaxFeesSheet amount={amount} onClose={() => setIsOpen(false)} /> : null}
    </>
  )
}
