// Shown on the vendor dashboard while KYC is incomplete. Login is allowed; only job actions are gated.
function VendorKycBanner({ kyc, onOpenKyc }) {
  if (!kyc || kyc.can_accept_jobs) return null

  const steps = kyc.steps || []
  const rejected = kyc.status === 'Rejected'

  return (
    <div className={`mx-auto mt-4 max-w-7xl rounded-lg border px-4 py-4 lg:mx-8 ${rejected ? 'border-rose-200 bg-rose-50' : 'border-amber-200 bg-amber-50'}`} role="status">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className={`text-xs font-black uppercase ${rejected ? 'text-rose-700' : 'text-amber-700'}`}>KYC status: {kyc.status}</p>
          <p className="mt-1 text-sm font-semibold text-slate-800">{kyc.message}</p>
          {kyc.eligible_when && <p className="mt-1 text-xs font-semibold text-slate-600">Job eligibility: {kyc.eligible_when}</p>}
        </div>
        {onOpenKyc && (
          <button className="shrink-0 rounded-md bg-slate-900 px-4 py-2 text-xs font-black text-white hover:bg-slate-800" onClick={onOpenKyc} type="button">
            View KYC
          </button>
        )}
      </div>
      {steps.length > 0 && (
        <ol className="mt-3 grid gap-1.5 sm:grid-cols-2">
          {steps.map((step) => (
            <li className="flex items-center gap-2 text-xs font-semibold text-slate-700" key={step.key}>
              <span className={`grid h-5 w-5 place-items-center rounded-full text-[11px] font-black ${step.done ? 'bg-emerald-500 text-white' : 'bg-white text-slate-400 ring-1 ring-slate-300'}`}>{step.done ? '✓' : ''}</span>
              <span className={step.done ? 'text-slate-500 line-through' : ''}>{step.label}</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  )
}

export default VendorKycBanner
