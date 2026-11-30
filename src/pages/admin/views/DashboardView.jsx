import { useState } from 'react'
import { StatusBadge } from '../../../components/admin/AdminUI'
import { recordMatchesSearch } from '../utils/formatters'

const OVERDUE_AFTER_MS = 4 * 60 * 60 * 1000
const CLOSED_STATUS = /complete|cancel|reject|refund|fail|expired/i
const DONUT_RADIUS = 48
const DONUT_CIRCUMFERENCE = 2 * Math.PI * DONUT_RADIUS

const iconPaths = {
  bookings: 'M8 2v4M16 2v4M3 10h18M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z',
  check: 'm5 12.5 4.5 4.5L19 7.5',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 7v5l3 2',
  fees: 'M3 17l6-6 4 4 8-8M15 7h6v6',
  rupee: 'M6 3h12M6 8h12M6 13l8 8M6 13h3a5 5 0 0 0 0-10',
  shield: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6l8-3Z',
  ticket: 'M4 8a2 2 0 0 0 0 8v2h16v-2a2 2 0 0 1 0-8V6H4v2ZM12 6v12',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM4 21a8 8 0 0 1 16 0',
  users: 'M16 11a3 3 0 1 0 0-6M8 11a3 3 0 1 0 0-6M2 20a6 6 0 0 1 12 0M14 14a6 6 0 0 1 8 6',
  wallet: 'M3 7h18v12H3zM3 7l2-3h14l2 3M16 13h2',
  alert: 'M12 9v4M12 17h.01M10.3 3.9 2.4 18a2 2 0 0 0 1.7 3h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z',
}

const palette = {
  amber: '#F59E0B',
  blue: '#3B82F6',
  emerald: '#10B981',
  green: '#67B529',
  navy: '#003F86',
  rose: '#F43F5E',
  slate: '#94A3B8',
}

const toDateInput = (date) => {
  const offsetMs = date.getTimezoneOffset() * 60000
  return new Date(date.getTime() - offsetMs).toISOString().slice(0, 10)
}

const rangePresets = [
  { key: 'all', label: 'All time' },
  { key: 'today', label: 'Today' },
  { key: 'yesterday', label: 'Yesterday' },
  { key: '7d', label: '7 days' },
  { key: '30d', label: '30 days' },
  { key: 'custom', label: 'Custom' },
]

// Dates are local calendar days (Y-m-d). 7d/30d are the last N days including today.
const presetRange = (key, nowMs) => {
  const day = (offset) => {
    const date = new Date(nowMs)
    date.setDate(date.getDate() + offset)
    return toDateInput(date)
  }
  if (key === 'today') return { from: day(0), to: day(0) }
  if (key === 'yesterday') return { from: day(-1), to: day(-1) }
  if (key === '7d') return { from: day(-6), to: day(0) }
  if (key === '30d') return { from: day(-29), to: day(0) }
  return { from: '', to: '' }
}

const formatRangeDate = (value) => {
  if (!value) return ''
  const date = new Date(`${value}T00:00:00`)
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
}

const revenueColors = ['#003F86', '#67B529', '#3B82F6', '#F59E0B', '#8B5CF6']

const statusColor = (status) => {
  const value = String(status || '').toLowerCase()
  if (/complete|paid/.test(value)) return palette.emerald
  if (/cancel|reject|fail/.test(value)) return palette.rose
  if (/pending|new|await/.test(value)) return palette.amber
  if (/progress|start|assign|accept|confirm/.test(value)) return palette.blue
  return palette.slate
}

const toAmount = (value) => Number(String(value ?? '').replace(/[^\d.]/g, '')) || 0
const formatRupees = (value) => `Rs. ${Number(value || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`

const formatSlot = (value) => {
  const date = value ? new Date(value) : null
  if (!date || Number.isNaN(date.getTime())) return ''
  return date.toLocaleString('en-IN', { day: '2-digit', hour: 'numeric', hour12: true, minute: '2-digit', month: 'short', year: 'numeric' })
}

const greetingFor = (hour) => {
  if (hour < 12) return 'Good morning'
  if (hour < 17) return 'Good afternoon'
  return 'Good evening'
}

