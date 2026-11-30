import { useEffect, useMemo, useState } from 'react'
import { StatusBadge } from '../../components/admin/AdminUI'
import { ShimmerBlock } from '../../components/common/Shimmer'
import { buildBackendUrl } from '../../config/urls'
import { adminApi } from '../../services/adminApi'
import { notify } from '../../utils/feedback'
import AdminLayout from './components/AdminLayout'
import { formatValue } from './utils/formatters'

const money = (value) => `Rs. ${Number(value || 0).toLocaleString('en-IN')}`
const dateTime = (value) => {
  if (!value) return '-'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return formatValue(value)
  return date.toLocaleString('en-IN', {
    day: '2-digit',
    hour: '2-digit',
    hour12: true,
    minute: '2-digit',
    month: 'short',
    year: 'numeric',
  })
}
const shortDate = (value) => {
  if (!value) return '-'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return formatValue(value)
  return date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
}

const iconPaths = {
  bookings: 'M8 7V3m8 4V3M4 11h16M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Z',
  active: 'M12 8v4l3 2m6-2a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z',
  completed: 'M9 12.5l2 2 4-4.5M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z',
  cancelled: 'M15 9l-6 6m0-6 6 6m6-3a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z',
  spent: 'M3 7h18v10H3V7Zm9 2.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5ZM6 10v4m12-4v4',
  wallet: 'M3 7a2 2 0 0 1 2-2h12v4M3 7v10a2 2 0 0 0 2 2h14V9H5a2 2 0 0 1-2-2Zm13 6h.01',
  phone: 'M5 4h3l2 5-2.5 1.5a11 11 0 0 0 6 6L15 14l5 2v3a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2Z',
  chat: 'M4 20l1.3-3.9A8 8 0 1 1 8 19.3L4 20Z',
  copy: 'M9 9h10v10H9V9Zm-4 6H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1',
  mail: 'M4 6h16v12H4V6Zm0 0 8 7 8-7',
  back: 'M15 18l-6-6 6-6',
  pin: 'M12 21s-7-5.5-7-11a7 7 0 1 1 14 0c0 5.5-7 11-7 11Zm0-8.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7 8a7 7 0 0 1 14 0',
  card: 'M3 6h18v12H3V6Zm0 4h18',
  empty: 'M4 7l8-4 8 4-8 4-8-4Zm0 0v10l8 4m-8-14 8 4m0 10 8-4V7m-8 14V11',
}

function Icon({ name, className = 'h-5 w-5' }) {
  return (
    <svg aria-hidden="true" className={className} fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" viewBox="0 0 24 24">
      <path d={iconPaths[name]} />
    </svg>
  )
}

const customerTabs = [
  { key: 'overview', label: 'Overview', icon: 'user' },
  { key: 'bookings', label: 'Bookings', icon: 'bookings' },
  { key: 'payments', label: 'Payments', icon: 'card' },
  { key: 'wallet', label: 'Wallet', icon: 'wallet' },
  { key: 'addresses', label: 'Addresses', icon: 'pin' },
]

const accents = {
  blue: { icon: 'bg-[#E8F0FA] text-[#003F86]', bar: 'from-[#003F86] to-[#2F6DB5]' },
  amber: { icon: 'bg-amber-50 text-amber-600', bar: 'from-amber-400 to-amber-500' },
  green: { icon: 'bg-[#EEF9E8] text-[#67B529]', bar: 'from-[#67B529] to-[#8FD14F]' },
  rose: { icon: 'bg-rose-50 text-rose-600', bar: 'from-rose-400 to-rose-500' },
  violet: { icon: 'bg-violet-50 text-violet-600', bar: 'from-violet-500 to-violet-400' },
  teal: { icon: 'bg-teal-50 text-teal-600', bar: 'from-teal-500 to-teal-400' },
}

