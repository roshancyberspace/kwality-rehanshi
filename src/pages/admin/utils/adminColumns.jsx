import { useState } from 'react'
import { ActionIconButton, RowActionsMenu, StatusBadge } from '../../../components/admin/AdminUI'
import { downloadInvoiceFile } from '../../../components/profile/OrderHistorySection'
import { buildBackendUrl } from '../../../config/urls'
import { resolvePartnerProfilePicturePath } from '../../../utils/partnerProfile'
import { formatDate, formatDateTime, formatValue } from './formatters'
import { withBuilderSummary } from '../../../utils/packageBuilder'

const activeBookingStatuses = [
  'Pending',
  'Pending Approval',
  'Accepted',
  'Professional Assigned',
  'Vendor Accepted',
  'On The Way',
  'On the way',
  'Reached - OTP Verified',
  'OTP verified',
  'Started',
  'In progress',
]

const formatDocuments = (documents) => {
  if (!Array.isArray(documents)) return ''
  const submitted = documents.filter((document) => document.path).length
  return `${submitted}/${documents.length} uploaded`
}

const formatPartnerServices = (row) => {
  const names = Array.isArray(row.service_names) && row.service_names.length
    ? row.service_names
    : Array.isArray(row.services)
      ? row.services
      : []
  return names.map((item) => String(item || '').trim()).filter(Boolean).join(', ')
}

const getBookingLocation = (row) => row.metadata?.service_location || row.metadata?.customer_location || row.metadata?.service_address?.location
const getVendorLocation = (row) => row.metadata?.vendor_location
const getMapUrl = (location) => location?.latitude && location?.longitude
  ? `https://www.google.com/maps?q=${location.latitude},${location.longitude}`
  : ''
const formatWorkPhotos = (row) => {
  const work = row.metadata?.work || {}
  const before = Array.isArray(work.before_photos) ? work.before_photos.length : 0
  const after = Array.isArray(work.after_photos) ? work.after_photos.length : 0
  const beforeVideos = Array.isArray(work.before_videos) ? work.before_videos.length : 0
  const afterVideos = Array.isArray(work.after_videos) ? work.after_videos.length : 0
  return `Before ${before}P/${beforeVideos}V / After ${after}P/${afterVideos}V`
}
const OVERDUE_AFTER_MS = 4 * 60 * 60 * 1000
const CLOSED_BOOKING_STATUS = /complete|cancel|reject|refund|fail|expired/i

// A booking is overdue once its slot is more than 4 hours past and it is still not closed.
const isBookingOverdue = (row) => {
  if (!row?.scheduled_at || CLOSED_BOOKING_STATUS.test(String(row.status || ''))) return false
  const slot = new Date(row.scheduled_at).getTime()
  return Number.isFinite(slot) && Date.now() - slot > OVERDUE_AFTER_MS
}

const formatBookingSchedule = (value) => {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return formatValue(value)

  return new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    hour: 'numeric',
    minute: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date)
}
const canCancelBooking = (row) => activeBookingStatuses.includes(row.status)
const canDownloadInvoice = (row) => !/cancel|reject/i.test(String(row?.status || ''))

const getPartnerMenuItems = (row, { canChangeUserPasswords, onApproveKyc, onChangeUserPassword, onPartnerAvailabilityChange, onPartnerStatusChange, onRejectKyc, onView }, config) => [
  { label: 'View details', onClick: () => onView(row) },
  canChangeUserPasswords && { label: 'Change password', onClick: () => onChangeUserPassword(config, row) },
  row.kyc_status !== 'Approved' && { label: 'Approve KYC', onClick: () => onApproveKyc(row), tone: 'success' },
  row.kyc_status !== 'Rejected' && { label: 'Reject KYC', onClick: () => onRejectKyc(row), tone: 'danger' },
  row.availability !== 'Available' && { label: 'Set Available', onClick: () => onPartnerAvailabilityChange(row, 'Available'), tone: 'success' },
  row.availability !== 'Busy' && { label: 'Set Busy', onClick: () => onPartnerAvailabilityChange(row, 'Busy') },
  row.availability !== 'Unavailable' && { label: 'Set Unavailable', onClick: () => onPartnerAvailabilityChange(row, 'Unavailable'), tone: 'danger' },
  row.status !== 'Active' && { label: 'Activate Partner', onClick: () => onPartnerStatusChange(row, 'Active'), tone: 'success' },
  row.status !== 'Inactive' && { label: 'Deactivate Partner', onClick: () => onPartnerStatusChange(row, 'Inactive'), tone: 'danger' },
].filter(Boolean)