function Icon({ className = 'h-4 w-4', name }) {
  return (
    <svg aria-hidden="true" className={className} fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.2" viewBox="0 0 24 24">
      {(iconPaths[name] || '').split(/(?=M)/).map((segment) => <path d={segment} key={segment} />)}
    </svg>
  )
}

function Card({ action, children, className = '', subtitle, title }) {
  return (
    <section className={`flex min-w-0 flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm ${className}`}>
      <header className="flex items-center justify-between gap-3 border-b border-slate-100 px-4 py-3">
        <div className="min-w-0">
          <h2 className="truncate text-sm font-semibold text-slate-700">{title}</h2>
          {subtitle ? <p className="truncate text-xs font-medium text-slate-400">{subtitle}</p> : null}
        </div>
        {action}
      </header>
      {children}
    </section>
  )
}

function DonutChart({ activeKey, centerLabel, centerValue, onActiveChange, segments }) {
  const total = segments.reduce((sum, segment) => sum + segment.value, 0)
  const arcs = segments.reduce((list, segment) => {
    const length = total ? (segment.value / total) * DONUT_CIRCUMFERENCE : 0
    const previous = list[list.length - 1]
    return [...list, { ...segment, length, offset: previous ? previous.offset + previous.length : 0 }]
  }, [])
  const active = arcs.find((arc) => arc.key === activeKey)

  return (
    <div className="relative mx-auto h-40 w-40">
      <svg className="h-full w-full -rotate-90" onMouseLeave={() => onActiveChange?.(null)} viewBox="0 0 120 120">
        <circle cx="60" cy="60" fill="none" r={DONUT_RADIUS} stroke="#F1F5F9" strokeWidth="14" />
        {arcs.map((arc) => (
          <circle
            className="cursor-pointer transition-all duration-150"
            cx="60"
            cy="60"
            fill="none"
            key={arc.key}
            onMouseEnter={() => onActiveChange?.(arc.key)}
            opacity={active && active.key !== arc.key ? 0.4 : 1}
            r={DONUT_RADIUS}
            stroke={arc.color}
            strokeDasharray={`${arc.length} ${DONUT_CIRCUMFERENCE - arc.length}`}
            strokeDashoffset={-arc.offset}
            strokeWidth={active?.key === arc.key ? 19 : 14}
          >
            <title>{`${arc.name}: ${arc.valueLabel} (${arc.percent}%)`}</title>
          </circle>
        ))}
      </svg>
      <div className="pointer-events-none absolute inset-0 grid place-content-center px-6 text-center">
        <p className="truncate text-xl font-semibold text-slate-700">{active ? active.valueLabel : centerValue}</p>
        <p className="truncate text-xs font-medium text-slate-400">{active ? `${active.name} - ${active.percent}%` : centerLabel}</p>
      </div>
    </div>
  )
}