function MetricCard({ label, value, helper, icon, accent = 'blue' }) {
  const tone = accents[accent]
  return (
    <article className="group relative overflow-hidden rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition duration-200 hover:-translate-y-0.5 hover:shadow-[0_10px_24px_rgba(15,23,42,0.08)]">
      <span className={`absolute inset-x-0 top-0 h-1 bg-gradient-to-r ${tone.bar}`} />
      <div className="flex items-start justify-between gap-3">
        <p className="min-w-0 pt-1 text-[11px] font-black uppercase leading-tight tracking-wide text-slate-400">{label}</p>
        {icon ? (
          <span className={`hidden h-9 w-9 shrink-0 place-items-center rounded-xl sm:grid ${tone.icon}`}>
            <Icon className="h-[18px] w-[18px]" name={icon} />
          </span>
        ) : null}
      </div>
      <p className="mt-1 truncate text-2xl font-black text-slate-900">{value}</p>
      {helper ? <p className="mt-1 truncate text-[11px] font-semibold text-slate-500">{helper}</p> : null}
    </article>
  )
}

function EmptyState({ label, hint }) {
  return (
    <div className="grid min-h-44 place-items-center rounded-2xl border border-dashed border-slate-300 bg-gradient-to-b from-slate-50 to-white p-6 text-center">
      <div>
        <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-white text-slate-400 shadow-sm ring-1 ring-slate-200">
          <Icon className="h-6 w-6" name="empty" />
        </span>
        <p className="mt-3 text-sm font-black text-slate-600">{label}</p>
        {hint ? <p className="mt-1 text-xs font-semibold text-slate-400">{hint}</p> : null}
      </div>
    </div>
  )
}

function SectionTitle({ children, action }) {
  return (
    <div className="mb-3 flex items-center justify-between gap-3">
      <h3 className="flex items-center gap-2 text-sm font-black text-slate-800">
        <span className="h-4 w-1 rounded-full bg-[#67B529]" />
        {children}
      </h3>
      {action}
    </div>
  )
}

function DetailGrid({ rows }) {
  return (
    <dl className="grid gap-px overflow-hidden rounded-2xl border border-slate-200 bg-slate-200 sm:grid-cols-2">
      {rows.map(([label, value]) => (
        <div className="min-w-0 bg-white p-4 transition hover:bg-slate-50/70" key={label}>
          <dt className="text-[11px] font-black uppercase tracking-wide text-slate-400">{label}</dt>
          <dd className="mt-1 break-words text-sm font-bold text-slate-800">
            {label === 'Status' && value ? <StatusBadge>{value}</StatusBadge> : (value || '-')}
          </dd>
        </div>
      ))}
    </dl>
  )
}

