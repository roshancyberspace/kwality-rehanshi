import { useCallback, useEffect, useState } from 'react'
import { buildFrontendUrl } from '../../config/urls'
import { vendorApi } from '../../services/vendorApi'
import { notify } from '../../utils/feedback'

const formatMoney = (value) => `Rs. ${Number(value || 0).toLocaleString('en-IN')}`
const formatDate = (value) => (value ? new Date(value).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '-')

const statusTone = {
  Registered: 'bg-slate-100 text-slate-700 ring-slate-200',
  'Pending Approval': 'bg-amber-50 text-amber-700 ring-amber-100',
  Credited: 'bg-emerald-50 text-emerald-700 ring-emerald-100',
  Rejected: 'bg-rose-50 text-rose-700 ring-rose-100',
}

const statusHint = {
  Registered: 'Bonus unlocks after their first successful booking',
  'Pending Approval': 'Bonus under admin review',
  Credited: 'Added to your wallet',
  Rejected: 'Not eligible',
}

function VendorReferralPanel({ onOpenWallet }) {
  const [summary, setSummary] = useState(null)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    try {
      setSummary(await vendorApi.referrals())
      setError('')
    } catch (requestError) {
      setError(requestError.message)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  if (error) {
    return <section className="mx-auto max-w-7xl px-4 py-6 lg:px-8"><p className="rounded-lg bg-rose-50 p-4 text-sm font-semibold text-rose-700">{error}</p></section>
  }

  if (!summary) {
    return <section className="mx-auto max-w-7xl px-4 py-6 lg:px-8"><p className="text-sm font-semibold text-slate-500">Loading referrals...</p></section>
  }

  const code = summary.referral_code
  const link = buildFrontendUrl(`become-service-provider?ref=${encodeURIComponent(code)}`)
  const shareText = `Join KwalityCare as a service partner and get jobs near you. Register with my referral code ${code}: ${link}`

  const copy = async (value, label) => {
    try {
      await navigator.clipboard.writeText(value)
      notify(`${label} copied`, { tone: 'success' })
    } catch {
      notify('Unable to copy. Please copy it manually.', { tone: 'error' })
    }
  }

  const share = async () => {
    if (navigator.share) {
      try {
        await navigator.share({ title: 'Join KwalityCare', text: shareText, url: link })
        return
      } catch {
        // Cancelled share falls through to WhatsApp.
      }
    }
    window.open(`https://wa.me/?text=${encodeURIComponent(shareText)}`, '_blank', 'noopener')
  }

  const stats = [
    ['Total referrals', summary.stats.total_referrals],
    ['Successful registrations', summary.stats.successful_registrations],
    ['Pending bonus', formatMoney(summary.stats.pending_bonus)],
    ['Credited to wallet', formatMoney(summary.stats.credited_amount)],
  ]

  return (
    <section className="mx-auto grid max-w-7xl gap-5 px-4 py-6 lg:px-8" id="vendor-referrals">
      <div className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
        <p className="text-xs font-black uppercase text-slate-400">Referral and bonus</p>
        <h2 className="mt-1 text-2xl font-semibold text-slate-900">Invite vendors, earn {formatMoney(summary.bonus_amount)} each</h2>
        <p className="mt-1 text-sm font-medium text-slate-500">
          Share your code with other professionals. When someone registers with it and completes their first successful booking, the bonus is added to your wallet.
        </p>
        {!summary.enabled && <p className="mt-3 rounded-md bg-amber-50 px-3 py-2 text-xs font-bold text-amber-800">The referral program is paused right now. New referrals will not earn a bonus until it is turned back on.</p>}

        <div className="mt-4 grid gap-3 md:grid-cols-[auto_1fr]">
          <div className="rounded-lg border-2 border-dashed border-[#67B529] bg-[#EEF9E8] px-5 py-3 text-center">
            <p className="text-[11px] font-black uppercase text-[#2F6412]">Your code</p>
            <p className="mt-1 font-mono text-2xl font-black tracking-widest text-slate-900">{code}</p>
          </div>
          <div className="grid gap-2">
            <p className="break-all rounded-md bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-600 ring-1 ring-slate-200">{link}</p>
            <div className="flex flex-wrap gap-2">
              <button className="rounded-md border border-slate-200 px-3 py-2 text-xs font-black text-slate-700 hover:bg-slate-50" onClick={() => copy(code, 'Code')} type="button">Copy code</button>
              <button className="rounded-md border border-slate-200 px-3 py-2 text-xs font-black text-slate-700 hover:bg-slate-50" onClick={() => copy(link, 'Link')} type="button">Copy link</button>
              <button className="rounded-md bg-[#67B529] px-3 py-2 text-xs font-black text-white hover:bg-[#5aa022]" onClick={share} type="button">Share invite</button>
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map(([label, value]) => (
          <div className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm" key={label}>
            <p className="text-xs font-black uppercase text-slate-400">{label}</p>
            <p className="mt-1 text-xl font-black text-slate-900">{value}</p>
          </div>
        ))}
      </div>

      <div className="rounded-lg border border-slate-200 bg-white shadow-sm">
        <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-3">
          <p className="text-sm font-black text-slate-900">Referral history</p>
          {onOpenWallet && summary.stats.credited_amount > 0 && (
            <button className="text-xs font-black text-[#2F6412] underline" onClick={onOpenWallet} type="button">Withdraw from wallet</button>
          )}
        </div>
        {summary.history.length === 0 ? (
          <p className="p-5 text-sm font-semibold text-slate-500">No referrals yet. Share your code to get started.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {summary.history.map((item) => (
              <li className="grid gap-1 px-5 py-3 sm:grid-cols-[1fr_auto] sm:items-center" key={item.id}>
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-slate-900">{item.referred_name || 'Vendor'}</p>
                  <p className="text-xs font-semibold text-slate-500">
                    Registered {formatDate(item.registered_at)} · KYC {item.kyc_status}
                    {item.first_booking_no ? ` · First booking ${item.first_booking_no}` : ''}
                  </p>
                  <p className="text-[11px] font-semibold text-slate-400">{statusHint[item.status]}</p>
                </div>
                <div className="flex items-center gap-2 sm:justify-end">
                  {item.bonus_amount > 0 && <span className="text-sm font-black text-slate-900">{formatMoney(item.bonus_amount)}</span>}
                  <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 ${statusTone[item.status] || statusTone.Registered}`}>{item.status}</span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}

export default VendorReferralPanel