function PieChart({ activeKey, onActiveChange, segments }) {
  const total = segments.reduce((sum, segment) => sum + segment.value, 0)
  const radius = 54
  const slices = segments.reduce((list, segment) => {
    const angle = total ? (segment.value / total) * Math.PI * 2 : 0
    const start = list.length ? list[list.length - 1].end : -Math.PI / 2
    return [...list, { ...segment, angle, end: start + angle, mid: start + angle / 2, start }]
  }, [])
  const point = (angle) => `${(60 + radius * Math.cos(angle)).toFixed(3)} ${(60 + radius * Math.sin(angle)).toFixed(3)}`
  const active = slices.find((slice) => slice.key === activeKey)

  return (
    <div className="relative mx-auto h-40 w-40">
      <svg aria-label="Revenue share by service" className="h-full w-full overflow-visible" onMouseLeave={() => onActiveChange?.(null)} role="img" viewBox="0 0 120 120">
        {slices.map((slice) => {
          const isActive = active?.key === slice.key
          const shift = isActive ? 4 : 0
          const transform = `translate(${(Math.cos(slice.mid) * shift).toFixed(2)} ${(Math.sin(slice.mid) * shift).toFixed(2)})`
          return slices.length === 1 ? (
            <circle className="cursor-pointer" cx="60" cy="60" fill={slice.color} key={slice.key} onMouseEnter={() => onActiveChange?.(slice.key)} r={radius} stroke="#fff" strokeWidth="2" />
          ) : (
            <path
              className="cursor-pointer transition-all duration-150"
              d={`M60 60 L${point(slice.start)} A${radius} ${radius} 0 ${slice.angle > Math.PI ? 1 : 0} 1 ${point(slice.end)} Z`}
              fill={slice.color}
              key={slice.key}
              onMouseEnter={() => onActiveChange?.(slice.key)}
              opacity={active && !isActive ? 0.55 : 1}
              stroke="#fff"
              strokeLinejoin="round"
              strokeWidth="2"
              style={{ transform }}
            >
              <title>{`${slice.name}: ${slice.valueLabel} (${slice.percent}%)`}</title>
            </path>
          )
        })}
      </svg>
      {active ? (
        <div className="pointer-events-none absolute -top-3 left-1/2 z-10 w-max max-w-[15rem] -translate-x-1/2 -translate-y-full rounded-lg bg-slate-800 px-3 py-1.5 text-center text-xs font-medium text-white shadow-lg">
          <p className="truncate">{active.name}</p>
          <p className="font-semibold">{active.valueLabel} - {active.percent}%</p>
        </div>
      ) : null}
    </div>
  )
}