function BookingCard({ booking }) {
  return (
    <article className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-[#67B529]/40 hover:shadow-md">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <p className="text-[11px] font-black uppercase tracking-wide text-[#003F86]">{booking.booking_no || `#${booking.id}`}</p>
          <h3 className="mt-1 text-sm font-black text-slate-900">{booking.service_name}</h3>
          <p className="mt-1 flex items-center gap-1.5 text-xs font-semibold text-slate-500">
            <Icon className="h-3.5 w-3.5" name="bookings" />
            {dateTime(booking.scheduled_at)}
          </p>
        </div>
        <StatusBadge>{booking.status || 'Pending'}</StatusBadge>
      </div>
      <div className="mt-3 flex items-end justify-between gap-3 border-t border-slate-100 pt-3">
        <p className="flex min-w-0 items-start gap-1.5 text-xs font-semibold text-slate-600">
          <Icon className="mt-0.5 h-3.5 w-3.5 shrink-0" name="pin" />
          <span className="line-clamp-2">{booking.address || 'Address not added'}</span>
        </p>
        <p className="shrink-0 text-sm font-black text-slate-900">{money(booking.amount)}</p>
      </div>
    </article>
  )
}

function DataTable({ heads, minWidth, children }) {
  return (
    <div className="overflow-x-auto rounded-2xl border border-slate-200">
      <table className="w-full text-left text-sm" style={{ minWidth }}>
        <thead>
          <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-black uppercase tracking-wide text-slate-500">
            {heads.map((head) => (
              <th className="px-4 py-3" key={head}>{head}</th>
            ))}
          </tr>
        </thead>
        <tbody className="[&>tr:hover]:bg-slate-50/70 [&>tr:last-child]:border-b-0">{children}</tbody>
      </table>
    </div>
  )
}

function QuickAction({ href, onClick, icon, label, tone = 'light' }) {
  const className = `inline-flex h-9 items-center gap-2 rounded-xl px-3 text-xs font-black transition ${
    tone === 'primary'
      ? 'bg-[#67B529] text-white shadow-sm shadow-[#67B529]/30 hover:bg-[#5AA021]'
      : 'bg-white/10 text-white ring-1 ring-inset ring-white/25 hover:bg-white/20'
  }`
  if (href) {
    return (
      <a className={className} href={href} rel="noreferrer" target={href.startsWith('http') ? '_blank' : undefined}>
        <Icon className="h-4 w-4" name={icon} />
        {label}
      </a>
    )
  }
  return (
    <button className={className} onClick={onClick} type="button">
      <Icon className="h-4 w-4" name={icon} />
      <span className="text-xs font-black">{label}</span>
    </button>
  )
}

function CustomerDetailsPage({ adminProfile, customerId, onBackAdmin, onBackHome, onLogout, onTabChange }) {
  const [overview, setOverview] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [activeTab, setActiveTab] = useState('overview')
  const [globalSearch, setGlobalSearch] = useState('')

  const customer = overview?.customer || {}
  const stats = overview?.stats || {}
  const bookings = overview?.bookings || []
  const payments = overview?.payments || []
  const transactions = overview?.transactions || []
  const addresses = overview?.saved_addresses || []
  const wallet = overview?.wallet || null
  const customerProfilePicture = buildBackendUrl(customer?.metadata?.profile_picture || customer?.metadata?.avatar_url || '')
  const phoneDigits = String(customer.phone || '').replace(/\D/g, '')
  const whatsappNumber = phoneDigits.length === 10 ? `91${phoneDigits}` : phoneDigits

  const activeBookings = useMemo(
    () => bookings.filter((booking) => !['Completed', 'Cancelled', 'Canceled', 'Rejected', 'Refunded'].includes(booking.status)),
    [bookings],
  )

  const tabCounts = {
    overview: null,
    bookings: bookings.length,
    payments: payments.length,
    wallet: transactions.length,
    addresses: addresses.length,
  }

  useEffect(() => {
    let ignore = false
    setLoading(true)
    setError('')
    setActiveTab('overview')

    adminApi.customerOverview(customerId)
      .then((data) => {
        if (!ignore) setOverview(data)
      })
      .catch((requestError) => {
        if (!ignore) setError(requestError.message)
      })
      .finally(() => {
        if (!ignore) setLoading(false)
      })

    return () => {
      ignore = true
    }
  }, [customerId])

  const copyPhone = async () => {
    try {
      await navigator.clipboard.writeText(customer.phone)
      notify('Phone number copied.', { tone: 'success' })
    } catch {
      notify('Unable to copy phone number.', { tone: 'error' })
    }
  }

  const renderTabContent = () => {
    if (activeTab === 'overview') {
      return (
        <div className="grid gap-6 lg:grid-cols-[0.95fr_1.05fr]">
          <div>
            <SectionTitle>Personal details</SectionTitle>
            <DetailGrid
              rows={[
                ['Name', customer.name],
                ['Phone', customer.phone],
                ['Email', customer.email],
                ['Status', customer.status],
                ['Address', customer.address],
                ['Last booking', dateTime(customer.last_booking_at)],
                ['Joined', dateTime(customer.created_at)],
                ['Customer ID', customer.id ? `#${customer.id}` : '-'],
              ]}
            />
          </div>
          <div>
            <SectionTitle
              action={(
                <button
                  className="rounded-lg px-2 py-1 text-xs font-black text-[#67B529] transition hover:bg-[#EEF9E8]"
                  onClick={() => setActiveTab('bookings')}
                  type="button"
                >
                  <span className="text-xs font-black">View all →</span>
                </button>
              )}
            >
              Active bookings
            </SectionTitle>
            {activeBookings.length ? (
              <div className="grid gap-3">
                {activeBookings.slice(0, 4).map((booking) => (
                  <BookingCard booking={booking} key={booking.id} />
                ))}
              </div>
            ) : (
              <EmptyState hint="New bookings from this customer will show up here." label="No active bookings for this customer." />
            )}
          </div>
        </div>
      )
    }

    if (activeTab === 'bookings') {
      return (
        <div className="grid gap-6">
          <div>
            <SectionTitle>Active ({activeBookings.length})</SectionTitle>
            {activeBookings.length ? (
              <div className="grid gap-3 md:grid-cols-2">
                {activeBookings.map((booking) => (
                  <BookingCard booking={booking} key={booking.id} />
                ))}
              </div>
            ) : (
              <EmptyState label="No active bookings for this customer." />
            )}
          </div>

          <div>
            <SectionTitle>All bookings ({bookings.length})</SectionTitle>
            {bookings.length ? (
              <DataTable heads={['S.No.', 'Booking', 'Service', 'Schedule', 'Status', 'Payment', 'Amount']} minWidth={860}>
                {bookings.map((booking, index) => (
                  <tr className="border-b border-slate-100" key={booking.id}>
                    <td className="px-4 py-3 font-extrabold text-slate-400">{index + 1}</td>
                    <td className="px-4 py-3 font-black text-[#003F86]">{booking.booking_no || `#${booking.id}`}</td>
                    <td className="px-4 py-3 font-semibold">{booking.service_name}</td>
                    <td className="px-4 py-3 font-semibold text-slate-600">{dateTime(booking.scheduled_at)}</td>
                    <td className="px-4 py-3"><StatusBadge>{booking.status || 'Pending'}</StatusBadge></td>
                    <td className="px-4 py-3 font-semibold">{booking.payment_status || '-'} / {booking.payment_method || '-'}</td>
                    <td className="px-4 py-3 font-black">{money(booking.amount)}</td>
                  </tr>
                ))}
              </DataTable>
            ) : (
              <EmptyState label="No bookings found for this customer." />
            )}
          </div>
        </div>
      )
    }

    if (activeTab === 'payments') {
      return payments.length ? (
        <DataTable heads={['S.No.', 'Payment ID', 'Date & Time', 'Method', 'Status', 'Amount']} minWidth={720}>
          {payments.map((payment, index) => (
            <tr className="border-b border-slate-100" key={payment.id}>
              <td className="px-4 py-3 font-extrabold text-slate-400">{index + 1}</td>
              <td className="px-4 py-3 font-black text-[#003F86]">{payment.payment_no || `Payment #${payment.id}`}</td>
              <td className="px-4 py-3 font-semibold text-slate-600">{dateTime(payment.paid_at)}</td>
              <td className="px-4 py-3 font-semibold">{payment.method || '-'}</td>
              <td className="px-4 py-3"><StatusBadge>{payment.status || 'Pending'}</StatusBadge></td>
              <td className="px-4 py-3 font-black">{money(payment.amount)}</td>
            </tr>
          ))}
        </DataTable>
      ) : (
        <EmptyState hint="Payments made against bookings will appear here." label="No payment records found." />
      )
    }

    if (activeTab === 'wallet') {
      return (
        <div className="grid gap-6">
          <div className="grid gap-3 sm:grid-cols-3">
            <MetricCard accent="teal" helper={wallet?.status || 'No wallet record'} icon="wallet" label="Wallet balance" value={money(wallet?.balance)} />
            <MetricCard accent="blue" helper="Credit + debit history" icon="card" label="Transactions" value={transactions.length} />
            <MetricCard accent="green" helper="Successful payments" icon="spent" label="Paid amount" value={money(stats.paid_amount)} />
          </div>
          {transactions.length ? (
            <DataTable heads={['S.No.', 'Transaction', 'Booking', 'Direction', 'Amount', 'Balance after']} minWidth={780}>
              {transactions.map((transaction, index) => (
                <tr className="border-b border-slate-100" key={transaction.id}>
                  <td className="px-4 py-3 font-extrabold text-slate-400">{index + 1}</td>
                  <td className="px-4 py-3 font-black">{transaction.transaction_no || transaction.type || `#${transaction.id}`}</td>
                  <td className="px-4 py-3 font-semibold text-slate-600">{transaction.booking_no || '-'}</td>
                  <td className="px-4 py-3">
                    <span className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-black ${
                      transaction.direction === 'Credit' ? 'bg-[#EEF9E8] text-[#2F7D14]' : 'bg-rose-50 text-rose-700'
                    }`}
                    >
                      {transaction.direction || '-'}
                    </span>
                  </td>
                  <td className="px-4 py-3 font-black">{money(transaction.amount)}</td>
                  <td className="px-4 py-3 font-semibold text-slate-600">{money(transaction.balance_after)}</td>
                </tr>
              ))}
            </DataTable>
          ) : (
            <EmptyState label="No wallet transactions found." />
          )}
        </div>
      )
    }

    return addresses.length ? (
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {addresses.map((address) => (
          <article className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-[#67B529]/40 hover:shadow-md" key={address.id}>
            <div className="flex items-center justify-between gap-3">
              <p className="flex items-center gap-2 font-black text-slate-900">
                <span className="grid h-8 w-8 place-items-center rounded-xl bg-[#E8F0FA] text-[#003F86]">
                  <Icon className="h-4 w-4" name="pin" />
                </span>
                {address.label || 'Address'}
              </p>
              <StatusBadge>{address.status || 'Active'}</StatusBadge>
            </div>
            <p className="mt-3 text-sm font-semibold leading-6 text-slate-600">
              {[address.flat, address.street, address.city, address.state, address.pincode].filter(Boolean).join(', ') || '-'}
            </p>
            <p className="mt-3 flex items-center gap-1.5 border-t border-slate-100 pt-3 text-xs font-bold text-slate-500">
              <Icon className="h-3.5 w-3.5" name="phone" />
              {address.contact_name || customer.name} | {address.mobile || customer.phone || '-'}
            </p>
          </article>
        ))}
      </div>
    ) : (
      <EmptyState label="No saved addresses found." />
    )
  }

  return (
    <AdminLayout
      activeTab="Customers"
      adminProfile={adminProfile}
      globalSearch={globalSearch}
      notificationState={typeof Notification === 'undefined' ? 'unsupported' : Notification.permission}
      onBackHome={onBackHome}
      onGlobalSearchChange={setGlobalSearch}
      onLogout={onLogout}
      onNotificationClick={() => {}}
      onSelectSearchRecord={(cat) => onTabChange?.(cat === 'Service Packages' ? 'Service Packages' : cat === 'Bookings' ? 'Bookings' : cat === 'Customers' ? 'Customers' : cat === 'Partners' ? 'Partners' : 'Services')}
      onTabChange={onTabChange}
    >
      <div className="mx-auto grid w-full max-w-none gap-5">
        <button
          className="inline-flex w-fit items-center gap-1 text-xs font-black text-slate-500 transition hover:text-[#003F86]"
          onClick={onBackAdmin}
          type="button"
        >
          <Icon className="h-4 w-4" name="back" />
          <span className="text-xs font-black">Customers</span>
          <span className="text-xs text-slate-300">/</span>
          <span className="text-xs font-black capitalize text-slate-800">{customer.name || `#${customerId}`}</span>
        </button>

        {loading ? (
          <div className="grid gap-4">
            <ShimmerBlock className="h-44 rounded-3xl" />
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-6">
              {Array.from({ length: 6 }).map((_, index) => (
                <ShimmerBlock className="h-28 rounded-2xl" key={index} />
              ))}
            </div>
            <ShimmerBlock className="h-80 rounded-2xl" />
          </div>
        ) : error ? (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 p-5 text-sm font-semibold text-rose-700">{error}</div>
        ) : (
          <>
            <section className="relative isolate overflow-hidden rounded-3xl bg-gradient-to-br from-[#003F86] via-[#0B4F9E] to-[#1D6FB8] p-5 text-white shadow-[0_18px_40px_rgba(0,63,134,0.25)] sm:p-7">
              <span className="pointer-events-none absolute -right-24 -top-28 h-80 w-80 rounded-full bg-[radial-gradient(circle,rgba(103,181,41,0.32)_0%,rgba(103,181,41,0)_65%)]" />
              <span className="pointer-events-none absolute -bottom-28 left-1/3 h-72 w-72 rounded-full bg-[radial-gradient(circle,rgba(255,255,255,0.14)_0%,rgba(255,255,255,0)_65%)]" />
              <div className="relative flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
                <div className="flex min-w-0 items-center gap-4 sm:gap-5">
                  <div className="relative shrink-0">
                    <div className="grid h-20 w-20 place-items-center overflow-hidden rounded-2xl bg-white text-2xl font-black text-[#67B529] shadow-lg ring-4 ring-white/25 sm:h-24 sm:w-24 sm:text-3xl">
                      {customerProfilePicture ? (
                        <img alt="" className="h-full w-full object-cover" src={customerProfilePicture} />
                      ) : (
                        <span>{customer.name?.slice(0, 2)?.toUpperCase() || 'CU'}</span>
                      )}
                    </div>
                    <span
                      className={`absolute -bottom-1 -right-1 h-5 w-5 rounded-full border-[3px] border-[#0B4F9E] ${
                        /active/i.test(customer.status || '') && !/inactive/i.test(customer.status || '') ? 'bg-[#67B529]' : 'bg-slate-400'
                      }`}
                    />
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full bg-white/15 px-2.5 py-1 text-[10px] font-black uppercase tracking-wider text-white/90">Customer profile</span>
                      {customer.status ? (
                        <span className="rounded-full bg-[#67B529] px-2.5 py-1 text-[10px] font-black uppercase tracking-wider text-white">{customer.status}</span>
                      ) : null}
                    </div>
                    <h1 className="mt-2 truncate text-2xl font-black capitalize sm:text-3xl">{customer.name || `Customer #${customerId}`}</h1>
                    <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs font-semibold text-white/80">
                      {customer.phone ? (
                        <span className="flex items-center gap-1.5"><Icon className="h-3.5 w-3.5" name="phone" />{customer.phone}</span>
                      ) : null}
                      {customer.email ? (
                        <span className="flex items-center gap-1.5"><Icon className="h-3.5 w-3.5" name="mail" />{customer.email}</span>
                      ) : null}
                      <span className="flex items-center gap-1.5"><Icon className="h-3.5 w-3.5" name="user" />ID #{customer.id || customerId}</span>
                      <span className="flex items-center gap-1.5"><Icon className="h-3.5 w-3.5" name="bookings" />Joined {shortDate(customer.created_at)}</span>
                    </div>
                  </div>
                </div>
                {customer.phone ? (
                  <div className="flex flex-wrap gap-2">
                    <QuickAction href={`tel:${customer.phone}`} icon="phone" label="Call" tone="primary" />
                    <QuickAction href={`https://wa.me/${whatsappNumber}`} icon="chat" label="WhatsApp" />
                    <QuickAction icon="copy" label="Copy phone" onClick={copyPhone} />
                  </div>
                ) : null}
              </div>
            </section>

            <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
              <MetricCard accent="blue" helper="All bookings linked" icon="bookings" label="Total bookings" value={stats.total_bookings || 0} />
              <MetricCard accent="amber" helper="Open service flow" icon="active" label="Currently active" value={stats.active_bookings || 0} />
              <MetricCard accent="green" helper="Delivered bookings" icon="completed" label="Completed" value={stats.completed_bookings || 0} />
              <MetricCard accent="rose" helper="Cancelled / rejected" icon="cancelled" label="Cancelled" value={stats.cancelled_bookings || 0} />
              <MetricCard accent="violet" helper="Booking amount total" icon="spent" label="Total spent" value={money(stats.total_spent)} />
              <MetricCard accent="teal" helper={wallet?.status || 'No wallet'} icon="wallet" label="Wallet balance" value={money(wallet?.balance)} />
            </div>

            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className="border-b border-slate-200 bg-slate-50/60 p-2">
                <div className="flex gap-1 overflow-x-auto">
                  {customerTabs.map((tab) => {
                    const count = tabCounts[tab.key]
                    const isActive = activeTab === tab.key
                    return (
                      <button
                        className={`flex h-10 shrink-0 items-center gap-2 rounded-xl px-3.5 text-sm font-black transition ${
                          isActive
                            ? 'bg-white text-[#003F86] shadow-sm ring-1 ring-slate-200'
                            : 'text-slate-500 hover:bg-white/70 hover:text-slate-800'
                        }`}
                        key={tab.key}
                        onClick={() => setActiveTab(tab.key)}
                        type="button"
                      >
                        <Icon className={`h-4 w-4 ${isActive ? 'text-[#67B529]' : ''}`} name={tab.icon} />
                        <span className="text-sm font-black">{tab.label}</span>
                        {count !== null && count !== undefined ? (
                          <span className={`min-w-5 rounded-full px-1.5 py-0.5 text-center text-[10px] font-black ${
                            isActive ? 'bg-[#67B529] text-white' : 'bg-slate-200/70 text-slate-500'
                          }`}
                          >
                            {count}
                          </span>
                        ) : null}
                      </button>
                    )
                  })}
                </div>
              </div>
              <div className="p-4 sm:p-6">{renderTabContent()}</div>
            </div>
          </>
        )}
      </div>
    </AdminLayout>
  )
}

export default CustomerDetailsPage