const canShowPasswordAction = (endpoint) => ['/customers', '/partners'].includes(endpoint)
const isPaidRecord = (row) => ['paid', 'cash', 'success', 'successful', 'completed'].includes(String(row.payment_status || row.status || row.metadata?.payment_status || '').toLowerCase())
const recordToInvoiceOrder = (row) => ({
  ...row,
  amount: row.amount || row.gross || 0,
  bookingNo: row.booking_no || row.metadata?.booking_no || row.job_no,
  id: row.booking_no || row.metadata?.booking_no || row.job_no || row.id,
  items: (row.metadata?.items || []).map((item) => (typeof item === 'object' ? withBuilderSummary(item.name || item.service_name, item) : item)),
  metadata: row.metadata || {},
  payment: row.payment_method || row.payment_status || row.metadata?.payment || row.status,
  service: row.service_name || row.service,
})

const itemWithImageEndpoints = ['/categories', '/services', '/sub-services', '/service-packages', '/brands']

function TableThumbnail({ isPerson, name, src }) {
  const [hasError, setHasError] = useState(false)
  const url = buildBackendUrl(src || '')

  if (!url || hasError) {
    if (isPerson) {
      const parts = String(name || '').trim().split(/\s+/).filter(Boolean)
      const initials = parts.length >= 2
        ? (parts[0][0] + parts[1][0]).toUpperCase()
        : (parts[0]?.[0] || 'U').toUpperCase()
      return (
        <div className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-gradient-to-tr from-[#003F86] to-[#67B529] text-[10px] font-black text-white shadow-xs ring-2 ring-white">
          {initials}
        </div>
      )
    }
    return (
      <div className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-slate-50 text-slate-300 ring-1 ring-slate-200">
        <svg aria-hidden="true" className="h-4 w-4" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" viewBox="0 0 24 24">
          <path d="M4 5h16v14H4Z" />
          <path d="m7 16 4-4 3 3 2-2 3 3M8 9h.01" />
        </svg>
      </div>
    )
  }

  return (
    <img
      alt={name || 'Thumbnail'}
      className={`shrink-0 object-cover shadow-xs ring-1 ring-slate-200/80 transition duration-200 hover:scale-105 ${isPerson ? 'h-8 w-8 rounded-full' : 'h-10 w-10 rounded-lg bg-slate-50'}`}
      onError={() => setHasError(true)}
      src={url}
    />
  )
}

const formatRupees = (value) => `Rs. ${Math.abs(Number(value) || 0).toLocaleString('en-IN', { maximumFractionDigits: 2, minimumFractionDigits: 0 })}`

// Wallet Transactions table: short id, whose wallet, coloured credit / debit.
const walletTransactionCells = {
  transaction_no: (row) => {
    const full = String(row.transaction_no || '')
    const short = full.length > 12 ? `WTX-${full.split('-').pop()}` : full
    return <span className="whitespace-nowrap font-mono text-xs font-semibold text-slate-700" title={full}>{short || '-'}</span>
  },
  wallet_type: (row) => {
    const isVendor = row.wallet_type === 'Vendor'
    return (
      <div className="grid gap-0.5 leading-tight">
        <span className="whitespace-nowrap text-sm font-bold text-slate-800">
          {row.holder_name || (isVendor ? `Vendor #${row.partner_id || '-'}` : `Customer #${row.customer_profile_id || '-'}`)}
        </span>
        <span className={`w-fit rounded px-1.5 text-[10px] font-bold uppercase tracking-wide ${isVendor ? 'bg-sky-50 text-sky-700' : 'bg-violet-50 text-violet-700'}`}>
          {isVendor ? 'Vendor' : 'Customer'}
        </span>
      </div>
    )
  },
  direction: (row) => {
    const isCredit = row.direction === 'Credit'
    return (
      <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-bold ring-1 ring-inset ${isCredit ? 'bg-emerald-50 text-emerald-700 ring-emerald-200' : 'bg-rose-50 text-rose-700 ring-rose-200'}`}>
        <span aria-hidden="true">{isCredit ? '↑' : '↓'}</span>
        {isCredit ? 'Credit' : 'Debit'}
      </span>
    )
  },
  amount: (row) => {
    const isCredit = row.direction === 'Credit'
    return (
      <span className={`whitespace-nowrap font-bold ${isCredit ? 'text-emerald-700' : 'text-rose-700'}`}>
        {isCredit ? '+ ' : '− '}{formatRupees(row.amount)}
      </span>
    )
  },
  balance_after: (row) => (
    <span className={`whitespace-nowrap font-semibold ${Number(row.balance_after) < 0 ? 'text-rose-700' : 'text-slate-700'}`}>
      {Number(row.balance_after) < 0 ? '− ' : ''}{formatRupees(row.balance_after)}
    </span>
  ),
  booking_no: (row) => <span className="whitespace-nowrap text-sm text-slate-700">{row.booking_no || '—'}</span>,
  type: (row) => <span className="whitespace-nowrap text-sm text-slate-700">{row.type || '-'}</span>,
}

export const makeColumns = (config, { actionLoadingId, appSettings = {}, canChangeUserPasswords, onApproveKyc, onBookingCancel, onBookingDetails, onChangeUserPassword, onCustomerDetails, onDelete, onEdit, onPartnerAvailabilityChange, onPartnerStatusChange, onPayoutPaypal, onReferralAction, onRejectKyc, onView, onViewMetadata, onViewNotificationReport, onViewPermissions }) => [
  ...config.columns.map(([key, label, className]) => ({
    key,
    label,
    className,
    render: (row) => config.endpoint === '/wallet-transactions' && walletTransactionCells[key]
      ? walletTransactionCells[key](row)
      : key.includes('status') || key === 'availability' || key === 'kyc_status' || key === 'settlement'
      ? <StatusBadge>{formatValue(row[key])}</StatusBadge>
      : config.endpoint === '/payments' && key === 'paid_at'
        ? <span className="whitespace-nowrap">{formatDateTime(row.paid_at || row.created_at)}</span>
      : (config.endpoint === '/bookings' && key === 'booking_no') || (config.endpoint === '/vendor-jobs' && key === 'job_no')
        ? (
          <button className="grid gap-0 text-left font-black leading-tight text-slate-800 underline-offset-2 hover:text-[#67B529] hover:underline" onClick={() => onBookingDetails(row)} type="button">
            <span>{formatValue(row[key]) || `#${row.id}`}</span>
            {config.endpoint === '/bookings' && row.scheduled_at && (
              <span className="whitespace-nowrap text-[11px] font-bold text-slate-500">{formatBookingSchedule(row.scheduled_at)}</span>
            )}
            {config.endpoint === '/bookings' && isBookingOverdue(row) && (
              <span className="mt-0.5 w-fit rounded-full bg-red-100 px-1.5 py-px text-[10px] font-black uppercase leading-4 text-red-700 ring-1 ring-red-200 no-underline">Overdue</span>
            )}
          </button>
        )
      : config.endpoint === '/bookings' && key === 'payment_amount'
        ? (
          <div className="grid justify-items-start gap-1 leading-tight">
            <StatusBadge>{formatValue(row.payment_status)}</StatusBadge>
            <span className="whitespace-nowrap text-sm font-bold text-slate-800">Rs. {Number(row.amount || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}</span>
            {Number(row.tip_amount || row.metadata?.tip_amount || 0) > 0 ? (
              <span className="w-fit rounded bg-[#F3EAFF] px-1.5 py-0.5 text-[10px] font-bold text-[#6338E0]">
                Tip: Rs. {formatValue(row.tip_amount || row.metadata?.tip_amount)}
              </span>
            ) : null}
          </div>
        )
      : config.endpoint === '/bookings' && key === 'scheduled_at'
        ? <span className="whitespace-nowrap">{formatBookingSchedule(row[key])}</span>
      : config.endpoint === '/bookings' && key === 'customer_name'
        ? (
          <button className="grid gap-0 text-left font-black leading-tight text-[#67B529] underline-offset-2 hover:underline disabled:cursor-default disabled:text-slate-800 disabled:hover:no-underline" disabled={!row.metadata?.customer_id} onClick={() => onCustomerDetails({ id: row.metadata.customer_id })} type="button">
            <span className="truncate">{formatValue(row[key]) || `Customer #${row.metadata?.customer_id || row.id}`}</span>
            {(row.customer_phone || row.metadata?.customer_phone || row.metadata?.phone) && (
              <span className="truncate text-[11px] font-bold text-slate-500">{row.customer_phone || row.metadata?.customer_phone || row.metadata?.phone}</span>
            )}
          </button>
        )
      : config.endpoint === '/bookings' && key === 'professional_name'
        ? (
          <span className={`truncate text-sm ${row.professional_name ? 'font-semibold text-slate-700' : 'font-medium text-slate-400'}`}>
            {formatValue(row.professional_name) || '—'}
          </span>
        )
      : config.endpoint === '/bookings' && key === 'service_name'
        ? (
          <span className="line-clamp-2 text-sm font-semibold leading-snug text-slate-700">{formatValue(row.service_name)}</span>
        )
      : itemWithImageEndpoints.includes(config.endpoint) && key === 'name'
        ? (
          <div className="flex items-center gap-3">
            <TableThumbnail name={formatValue(row[key])} src={row.image || row.logo || row.icon || row.metadata?.image || row.metadata?.logo || ''} />
            <span className="font-bold text-slate-800">{formatValue(row[key]) || 'Untitled'}</span>
          </div>
        )
      : config.endpoint === '/rate-items' && key === 'name'
        ? (
          <div className="grid gap-0.5 leading-tight">
            <span className="font-bold text-slate-800">{formatValue(row.name) || 'Untitled'}</span>
            {row.heading && <span className="text-[11px] font-semibold text-slate-500">{formatValue(row.heading)}</span>}
          </div>
        )
      : config.endpoint === '/rate-items' && key === 'service_name'
        ? (
          <div className="grid gap-0.5 leading-tight">
            <span className="text-sm font-semibold text-slate-700">{row.service?.name || row.service_name || 'Unknown'}</span>
            {(row.sub_service_name || row.sub_service?.name || row.subService?.name) && (
              <span className="text-[11px] font-semibold text-slate-500">{row.sub_service_name || row.sub_service?.name || row.subService?.name}</span>
            )}
          </div>
        )
      : config.endpoint === '/rate-items' && key === 'price'
        ? (
          <div className="grid gap-0.5 leading-tight">
            <span className="text-sm font-normal text-slate-700">Rs. {formatValue(row.price) || '0'}</span>
            {Number(row.labour_charge || 0) > 0 && (
              <span className="text-[11px] font-semibold text-slate-500">Labour: Rs. {formatValue(row.labour_charge)}</span>
            )}
          </div>
        )
      : config.endpoint === '/customers' && key === 'name'
        ? (
          <div className="flex items-center gap-3">
            <TableThumbnail isPerson name={formatValue(row[key])} src={row.profile_picture || row.metadata?.profile_picture || row.metadata?.avatar_url || row.avatar_url || row.image || ''} />
            <button className="text-left font-black text-[#67B529] underline-offset-2 hover:underline" onClick={() => onCustomerDetails(row)} type="button">
              {formatValue(row[key]) || `Customer #${row.id}`}
            </button>
          </div>
        )
      : config.endpoint === '/partners' && key === 'name'
        ? (
          <div className="flex min-w-0 items-center gap-2">
            <TableThumbnail isPerson name={formatValue(row[key]) || row.business_name} src={resolvePartnerProfilePicturePath(row)} />
            <button className="min-w-0 truncate text-left text-sm font-black text-[#67B529] underline-offset-2 hover:underline" onClick={() => onView(row)} type="button">
              {formatValue(row[key]) || `Partner #${row.id}`}
            </button>
          </div>
        )
      : config.endpoint === '/partners' && key === 'phone'
        ? <span className="block truncate text-sm font-semibold text-slate-700">{formatValue(row.phone) || '—'}</span>
      : config.endpoint === '/partners' && key === 'services'
        ? (
          <span className="line-clamp-2 text-xs font-semibold leading-snug text-slate-600" title={formatPartnerServices(row)}>
            {formatPartnerServices(row) || '—'}
          </span>
        )
      : config.endpoint === '/partners' && key === 'area'
        ? (
          <span className="line-clamp-2 text-xs font-semibold leading-snug text-slate-600">
            {[row.area, row.city, row.pincode].filter(Boolean).join(', ') || '—'}
          </span>
        )
      : key === 'customer_name' && row.metadata?.customer_id
        ? (
          <button className="text-left font-black text-[#67B529] underline-offset-2 hover:underline" onClick={() => onCustomerDetails({ id: row.metadata.customer_id })} type="button">
            {formatValue(row[key]) || `Customer #${row.metadata.customer_id}`}
          </button>
        )
      : key === 'documents'
        ? formatDocuments(row[key])
      : key === 'booking_location'
        ? (
          getMapUrl(getBookingLocation(row))
            ? <a className="text-xs font-black text-[#67B529] underline" href={getMapUrl(getBookingLocation(row))} rel="noreferrer" target="_blank">Open map</a>
            : <span className="text-xs font-semibold text-slate-400">GPS pending</span>
        )
      : key === 'vendor_location'
        ? (
          getMapUrl(getVendorLocation(row))
            ? <a className="text-xs font-black text-sky-700 underline" href={getMapUrl(getVendorLocation(row))} rel="noreferrer" target="_blank">Track live</a>
            : <span className="text-xs font-semibold text-slate-400">GPS pending</span>
        )
      : key === 'work_photos'
        ? <span className="text-xs font-black text-slate-600">{formatWorkPhotos(row)}</span>
      : key === 'expires_at'
        ? <span className="whitespace-nowrap">{formatDate(row[key])}</span>
      : key === 'sent_at'
        ? <span className="whitespace-nowrap text-xs font-semibold text-slate-600">{formatDateTime(row[key])}</span>
      : config.endpoint === '/notifications' && key === 'targeted_count'
        ? (
          <span className="inline-flex min-w-8 items-center justify-center rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-bold text-slate-800">
            {row.targeted_count ?? 0}
          </span>
        )
      : config.endpoint === '/notifications' && key === 'sent_count'
        ? (
          <span className="inline-flex min-w-8 items-center justify-center rounded-full bg-[#EEF9E8] px-2.5 py-0.5 text-xs font-bold text-[#2E7D32]">
            {row.sent_count ?? 0}
          </span>
        )
      : config.endpoint === '/notifications' && key === 'failed_count'
        ? (
          <span className="inline-flex min-w-8 items-center justify-center rounded-full bg-rose-50 px-2.5 py-0.5 text-xs font-bold text-rose-700">
            {row.failed_count ?? 0}
          </span>
        )
      : config.endpoint === '/notifications' && key === 'channel'
        ? (
          <span className="inline-flex items-center justify-center rounded-md bg-white border border-slate-200 px-2 py-0.5 text-xs font-bold text-slate-700 shadow-2xs">
            {formatValue(row.channel)}
          </span>
        )
      : config.endpoint === '/notifications' && key === 'screen'
        ? (
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-700">
            {row.screen || 'Home'}
            {row.action_type && row.action_type !== 'general' && (
              <span className="text-[10.5px] font-medium text-slate-400">({row.action_type})</span>
            )}
          </span>
        )
      : config.endpoint === '/coupons' && key === 'applies_to'
        ? (
          <StatusBadge>
            {{
              all: 'All',
              category: 'Category',
              service: 'Service',
              package: 'Package',
            }[String(row[key] || 'all').toLowerCase()] || formatValue(row[key] || 'All')}
          </StatusBadge>
        )
      : config.endpoint === '/coupons' && key === 'scope_summary'
        ? <span className="text-sm font-semibold text-slate-600">{formatValue(row.scope_summary || 'All services')}</span>
      : key === 'is_required' || key === 'is_video'
        ? <StatusBadge>{row[key] === true || row[key] === 1 || row[key] === '1' || row[key] === 'Yes' ? 'Yes' : 'No'}</StatusBadge>
      : key === 'sub_service_name'
        ? formatValue(row.sub_service_name || row.sub_service?.name || row.subService?.name)
      : key === 'service_name' && config.endpoint === '/service-packages'
        ? formatValue(row.service_name || row.service?.name)
      : formatValue(row[key]),
  })),
  {
    key: 'actions',
    label: config.endpoint === '/payments' ? 'Action' : 'Actions',
    className: `${config.actionsWidth || 'min-w-[160px] whitespace-nowrap'} text-center`,
    render: (row) => {
      const menuItems = config.endpoint === '/partners'
        ? getPartnerMenuItems(row, { canChangeUserPasswords, onApproveKyc, onChangeUserPassword, onPartnerAvailabilityChange, onPartnerStatusChange, onRejectKyc, onView }, config)
        : []

      return (
        <div className={`flex flex-nowrap items-center justify-center ${['/bookings', '/vendor-wallets', '/customer-wallets', '/payments', '/payouts', '/wallet-transactions', '/booking-ledgers', '/partners'].includes(config.endpoint) ? 'gap-0.5' : 'min-w-28 gap-2'}`}>
          {config.endpoint === '/admin-users' && (
            <ActionIconButton isLoading={actionLoadingId === 'action'} label="View permissions" onClick={() => onViewPermissions(row)}>
              <svg aria-hidden="true" className="h-4 w-4" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.2" viewBox="0 0 24 24">
                <path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6Z" />
                <path d="M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z" />
              </svg>
            </ActionIconButton>
          )}
          {config.endpoint === '/notifications' && (
            <ActionIconButton isLoading={actionLoadingId === 'action'} label="View send report" onClick={() => onViewNotificationReport?.(row)}>
              <svg aria-hidden="true" className="h-4 w-4" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.2" viewBox="0 0 24 24">
                <path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6Z" />
                <path d="M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z" />
              </svg>
            </ActionIconButton>
          )}
          {config.endpoint === '/app-content' && (
            <ActionIconButton isLoading={actionLoadingId === 'action'} label="Edit metadata" onClick={() => onViewMetadata(row)}>
              <svg aria-hidden="true" className="h-4 w-4 text-[#67B529]" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.2" viewBox="0 0 24 24">
                <path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6Z" />
                <path d="M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z" />
              </svg>
            </ActionIconButton>
          )}
          {canChangeUserPasswords && canShowPasswordAction(config.endpoint) && config.endpoint !== '/partners' && (
            <ActionIconButton isLoading={actionLoadingId === 'action'} label="Change password" onClick={() => onChangeUserPassword(config, row)}>
              <svg aria-hidden="true" className="h-4 w-4" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.2" viewBox="0 0 24 24">
                <rect width="16" height="11" x="4" y="11" rx="2" ry="2" />
                <path d="M7 11V7a5 5 0 0 1 10 0v4" />
              </svg>
            </ActionIconButton>
          )}
          {['/bookings', '/vendor-jobs'].includes(config.endpoint) && isPaidRecord(row) && canDownloadInvoice(row) && (
            <ActionIconButton isLoading={actionLoadingId === 'action'} label="Download invoice" onClick={() => downloadInvoiceFile(row.id)}>
              <svg aria-hidden="true" className="h-4 w-4" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.2" viewBox="0 0 24 24">
                <path d="M12 3v12" />
                <path d="m7 10 5 5 5-5" />
                <path d="M5 21h14" />
              </svg>
            </ActionIconButton>
          )}
          {config.endpoint === '/vendor-referrals' && ['Pending Approval', 'Flagged'].includes(row.status) && row.qualified_at && (
            <ActionIconButton isLoading={actionLoadingId === 'action'} label="Approve & credit bonus" onClick={() => onReferralAction(row, 'approve')}>
              <svg aria-hidden="true" className="h-4 w-4 text-[#67B529]" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.2" viewBox="0 0 24 24">
                <path d="m5 13 4 4L19 7" />
              </svg>
            </ActionIconButton>
          )}
          {config.endpoint === '/vendor-referrals' && row.status !== 'Rejected' && (
            <ActionIconButton isLoading={actionLoadingId === 'action'} label="Adjust bonus" onClick={() => onReferralAction(row, 'adjust')}>
              <svg aria-hidden="true" className="h-4 w-4" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.2" viewBox="0 0 24 24">
                <path d="M12 20h9" />
                <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
              </svg>
            </ActionIconButton>
          )}
          {config.endpoint === '/vendor-referrals' && row.status !== 'Rejected' && (
            <ActionIconButton isLoading={actionLoadingId === 'action'} label="Reject referral" onClick={() => onReferralAction(row, 'reject')} tone="danger">
              <svg aria-hidden="true" className="h-4 w-4" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.2" viewBox="0 0 24 24">
                <path d="M18 6 6 18" />
                <path d="m6 6 12 12" />
              </svg>
            </ActionIconButton>
          )}
          {config.endpoint === '/payouts' && row.metadata?.paypal && row.status !== 'Paid' && (
            <ActionIconButton isLoading={actionLoadingId === 'action'} label={row.paypal_error ? `Retry PayPal (${row.paypal_error})` : 'Retry PayPal payout'} onClick={() => onPayoutPaypal(row, 'retry')}>
              <svg aria-hidden="true" className="h-4 w-4" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.2" viewBox="0 0 24 24">
                <path d="M21 12a9 9 0 1 1-3-6.7L21 8" />
                <path d="M21 3v5h-5" />
              </svg>
            </ActionIconButton>
          )}
          {config.endpoint === '/payouts' && row.metadata?.paypal?.batch_id && row.status !== 'Paid' && (
            <ActionIconButton isLoading={actionLoadingId === 'action'} label="Check PayPal status" onClick={() => onPayoutPaypal(row, 'refresh')}>
              <svg aria-hidden="true" className="h-4 w-4" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.2" viewBox="0 0 24 24">
                <circle cx="12" cy="12" r="9" />
                <path d="M12 7v5l3 2" />
              </svg>
            </ActionIconButton>
          )}
          {config.endpoint === '/bookings' && canCancelBooking(row) && (
            <ActionIconButton isLoading={actionLoadingId === 'action'} label="Cancel booking" onClick={() => onBookingCancel(row)} tone="danger">
              <svg aria-hidden="true" className="h-4 w-4" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.2" viewBox="0 0 24 24">
                <path d="M18 6 6 18" />
                <path d="m6 6 12 12" />
              </svg>
            </ActionIconButton>
          )}
          {!config.readOnly && (
            <>
              <ActionIconButton isLoading={actionLoadingId === 'action'} label="Edit" onClick={() => onEdit(row)}>
                <svg aria-hidden="true" className="h-4 w-4" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.2" viewBox="0 0 24 24">
                  <path d="M12 20h9" />
                  <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
                </svg>
              </ActionIconButton>
              <ActionIconButton isLoading={actionLoadingId === 'action'} label="Delete" onClick={() => onDelete(row)} tone="danger">
                <svg aria-hidden="true" className="h-4 w-4" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.2" viewBox="0 0 24 24">
                  <path d="M3 6h18" />
                  <path d="M8 6V4h8v2" />
                  <path d="M19 6 18 20H6L5 6" />
                  <path d="M10 11v5M14 11v5" />
                </svg>
              </ActionIconButton>
            </>
          )}
          <RowActionsMenu items={menuItems} />
        </div>
      )
    },
  },
]
