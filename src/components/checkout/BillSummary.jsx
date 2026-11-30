import { useState } from 'react'
import { getPackageAmount } from '../services/ServiceCartUtils'
import CouponSuccessBurst from './CouponSuccessBurst'
import TaxFeesInfo from './TaxFeesInfo'

function BillSummary({
  appliedCoupon,
  applyingCouponCode = '',
  availableCoupons = [],
  blocker = null,
  canPlaceBooking,
  canProceedToPayment,
  checkoutStep,
  couponCode,
  couponMessage,
  couponMessageType = '',
  discount,
  errorMessage,
  gstClaim = null,
  items = [],
  isApplyingCoupon = false,
  isLoggedIn,
  isPlacingBooking,
  onApplyCoupon,
  onCouponChange,
  onOpenProfile,
  onPlaceBooking,
  onProceedToPayment,
  onRemoveCoupon,
  onRemoveTip,
  onRequireLogin,
  serviceFee,
  showCouponSuccess = false,
  subtotal,
  payable,
  tipAmount = 0,
  wallet,
}) {
  const [isOffersOpen, setIsOffersOpen] = useState(false)
  const [renderedAt] = useState(() => Date.now())
  const isPaymentStep = checkoutStep === 'payment'
  const isCartStep = checkoutStep === 'cart'
  const totalToPay = Number(payable) + Number(tipAmount || 0)
  const canApplyCoupon = Boolean(subtotal) && isPaymentStep
  const showCouponSection = !isCartStep
  const couponFeedbackClass = couponMessageType === 'error'
    ? 'text-red-600'
    : couponMessageType === 'success'
      ? 'text-[#167634]'
      : 'text-blue-800'

  const content = (
    <>
      <h2 className="text-sm font-bold lg:border-b lg:border-neutral-100 lg:pb-2 lg:text-[15px]">Bill details</h2>
      <div className={`mt-1.5 grid grid-cols-[minmax(0,1fr)] gap-1 text-[13px] lg:mt-2 lg:gap-1.5 ${isCartStep ? 'lg:mt-4 lg:gap-3' : ''}`}>
        {items.length > 0 && (
          <div className="hidden min-w-0 space-y-2 border-b border-dashed border-neutral-200 pb-2.5 lg:block">
            {items.map((item) => (
              <div className="flex items-start justify-between gap-3" key={item.id ?? item.name}>
                <div className="min-w-0">
                  <p className="truncate text-[13px] font-semibold text-slate-800" title={item.name}>{item.name}</p>
                  <p className="text-xs text-neutral-500">Rs. {getPackageAmount(item.price)} × {item.quantity}</p>
                </div>
                <span className="shrink-0 text-[13px] font-semibold text-slate-800">Rs. {item.lineTotal}</span>
              </div>
            ))}
          </div>
        )}
        <div className="flex justify-between"><span>Item total</span><span>Rs. {subtotal}</span></div>
        {Number(subtotal ? serviceFee : 0) > 0 && (
          <div className="flex justify-between"><span><TaxFeesInfo amount={subtotal ? serviceFee : 0} /></span><span>Rs. {subtotal ? serviceFee : 0}</span></div>
        )}
        {!isCartStep && Number(discount) > 0 && (
          <div className="flex justify-between text-[#3B7712]">
            <span className="flex items-center gap-2">
              {appliedCoupon?.code ? `Coupon (${appliedCoupon.code})` : 'Discount'}
              {onRemoveCoupon ? (
                <button className="text-[11px] font-semibold text-red-400 hover:text-red-600 hover:underline" onClick={onRemoveCoupon} type="button">
                  Remove
                </button>
              ) : null}
            </span>
            <span>- Rs. {discount}</span>
          </div>
        )}
        {Number(tipAmount) > 0 && (
          <div className="flex justify-between text-[#6338E0] font-semibold">
            <span className="flex items-center gap-2">
              Tip for professional
              {onRemoveTip ? (
                <button className="text-[11px] font-semibold text-red-400 hover:text-red-600 hover:underline" onClick={onRemoveTip} type="button">
                  Remove
                </button>
              ) : null}
            </span>
            <span>Rs. {tipAmount}</span>
          </div>
        )}
        <div className="border-t border-dashed border-neutral-200 pt-1.5 text-[15px] font-bold lg:mt-0.5 lg:pt-2">
          <div className="flex justify-between"><span>To pay</span><span>Rs. {isCartStep ? Number(subtotal) + Number(subtotal ? serviceFee : 0) + Number(tipAmount || 0) : totalToPay}</span></div>
        </div>
        {gstClaim?.gstin ? (
          <div className="rounded-md border border-[#E8DFFF] bg-[#F7F3FF] px-2 py-1.5 text-[10px] font-semibold leading-4 text-[#5B2CC0]">
            GST invoice requested for {gstClaim.companyName || 'your business'} ({gstClaim.gstin}).
          </div>
        ) : null}
      </div>
      {showCouponSection && (
        <div className={`relative mt-2.5 overflow-hidden transition-colors lg:mt-3 lg:border-t lg:border-neutral-100 lg:pt-3 ${
          showCouponSuccess ? 'animate-coupon-glow' : ''
        }`}>
          {showCouponSuccess ? <CouponSuccessBurst /> : null}
          <p className="relative z-[1] text-xs font-bold">Offer coupon</p>

          <div className="relative z-[1] mt-1.5 hidden lg:block">
            {availableCoupons.length === 0 ? (
              <p className="mb-1.5 text-[11px] font-medium text-neutral-500">
                No listed offers — enter a code below if you have one.
              </p>
            ) : null}
          </div>

          <div className="relative z-[1] flex h-8 gap-1.5">
            <input
              className="h-full min-w-0 flex-1 rounded-md border border-neutral-200 bg-white px-2.5 text-xs font-semibold outline-none focus:border-[#6338E0] disabled:bg-slate-50"
              disabled={!canApplyCoupon || isApplyingCoupon}
              onChange={(event) => onCouponChange(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault()
                  onApplyCoupon?.()
                }
              }}
              placeholder={canApplyCoupon ? 'Or enter code' : 'Available after address & slot'}
              value={couponCode}
            />
            <button
              className="h-full min-w-[64px] rounded-md bg-[#6338E0] px-3 text-xs font-bold text-white hover:bg-[#5229C0] disabled:bg-neutral-200 disabled:text-neutral-400"
              disabled={!canApplyCoupon || isApplyingCoupon || !String(couponCode || '').trim()}
              onClick={() => onApplyCoupon?.()}
              type="button"
            >
              {isApplyingCoupon && (!applyingCouponCode || applyingCouponCode.toLowerCase() === String(couponCode).trim().toLowerCase()) ? (
                <span className="inline-flex items-center justify-center gap-1">
                  <span className="coupon-spinner" />
                </span>
              ) : 'Apply'}
            </button>
          </div>
          {availableCoupons.length > 0 ? (
            <button
              className="relative z-[1] mt-2 hidden text-xs font-bold text-[#6338E0] hover:underline lg:inline-block"
              onClick={() => setIsOffersOpen(true)}
              type="button"
            >
              View all offers ({availableCoupons.length})
            </button>
          ) : null}
          {couponMessage ? (
            <p className={`relative z-[1] mt-1 text-[11px] font-semibold ${couponFeedbackClass}`}>
              {couponMessage}
            </p>
          ) : null}
        </div>
      )}
      {wallet?.isVisible && wallet.hasEnoughBalance && (
        <div className={`mt-3 rounded-lg border p-2.5 text-xs lg:mt-3 lg:p-2.5 ${
          wallet.hasEnoughBalance ? 'border-[#67B529]/35 bg-[#EEF9E8] text-[#2F6412]' : 'border-red-200 bg-red-50 text-red-700'
        }`}>
          <div className="flex justify-between gap-3 font-bold">
            <span>Wallet balance</span>
            <span>Rs. {Number(wallet.balance || 0).toLocaleString('en-IN')}</span>
          </div>
          {wallet.payable != null ? (
            <div className="mt-1 flex justify-between gap-3 font-semibold opacity-90">
              <span>Payable amount</span>
              <span>Rs. {Number(wallet.payable || 0).toLocaleString('en-IN')}</span>
            </div>
          ) : null}
          {!wallet.hasEnoughBalance && (
            <p className="mt-1.5 font-bold uppercase tracking-wide">Insufficient balance</p>
          )}
          {wallet.message && wallet.hasEnoughBalance ? (
            <p className="mt-1.5 font-semibold">{wallet.message}</p>
          ) : null}
          {wallet.message && !wallet.hasEnoughBalance && wallet.message !== 'Insufficient balance' ? (
            <p className="mt-1 font-semibold">{wallet.message}</p>
          ) : null}
        </div>
      )}
      {errorMessage && !(wallet?.isVisible && !wallet.hasEnoughBalance) && (
        <div className="mt-3 rounded-md border border-red-200 bg-red-50 px-2.5 py-2 text-xs font-semibold text-red-700 lg:mt-3">
          {errorMessage}
        </div>
      )}
    </>
  )

  // Desktop-only bill card (mobile keeps `content` above untouched).
  const formatRs = (value) => {
    const amount = Number(value) || 0
    return `Rs. ${Number.isInteger(amount) ? amount.toLocaleString('en-IN') : amount.toFixed(2)}`
  }
  const feeAmount = subtotal ? Number(serviceFee) || 0 : 0
  const discountAmount = Number(discount) || 0
  const tip = Number(tipAmount) || 0
  const payTotal = isCartStep ? Number(subtotal) + feeAmount + tip : totalToPay
  const showCouponFeedback = couponMessage && couponMessageType !== 'success'

  const desktopContent = (
    <>
      <h2 className="text-base font-bold text-slate-900">Bill details</h2>

      {items.length > 0 && (
        <div className="mt-3 space-y-2.5">
          {items.map((item) => (
            <div className="flex items-start justify-between gap-3" key={item.id ?? item.name}>
              <div className="min-w-0">
                <p className="truncate text-[13px] font-semibold text-slate-800" title={item.name}>{item.name}</p>
                <p className="text-xs text-neutral-500">{formatRs(getPackageAmount(item.price))} × {item.quantity}</p>
              </div>
              <span className="shrink-0 text-[13px] font-semibold text-slate-800">{formatRs(item.lineTotal)}</span>
            </div>
          ))}
        </div>
      )}

      <dl className={`space-y-2 border-t border-dashed border-neutral-200 pt-3 text-[13px] text-neutral-600 ${items.length > 0 ? 'mt-3' : 'mt-3 border-t-0 pt-0'}`}>
        <div className="flex justify-between gap-3">
          <dt>Item total</dt>
          <dd className="font-medium text-slate-800">{formatRs(subtotal)}</dd>
        </div>
        {feeAmount > 0 && (
        <div className="flex justify-between gap-3">
          <dt><TaxFeesInfo amount={feeAmount} /></dt>
          <dd className="font-medium text-slate-800">{formatRs(feeAmount)}</dd>
        </div>
        )}
        {!isCartStep && discountAmount > 0 && (
          <div className="flex justify-between gap-3 text-[#167634]">
            <dt>{appliedCoupon?.code ? `Coupon (${appliedCoupon.code})` : 'Discount'}</dt>
            <dd className="font-medium">- {formatRs(discountAmount)}</dd>
          </div>
        )}
        {tip > 0 && (
          <div className="flex justify-between gap-3 text-[#6338E0]">
            <dt className="flex items-center gap-2">
              Tip for professional
              {onRemoveTip ? (
                <button className="text-[11px] font-semibold text-red-500 hover:underline" onClick={onRemoveTip} type="button">
                  Remove
                </button>
              ) : null}
            </dt>
            <dd className="font-medium">{formatRs(tip)}</dd>
          </div>
        )}
      </dl>

      <div className="mt-3 flex items-center justify-between gap-3 border-t border-neutral-200 pt-3">
        <span className="text-[15px] font-bold text-slate-900">To pay</span>
        <span className="text-lg font-extrabold text-slate-900">{formatRs(payTotal)}</span>
      </div>

      {!isCartStep && discountAmount > 0 && (
        <p className="mt-2 rounded-md bg-[#EEF9E8] px-3 py-1.5 text-xs font-semibold text-[#2F6412]">
          You are saving {formatRs(discountAmount)} on this order
        </p>
      )}

      {gstClaim?.gstin ? (
        <p className="mt-2 rounded-md border border-[#E8DFFF] bg-[#F7F3FF] px-3 py-1.5 text-[11px] font-semibold leading-4 text-[#5B2CC0]">
          GST invoice requested for {gstClaim.companyName || 'your business'} ({gstClaim.gstin}).
        </p>
      ) : null}

      {wallet?.isVisible && wallet.hasEnoughBalance && (
        <div className="mt-3 rounded-md border border-[#67B529]/35 bg-[#EEF9E8] px-3 py-2 text-xs text-[#2F6412]">
          <div className="flex justify-between gap-3 font-bold">
            <span>Wallet balance</span>
            <span>{formatRs(wallet.balance)}</span>
          </div>
          {wallet.message ? <p className="mt-1 font-semibold">{wallet.message}</p> : null}
        </div>
      )}

      {showCouponSection && (
        <div className={`relative mt-4 overflow-hidden border-t border-neutral-100 pt-4 ${showCouponSuccess ? 'animate-coupon-glow' : ''}`}>
          {showCouponSuccess ? <CouponSuccessBurst /> : null}
          <div className="relative z-[1] flex items-center justify-between gap-2">
            <p className="text-sm font-bold text-slate-900">Offers &amp; coupons</p>
            {availableCoupons.length > 0 ? (
              <button
                className="inline-flex shrink-0 items-center gap-0.5 text-xs font-bold text-[#6338E0] hover:underline"
                onClick={() => setIsOffersOpen(true)}
                type="button"
              >
                View all ({availableCoupons.length})
                <svg className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="3" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
                </svg>
              </button>
            ) : null}
          </div>

          {appliedCoupon?.code ? (
            <div className="relative z-[1] mt-2 flex items-center gap-2.5 rounded-md border border-[#67B529]/40 bg-[#F3FBED] px-3 py-2">
              <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-[#3F7D17] text-white">
                <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="3" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                </svg>
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13px] font-bold leading-tight text-[#167634]">{appliedCoupon.code} applied</p>
                <p className="mt-0.5 text-[11px] leading-tight text-[#2F6412]">You saved {formatRs(discountAmount)}</p>
              </div>
              <button
                className="shrink-0 rounded px-1.5 py-0.5 text-[10px]! font-semibold text-red-500 transition hover:bg-red-50 hover:underline"
                onClick={onRemoveCoupon}
                type="button"
              >
                Remove
              </button>
            </div>
          ) : (
            <div className="relative z-[1] mt-2 flex h-9 gap-2">
              <input
                className="h-full min-w-0 flex-1 rounded-md border border-neutral-300 bg-white px-3 text-sm font-semibold uppercase outline-none placeholder:normal-case placeholder:font-medium focus:border-[#6338E0] disabled:bg-slate-50"
                disabled={!canApplyCoupon || isApplyingCoupon}
                onChange={(event) => onCouponChange(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault()
                    onApplyCoupon?.()
                  }
                }}
                placeholder={canApplyCoupon ? 'Enter coupon code' : 'Available after address & slot'}
                value={couponCode}
              />
              <button
                className="h-full min-w-[72px] rounded-md bg-[#6338E0] px-4 text-sm font-bold text-white transition hover:bg-[#5229C0] disabled:bg-neutral-200 disabled:text-neutral-400"
                disabled={!canApplyCoupon || isApplyingCoupon || !String(couponCode || '').trim()}
                onClick={() => onApplyCoupon?.()}
                type="button"
              >
                {isApplyingCoupon && (!applyingCouponCode || applyingCouponCode.toLowerCase() === String(couponCode).trim().toLowerCase()) ? (
                  <span className="coupon-spinner" />
                ) : 'Apply'}
              </button>
            </div>
          )}

          {showCouponFeedback ? (
            <p className={`relative z-[1] mt-1.5 text-xs font-semibold ${couponFeedbackClass}`}>{couponMessage}</p>
          ) : null}

        </div>
      )}

      {errorMessage && !(wallet?.isVisible && !wallet.hasEnoughBalance) && (
        <div className="mt-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">
          {errorMessage}
        </div>
      )}
    </>
  )

  const blockerNote = blocker ? (
    <div className="mb-2 flex items-start justify-between gap-2 rounded-md border border-red-200 bg-red-50 px-2.5 py-2 text-xs font-semibold text-red-700">
      <span>{blocker.message}</span>
      <button
        className="shrink-0 rounded bg-red-600 px-2 py-1 text-[11px] font-bold text-white transition hover:bg-red-700"
        onClick={blocker.run}
        type="button"
      >
        {blocker.actionLabel}
      </button>
    </div>
  ) : null

  const renderActionButton = () => (
    <button
      className="w-full rounded-xl bg-[#6338E0] px-5 py-3 text-sm font-extrabold text-white hover:bg-[#5229C0] disabled:bg-neutral-200 disabled:text-neutral-400 shadow-md shadow-[#6338E0]/25 transition active:scale-[0.98] lg:mt-0 lg:rounded-lg lg:py-2.5 lg:text-[13px]"
      disabled={isLoggedIn && (isPaymentStep ? !canPlaceBooking : !canProceedToPayment)}
      onClick={!isLoggedIn ? onRequireLogin : isPaymentStep ? onPlaceBooking : onProceedToPayment}
      type="button"
    >
      {!isLoggedIn
        ? 'Login to book'
        : isPaymentStep
          ? isPlacingBooking ? 'Processing payment...' : 'Pay & place booking'
          : checkoutStep === 'cart'
            ? 'Select slots'
            : 'Continue to payment'}
    </button>
  )

  return (
    <>
      {!isPaymentStep && (
        <aside className="rounded-2xl border border-neutral-200/90 bg-white p-4 sm:p-5 shadow-xs mb-6 lg:hidden">
          {content}
        </aside>
      )}

      {isPaymentStep && (errorMessage || (wallet?.isVisible && !wallet.hasEnoughBalance)) && (
        <div className="lg:hidden mb-12 px-1 space-y-2">
          {wallet?.isVisible && !wallet.hasEnoughBalance && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-extrabold text-red-700 shadow-2xs uppercase tracking-wide">
              Insufficient balance
            </div>
          )}
          {errorMessage && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-extrabold text-red-700 shadow-2xs">
              {errorMessage}
            </div>
          )}
        </div>
      )}

      <div className="fixed bottom-0 left-0 right-0 z-50 bg-white border-t border-neutral-200/80 p-3.5 sm:px-6 shadow-[0_-4px_20px_rgba(0,0,0,0.08)] lg:hidden flex items-center justify-between gap-3">
        <div className="min-w-0">
          <span className="text-[11px] font-extrabold text-neutral-500 uppercase tracking-wider block leading-tight">To pay</span>
          <p className="text-base sm:text-lg font-black text-slate-900 truncate">Rs. {totalToPay}</p>
        </div>
        <div className="flex-1 max-w-[240px]">
          {renderActionButton()}
        </div>
      </div>

      {isOffersOpen && (
        <div className="fixed inset-0 z-[70] hidden lg:block">
          <button
            aria-label="Close offers"
            className="absolute inset-0 bg-slate-900/50 backdrop-blur-[2px]"
            onClick={() => setIsOffersOpen(false)}
            type="button"
          />
          <aside className="absolute right-0 top-0 flex h-full w-[420px] max-w-full flex-col bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-neutral-100 px-5 py-4">
              <div>
                <h3 className="text-base font-bold text-slate-900">Offers &amp; coupons</h3>
                <p className="mt-0.5 text-xs text-neutral-500">Order value Rs. {Number(subtotal) || 0}</p>
              </div>
              <button
                aria-label="Close"
                className="rounded-full p-1.5 text-slate-500 transition hover:bg-neutral-100 hover:text-slate-800"
                onClick={() => setIsOffersOpen(false)}
                type="button"
              >
                <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            {couponMessage ? (
              <div
                className={`mx-4 mt-3 rounded-lg border px-3 py-2 text-xs font-semibold ${
                  couponMessageType === 'error'
                    ? 'border-red-200 bg-red-50 text-red-700'
                    : couponMessageType === 'success'
                      ? 'border-green-200 bg-green-50 text-[#167634]'
                      : 'border-blue-200 bg-blue-50 text-blue-800'
                }`}
                role="alert"
              >
                {couponMessage}
              </div>
            ) : !canApplyCoupon ? (
              <div className="mx-4 mt-3 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-800" role="status">
                {Number(subtotal) > 0
                  ? 'Coupons can be applied at the payment step, after you choose a service address and slot.'
                  : 'Add services to your cart to apply a coupon.'}
              </div>
            ) : null}

            <div className="flex-1 space-y-3 overflow-y-auto bg-[#FAFAFB] p-4">
              {availableCoupons.map((coupon) => {
                const code = String(coupon.code)
                const isApplied = appliedCoupon?.code?.toLowerCase() === code.toLowerCase()
                const minimumOrder = Number(coupon.minimum_order || 0)
                const shortBy = Math.max(0, minimumOrder - (Number(subtotal) || 0))
                const isScoped = coupon.applies_to && coupon.applies_to !== 'all'
                const isExpired = coupon.expires_at && new Date(coupon.expires_at).getTime() < renderedAt
                const isEligible = shortBy === 0 && !isExpired
                const expiryText = coupon.expires_at && !Number.isNaN(new Date(coupon.expires_at).getTime())
                  ? new Date(coupon.expires_at).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
                  : ''
                const scopeLabel = coupon.applies_to === 'category' ? 'categories' : coupon.applies_to === 'service' ? 'services' : 'packages'

                return (
                  <div
                    key={code}
                    className={`rounded-lg border bg-white p-4 shadow-xs ${
                      isApplied ? 'border-[#67B529]/60' : 'border-neutral-200'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <span className="inline-block rounded-md border border-dashed border-[#6338E0]/50 bg-[#FAF8FF] px-2 py-0.5 text-sm font-extrabold tracking-wide text-[#6338E0]">
                          {code}
                        </span>
                        <p className="mt-2 text-sm font-bold text-slate-900">
                          {coupon.type === 'Percentage' ? `${coupon.value}% off` : `Flat Rs. ${coupon.value} off`}
                        </p>
                      </div>
                      {isApplied ? (
                        <button
                          className="shrink-0 rounded-md border border-red-200 px-3 py-1.5 text-xs font-bold text-red-600 transition hover:bg-red-50"
                          onClick={() => onRemoveCoupon?.()}
                          type="button"
                        >
                          Remove
                        </button>
                      ) : (
                        <button
                          className="shrink-0 rounded-md bg-[#6338E0] px-4 py-1.5 text-xs font-bold text-white transition hover:bg-[#5229C0] disabled:bg-neutral-200 disabled:text-neutral-400"
                          disabled={!canApplyCoupon || !isEligible || isApplyingCoupon}
                          onClick={async () => {
                            const applied = await onApplyCoupon?.(code)
                            if (applied) setIsOffersOpen(false)
                          }}
                          type="button"
                        >
                          {isApplyingCoupon && applyingCouponCode?.toLowerCase() === code.toLowerCase() ? 'Applying...' : 'Apply'}
                        </button>
                      )}
                    </div>

                    <ul className="mt-3 space-y-1 text-xs text-neutral-500">
                      <li>{minimumOrder > 0 ? `Valid on orders of Rs. ${minimumOrder} or more` : 'No minimum order'}</li>
                      {isScoped ? <li>Valid only on selected {scopeLabel}</li> : null}
                      {expiryText ? <li>Expires on {expiryText}</li> : null}
                    </ul>

                    {isApplied ? (
                      <p className="mt-3 text-xs font-bold text-[#167634]">Applied on this order</p>
                    ) : isExpired ? (
                      <p className="mt-3 text-xs font-semibold text-red-600">This coupon has expired</p>
                    ) : shortBy > 0 ? (
                      <p className="mt-3 text-xs font-semibold text-red-600">Add items worth Rs. {shortBy} more to use this coupon</p>
                    ) : null}
                  </div>
                )
              })}
            </div>
          </aside>
        </div>
      )}

      <aside className={`hidden h-fit max-h-[calc(100vh-8rem)] self-start overflow-y-auto rounded-lg border border-neutral-200/90 bg-white p-4 shadow-xs lg:sticky lg:top-28 lg:block ${isCartStep ? 'lg:min-h-[360px] lg:p-5' : ''}`}>
        {desktopContent}
        <div className={isCartStep ? 'mt-2.5 lg:mt-8' : 'mt-2.5'}>
          {blockerNote}
          {renderActionButton()}
        </div>
      </aside>
    </>
  )
}

export default BillSummary