function DashboardView({ adminName, dashboardPayload, dashboardStats, datasets, globalSearch, onBookingDetails, onNavigate, onRangeChange, range = { from: '', preset: 'all', to: '' } }) {
  const [now] = useState(() => Date.now())
  const [activeStatus, setActiveStatus] = useState(null)
  const [customDraft, setCustomDraft] = useState({ from: range.from || '', to: range.to || '' })
  const [activeRevenue, setActiveRevenue] = useState(null)
  const statusCounts = dashboardPayload?.status_counts || {}
  const statusEntries = Object.entries(statusCounts).sort((a, b) => Number(b[1]) - Number(a[1]))
  const statusTotal = statusEntries.reduce((sum, [, count]) => sum + Number(count || 0), 0)
  const recentBookings = dashboardPayload?.recent_bookings || datasets.Bookings || []
  const topServices = dashboardPayload?.top_services || []
  const topPartners = dashboardPayload?.top_partners || []
  const attention = dashboardPayload?.attention || {}
  const statByLabel = Object.fromEntries(dashboardStats.map(([label, value, helper]) => [label, { helper, value }]))
  const statValue = (label) => statByLabel[label]?.value ?? 0

  const paidAmount = toAmount(statValue('Paid Payments'))
  const pendingAmount = toAmount(statValue('Pending Payments'))
  const paidPercent = paidAmount + pendingAmount ? Math.round((paidAmount / (paidAmount + pendingAmount)) * 100) : 0

  const isOverdue = (booking) => {
    const slot = new Date(booking.scheduled_at).getTime()
    return Boolean(booking.scheduled_at) && Number.isFinite(slot) && now - slot > OVERDUE_AFTER_MS && !CLOSED_STATUS.test(String(booking.status || ''))
  }
  const visibleBookings = recentBookings.filter((booking) => recordMatchesSearch(booking, globalSearch)).slice(0, 6)

  const donutSegments = statusEntries.map(([status, count]) => ({
    color: statusColor(status),
    count: Number(count || 0),
    key: status,
    name: status || 'Unknown',
    percent: statusTotal ? Math.round((Number(count || 0) / statusTotal) * 100) : 0,
    status,
    value: Number(count || 0),
    valueLabel: `${Number(count || 0)} bookings`,
  }))

  const revenueTotal = topServices.reduce((sum, service) => sum + service.revenue, 0)
  const revenueSegments = topServices.filter((service) => service.revenue > 0).map((service, index) => ({
    color: revenueColors[index % revenueColors.length],
    key: service.name,
    name: service.name,
    percent: revenueTotal ? Math.round((service.revenue / revenueTotal) * 100) : 0,
    value: service.revenue,
    valueLabel: formatRupees(service.revenue),
  }))

  const hour = new Date(now).getHours()

  const choosePreset = (key) => {
    if (key === 'custom') {
      onRangeChange?.({ ...customDraft, preset: 'custom' })
      return
    }
    onRangeChange?.({ ...presetRange(key, now), preset: key })
  }
  const customReady = Boolean(customDraft.from) && (!customDraft.to || customDraft.to >= customDraft.from)
  const applyCustom = () => {
    if (customReady) onRangeChange?.({ from: customDraft.from, preset: 'custom', to: customDraft.to || customDraft.from })
  }
  const rangeSummary = !range.from
    ? 'All time'
    : range.from === range.to || !range.to
      ? formatRangeDate(range.from)
      : `${formatRangeDate(range.from)} - ${formatRangeDate(range.to)}`
  const today = new Date(now).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', weekday: 'long', year: 'numeric' })

  const kpis = [
    { color: palette.navy, icon: 'rupee', label: 'Total Revenue', tone: 'bg-blue-50 text-[#003F86]' },
    { color: palette.green, icon: 'bookings', label: 'Total Bookings', tone: 'bg-[#EEF9E8] text-[#3F7F12]' },
    { color: palette.amber, icon: 'clock', label: 'Pending Bookings', tone: 'bg-amber-50 text-amber-600' },
    { color: palette.emerald, icon: 'check', label: 'Completed Bookings', tone: 'bg-emerald-50 text-emerald-600' },
  ]

  const attentionItems = [
    { count: Number(attention.overdue_bookings || 0), hint: 'Past slot by 4h+', icon: 'alert', label: 'Overdue bookings', tab: 'Bookings', tone: 'bg-red-50 text-red-600' },
    { count: Number(attention.unassigned_bookings || 0), hint: 'No professional yet', icon: 'user', label: 'Unassigned bookings', tab: 'Assign Professional', tone: 'bg-amber-50 text-amber-600' },
    { count: Number(attention.pending_kyc || 0), hint: 'Vendors awaiting review', icon: 'shield', label: 'Pending KYC', tab: 'Partners', tone: 'bg-blue-50 text-blue-600' },
    { count: Number(attention.open_tickets || 0), hint: 'Support tickets open', icon: 'ticket', label: 'Open tickets', tab: 'Support Tickets', tone: 'bg-violet-50 text-violet-600' },
  ]
  const attentionTotal = attentionItems.reduce((sum, item) => sum + item.count, 0)

  const glance = [
    ['Customers', 'users'],
    ['Partners', 'user'],
    ['Active Professionals', 'check'],
    ['Services', 'bookings'],
    ['Packages', 'wallet'],
    ['Cancelled Bookings', 'alert'],
  ]

  return (
    <div className="grid gap-4">
      <section className="relative overflow-hidden rounded-xl bg-gradient-to-r from-[#003F86] via-[#1F6E8C] to-[#67B529] px-5 py-4 text-white shadow-sm">
        <div className="pointer-events-none absolute -right-10 -top-16 h-44 w-44 rounded-full bg-white/10" />
        <div className="pointer-events-none absolute -bottom-20 right-24 h-40 w-40 rounded-full bg-white/10" />
        <div className="relative flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-white/75">{today}</p>
            <h2 className="mt-0.5 text-xl font-semibold">{greetingFor(hour)}{adminName ? `, ${adminName}` : ''}</h2>
            <p className="mt-0.5 text-sm font-medium text-white/80">
              {Number(attention.today_bookings || 0)} bookings scheduled today
              {attentionTotal ? ` - ${attentionTotal} items need your attention` : ' - all caught up'}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button className="rounded-lg bg-white px-3.5 py-2 text-xs font-semibold text-[#003F86] shadow-sm transition hover:bg-slate-50" onClick={() => onNavigate?.('Bookings')} type="button">View bookings</button>
            <button className="rounded-lg bg-white/15 px-3.5 py-2 text-xs font-semibold text-white ring-1 ring-white/40 transition hover:bg-white/25" onClick={() => onNavigate?.('Assign Professional')} type="button">Assign professional</button>
          </div>
        </div>
      </section>

      <section className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2.5 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Date range">
          {rangePresets.map((preset) => (
            <button
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${range.preset === preset.key ? 'bg-[#003F86] text-white shadow-sm' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}
              key={preset.key}
              onClick={() => choosePreset(preset.key)}
              type="button"
            >
              {preset.label}
            </button>
          ))}
        </div>
        <p className="text-xs font-medium text-slate-500">Showing: <span className="font-semibold text-slate-700">{rangeSummary}</span></p>
        {range.preset === 'custom' ? (
          <div className="flex flex-wrap items-center gap-2 sm:basis-full">
            <label className="flex items-center gap-2 text-xs font-medium text-slate-500">
              From
              <input className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 outline-none focus:border-[#003F86]" max={customDraft.to || undefined} onChange={(event) => setCustomDraft((current) => ({ ...current, from: event.target.value }))} type="date" value={customDraft.from} />
            </label>
            <label className="flex items-center gap-2 text-xs font-medium text-slate-500">
              To
              <input className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 outline-none focus:border-[#003F86]" min={customDraft.from || undefined} onChange={(event) => setCustomDraft((current) => ({ ...current, to: event.target.value }))} type="date" value={customDraft.to} />
            </label>
            <button className="rounded-lg bg-[#67B529] px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-[#5aa022] disabled:cursor-not-allowed disabled:opacity-50" disabled={!customReady} onClick={applyCustom} type="button">Apply</button>
          </div>
        ) : null}
      </section>

      <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {kpis.map(({ icon, label, tone }) => (
          <article className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm" key={label}>
            <div className="flex min-w-0 items-center gap-3">
              <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-lg ${tone}`}><Icon className="h-5 w-5" name={icon} /></span>
              <div className="min-w-0">
                <p className="truncate text-xs font-medium uppercase text-slate-500">{label}</p>
                <p className="truncate text-2xl font-semibold leading-tight text-slate-700">{statValue(label)}</p>
                <p className="truncate text-xs font-medium text-slate-400">{statByLabel[label]?.helper}</p>
              </div>
            </div>
          </article>
        ))}
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card subtitle={attentionTotal ? `${attentionTotal} open items` : 'Nothing pending'} title="Needs attention">
          <ul className="divide-y divide-slate-100">
            {attentionItems.map((item) => (
              <li key={item.label}>
                <button className="flex w-full items-center gap-3 px-4 py-3 text-left transition hover:bg-slate-50" onClick={() => onNavigate?.(item.tab)} type="button">
                  <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg ${item.tone}`}><Icon name={item.icon} /></span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-slate-700">{item.label}</span>
                    <span className="block truncate text-xs font-medium text-slate-400">{item.hint}</span>
                  </span>
                  <span className={`min-w-[2rem] rounded-full px-2 py-0.5 text-center text-xs font-semibold ${item.count ? 'bg-slate-800 text-white' : 'bg-slate-100 text-slate-400'}`}>{item.count}</span>
                </button>
              </li>
            ))}
          </ul>
        </Card>

        <Card subtitle="Share of revenue among top services" title="Revenue by service">
          {revenueSegments.length ? (
            <div className="grid flex-1 items-center gap-5 p-4 sm:grid-cols-[170px_minmax(0,1fr)]">
              <PieChart activeKey={activeRevenue} onActiveChange={setActiveRevenue} segments={revenueSegments} />
              <div className="grid min-w-0 gap-2">
                <ul className="grid min-w-0 gap-2">
                  {revenueSegments.map((segment) => (
                    <li className={`flex min-w-0 cursor-default items-center justify-between gap-3 rounded-lg border px-3 py-2 transition ${activeRevenue === segment.key ? 'border-slate-300 bg-slate-50' : 'border-slate-100'}`} key={segment.key} onMouseEnter={() => setActiveRevenue(segment.key)} onMouseLeave={() => setActiveRevenue(null)}>
                      <span className="flex min-w-0 items-center gap-2">
                        <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: segment.color }} />
                        <span className="truncate text-sm font-medium text-slate-600" title={segment.name}>{segment.name}</span>
                      </span>
                      <span className="shrink-0 text-sm font-semibold tabular-nums text-slate-700">{segment.percent}%</span>
                    </li>
                  ))}
                </ul>
                <p className="text-right text-xs font-medium text-slate-400">Total {formatRupees(revenueTotal)}</p>
              </div>
            </div>
          ) : (
            <p className="p-6 text-center text-sm font-medium text-slate-400">No revenue yet.</p>
          )}
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card subtitle="Collections, commission and vendor balance" title="Money overview">
          <div className="grid flex-1 content-start gap-4 p-4">
            <div>
              <div className="flex items-end justify-between gap-3">
                <div>
                  <p className="text-xs font-medium uppercase text-slate-500">Payment collection</p>
                  <p className="text-2xl font-semibold text-slate-700">{formatRupees(paidAmount + pendingAmount)}</p>
                </div>
                <p className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">{paidPercent}% collected</p>
              </div>
              <div className="mt-3 flex h-2.5 overflow-hidden rounded-full bg-slate-100">
                <div className="h-full bg-emerald-500 transition-all duration-500 hover:brightness-110" style={{ width: `${paidPercent}%` }} title={`Paid: ${formatRupees(paidAmount)} (${paidPercent}%)`} />
                <div className="h-full bg-amber-400 transition-all duration-500 hover:brightness-110" style={{ width: `${paidAmount + pendingAmount ? 100 - paidPercent : 0}%` }} title={`Pending: ${formatRupees(pendingAmount)} (${paidAmount + pendingAmount ? 100 - paidPercent : 0}%)`} />
              </div>
              <div className="mt-2.5 flex flex-wrap gap-x-5 gap-y-1 text-xs font-medium text-slate-600">
                <span className="inline-flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-emerald-500" />Paid {formatRupees(paidAmount)}</span>
                <span className="inline-flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-amber-400" />Pending {formatRupees(pendingAmount)}</span>
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {[
                ['Platform Fees', 'Commission earned', 'bg-[#EEF9E8] text-[#3F7F12]', 'fees'],
                ['Vendor Payable', 'Vendor wallet balance', 'bg-blue-50 text-[#003F86]', 'wallet'],
              ].map(([label, helper, tone, icon]) => (
                <div className="flex items-center gap-3 rounded-lg border border-slate-200 px-3.5 py-3" key={label}>
                  <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-lg ${tone}`}><Icon className="h-5 w-5" name={icon} /></span>
                  <div className="min-w-0">
                    <p className="text-xs font-medium uppercase text-slate-500">{label}</p>
                    <p className="truncate text-lg font-semibold text-slate-700">{statValue(label)}</p>
                    <p className="truncate text-xs font-medium text-slate-400">{helper}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </Card>

        <Card subtitle={statusTotal ? `${statusTotal} bookings in total` : undefined} title="Booking status">
          {statusEntries.length ? (
            <div className="grid flex-1 items-center gap-5 p-4 sm:grid-cols-[170px_minmax(0,1fr)]">
              <DonutChart activeKey={activeStatus} centerLabel="Bookings" centerValue={statusTotal} onActiveChange={setActiveStatus} segments={donutSegments} />
              <ul className="grid min-w-0 gap-2">
                {donutSegments.map((segment) => (
                  <li className={`flex min-w-0 cursor-default items-center justify-between gap-3 rounded-lg border px-3 py-2 transition ${activeStatus === segment.key ? 'border-slate-300 bg-slate-50' : 'border-slate-100'}`} key={segment.key} onMouseEnter={() => setActiveStatus(segment.key)} onMouseLeave={() => setActiveStatus(null)}>
                    <span className="flex min-w-0 items-center gap-2">
                      <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: segment.color }} />
                      <span className="truncate text-sm font-medium text-slate-600">{segment.status || 'Unknown'}</span>
                    </span>
                    <span className="shrink-0 text-sm font-semibold tabular-nums text-slate-700">{segment.count} <span className="text-xs font-medium text-slate-400">({segment.percent}%)</span></span>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <p className="p-6 text-center text-sm font-medium text-slate-400">No bookings yet.</p>
          )}
        </Card>
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <Card subtitle="By number of bookings" title="Top services">
          <ul className="min-w-0 divide-y divide-slate-100">
            {topServices.map((service, index) => (
              <li className="flex min-w-0 items-center gap-3 px-4 py-3" key={service.name} title={service.name}>
                <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-slate-100 text-xs font-semibold text-slate-500">{index + 1}</span>
                <span className="min-w-0 flex-1 truncate text-sm font-medium text-slate-700">{service.name}</span>
                <span className="shrink-0 rounded-full bg-[#EEF9E8] px-2.5 py-0.5 text-xs font-semibold text-[#3F7F12]">{service.bookings}</span>
              </li>
            ))}
            {!topServices.length && <li className="px-4 py-8 text-center text-sm font-medium text-slate-400">No bookings yet.</li>}
          </ul>
        </Card>

        <Card subtitle="By completed jobs" title="Top professionals">
          <ul className="divide-y divide-slate-100">
            {topPartners.map((partner, index) => (
              <li className="flex items-center gap-3 px-4 py-3" key={partner.name}>
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-gradient-to-br from-[#003F86] to-[#67B529] text-sm font-semibold text-white">{String(partner.name || '?').charAt(0).toUpperCase()}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-slate-700">{partner.name}</span>
                  <span className="block text-xs font-medium text-slate-400">{partner.jobs} completed - {formatRupees(partner.revenue)}</span>
                </span>
                <span className="text-xs font-semibold text-slate-400">#{index + 1}</span>
              </li>
            ))}
            {!topPartners.length && <li className="px-4 py-8 text-center text-sm font-medium text-slate-400">No completed jobs yet.</li>}
          </ul>
        </Card>

        <Card subtitle="People and catalog" title="Platform at a glance">
          <div className="grid grid-cols-2 gap-2.5 p-4">
            {glance.map(([label, icon]) => (
              <div className="flex items-center gap-2.5 rounded-lg border border-slate-100 bg-slate-50/60 px-3 py-2.5" key={label}>
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-md bg-white text-slate-500 ring-1 ring-slate-200"><Icon name={icon} /></span>
                <span className="min-w-0">
                  <span className="block text-lg font-semibold leading-tight text-slate-700">{statValue(label)}</span>
                  <span className="block truncate text-xs font-medium text-slate-400">{label}</span>
                </span>
              </div>
            ))}
          </div>
        </Card>
      </div>

      <Card
        action={<button className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-50" onClick={() => onNavigate?.('Bookings')} type="button">View all</button>}
        subtitle="Latest booking records"
        title="Recent bookings"
      >
        <ul className="divide-y divide-slate-100">
          {visibleBookings.map((booking) => (
            <li key={booking.id || booking.booking_no}>
              <button
                className="grid w-full gap-x-4 gap-y-1.5 px-4 py-3 text-left transition hover:bg-[#F6FBFF] md:grid-cols-[170px_minmax(0,1fr)_minmax(0,1.2fr)_auto] md:items-center"
                onClick={() => onBookingDetails?.(booking)}
                type="button"
              >
                <div>
                  <p className="text-sm font-semibold text-slate-700">{booking.booking_no || `#${booking.id}`}</p>
                  <p className="text-xs font-medium text-slate-400">{formatSlot(booking.scheduled_at)}</p>
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-slate-700">{booking.customer_name || '-'}</p>
                  <p className="truncate text-xs font-medium text-slate-400">{booking.customer_phone || booking.metadata?.customer_phone || ''}</p>
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-slate-700" title={booking.service_name}>{booking.service_name || '-'}</p>
                  <p className="truncate text-xs font-medium text-slate-400">{booking.professional_name ? `Pro: ${booking.professional_name}` : 'Not assigned'}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2 md:justify-end">
                  {isOverdue(booking) ? <span className="rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-semibold uppercase text-red-700 ring-1 ring-red-200">Overdue</span> : null}
                  <StatusBadge>{booking.status}</StatusBadge>
                  <span className="min-w-[84px] text-right text-sm font-semibold tabular-nums text-slate-700">{formatRupees(booking.amount)}</span>
                </div>
              </button>
            </li>
          ))}
          {!visibleBookings.length && <li className="px-4 py-6 text-center text-sm font-medium text-slate-400">No bookings found.</li>}
        </ul>
      </Card>
    </div>
  )
}

export default DashboardView
