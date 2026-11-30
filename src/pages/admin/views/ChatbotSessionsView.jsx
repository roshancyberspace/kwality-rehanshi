import { useCallback, useEffect, useRef, useState } from 'react'
import Swal from 'sweetalert2'
import { Panel } from '../../../components/admin/AdminUI'
import { adminApi } from '../../../services/adminApi'
import { notify } from '../../../utils/feedback'

const ENDPOINT = '/chatbot-sessions'
const REFRESH_MS = 10000

const statusTabs = [
  ['all', 'All'],
  ['attention', 'Needs reply'],
  ['active', 'Active'],
  ['booked', 'Booked'],
  ['closed', 'Closed'],
]

const statusStyles = {
  active: 'bg-blue-50 text-blue-700 ring-blue-200',
  booked: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  closed: 'bg-slate-100 text-slate-600 ring-slate-200',
}

const stepLabels = {
  idle: 'Chatting',
  choose_category: 'Choosing category',
  choose_service: 'Choosing service',
  choose_package: 'Choosing package',
  choose_quantity: 'Choosing quantity',
  more_items: 'Reviewing cart',
  ask_name: 'Entering name',
  ask_phone: 'Entering phone',
  ask_flat: 'Entering address',
  ask_street: 'Entering address',
  ask_pincode: 'Entering pincode',
  choose_date: 'Choosing date',
  choose_time: 'Choosing time',
  handoff: 'Sent to checkout',
  confirm: 'At confirmation',
  status_booking_no: 'Checking status',
  status_phone: 'Checking status',
}

const formatDateTime = (value) => {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return String(value)
  return new Intl.DateTimeFormat('en-IN', { day: '2-digit', hour: '2-digit', hour12: true, minute: '2-digit', month: 'short' }).format(date)
}

const pagePayload = (response) => response?.data && !Array.isArray(response) ? response : { data: Array.isArray(response) ? response : [] }

function StatusPill({ status }) {
  return (
    <span className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold capitalize ring-1 ${statusStyles[status] || statusStyles.closed}`}>
      {status || 'active'}
    </span>
  )
}

export default function ChatbotSessionsView({ canDelete = true, canReply = true }) {
  const [sessions, setSessions] = useState([])
  const [stats, setStats] = useState({})
  const [pagination, setPagination] = useState({ current_page: 1, last_page: 1, total: 0 })
  const [status, setStatus] = useState('all')
  const [search, setSearch] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [activeId, setActiveId] = useState(null)
  const [activeSession, setActiveSession] = useState(null)
  const [reply, setReply] = useState('')
  const [isReplying, setIsReplying] = useState(false)
  const transcriptRef = useRef(null)
  const filtersRef = useRef({ page: 1, search: '', status: 'all' })

  const loadSessions = useCallback(async ({ page = filtersRef.current.page, silent = false } = {}) => {
    filtersRef.current.page = page
    if (!silent) setIsLoading(true)
    try {
      const { search: searchQuery, status: statusFilter } = filtersRef.current
      const response = pagePayload(await adminApi.list(ENDPOINT, {
        page,
        per_page: 25,
        search: searchQuery.trim() || undefined,
        status: statusFilter === 'all' ? undefined : statusFilter,
      }))
      setSessions(response.data || [])
      setStats(response.stats || {})
      setPagination({ current_page: response.current_page || 1, last_page: response.last_page || 1, total: response.total || 0 })
    } catch (error) {
      if (!silent) notify(error.message || 'Failed to load chatbot sessions', { tone: 'error' })
    } finally {
      if (!silent) setIsLoading(false)
    }
  }, [])

  const loadActive = useCallback(async (id, { silent = false } = {}) => {
    if (!id) return
    try {
      const session = await adminApi.show(ENDPOINT, id)
      setActiveSession(session)
    } catch (error) {
      if (!silent) notify(error.message || 'Failed to load chat', { tone: 'error' })
    }
  }, [])

  useEffect(() => {
    filtersRef.current.status = status
    loadSessions({ page: 1 })
  }, [status, loadSessions])

  useEffect(() => {
    if (activeId) loadActive(activeId)
    else setActiveSession(null)
  }, [activeId, loadActive])

  // Keep the list and the open chat fresh while the admin is on this tab.
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.hidden) return
      loadSessions({ silent: true })
      if (activeId) loadActive(activeId, { silent: true })
    }, REFRESH_MS)
    return () => window.clearInterval(timer)
  }, [activeId, loadActive, loadSessions])

  const messageCount = activeSession?.messages?.length || 0
  useEffect(() => {
    const node = transcriptRef.current
    if (node) node.scrollTop = node.scrollHeight
  }, [messageCount, activeId])

  const handleSearch = (event) => {
    event.preventDefault()
    filtersRef.current.search = search
    loadSessions({ page: 1 })
  }

  const updateSession = async (body, successMessage) => {
    if (!activeSession) return
    try {
      await adminApi.update(ENDPOINT, activeSession.id, body)
      notify(successMessage, { tone: 'success' })
      await Promise.all([loadActive(activeSession.id, { silent: true }), loadSessions({ silent: true })])
    } catch (error) {
      notify(error.message || 'Update failed', { tone: 'error' })
    }
  }

  const sendReply = async (event) => {
    event.preventDefault()
    const message = reply.trim()
    if (!message || !activeSession) return
    setIsReplying(true)
    try {
      await adminApi.create(`${ENDPOINT}/${activeSession.id}/reply`, { message })
      setReply('')
      await Promise.all([loadActive(activeSession.id, { silent: true }), loadSessions({ silent: true })])
    } catch (error) {
      notify(error.message || 'Reply could not be sent', { tone: 'error' })
    } finally {
      setIsReplying(false)
    }
  }

  const deleteSession = async () => {
    if (!activeSession) return
    const result = await Swal.fire({
      cancelButtonText: 'Cancel',
      confirmButtonColor: '#dc2626',
      confirmButtonText: 'Delete chat',
      icon: 'warning',
      showCancelButton: true,
      text: 'This chat and all its messages will be permanently deleted. Any booking made from it stays.',
      title: 'Delete this chat?',
    })
    if (!result.isConfirmed) return
    try {
      await adminApi.remove(ENDPOINT, activeSession.id)
      notify('Chat deleted', { tone: 'success' })
      setActiveId(null)
      loadSessions({ silent: true })
    } catch (error) {
      notify(error.message || 'Delete failed', { tone: 'error' })
    }
  }

  const takeover = Boolean(activeSession?.metadata?.admin_takeover)
  const statCards = [
    ['Total chats', stats.total],
    ['Today', stats.today],
    ['Needs reply', stats.attention],
    ['Active', stats.active],
    ['Bookings via bot', stats.bookings],
  ]

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
        {statCards.map(([label, value]) => (
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm" key={label}>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p>
            <p className="mt-1 text-2xl font-bold text-slate-900">{value ?? 0}</p>
          </div>
        ))}
      </div>

      <Panel subtitle="Every conversation with the website AI assistant, the bookings it placed, and chats waiting for a human reply." title="AI Chatbot Sessions">
        <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap gap-2">
            {statusTabs.map(([key, label]) => (
              <button
                className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${status === key ? 'bg-[#003F86] text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}
                key={key}
                onClick={() => setStatus(key)}
                type="button"
              >
                {label}
                {key === 'attention' && stats.attention > 0 && <span className="ml-1.5 rounded-full bg-red-500 px-1.5 text-[10px] text-white">{stats.attention}</span>}
              </button>
            ))}
          </div>
          <form className="flex gap-2" onSubmit={handleSearch}>
            <input
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#003F86] lg:w-72"
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search name, phone or booking no."
              value={search}
            />
            <button className="rounded-xl bg-[#003F86] px-4 py-2 text-sm font-semibold text-white" type="submit">Search</button>
          </form>
        </div>

        <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
          {/* Session list */}
          <div className="overflow-hidden rounded-2xl border border-slate-200">
            {isLoading && !sessions.length ? (
              <p className="p-6 text-center text-sm text-slate-500">Loading chats…</p>
            ) : !sessions.length ? (
              <p className="p-6 text-center text-sm text-slate-500">No chatbot sessions found.</p>
            ) : (
              <ul className="max-h-[640px] divide-y divide-slate-100 overflow-y-auto">
                {sessions.map((session) => (
                  <li key={session.id}>
                    <button
                      className={`flex w-full flex-col gap-1 px-4 py-3 text-left transition hover:bg-slate-50 ${activeId === session.id ? 'bg-blue-50/70' : ''}`}
                      onClick={() => setActiveId(session.id)}
                      type="button"
                    >
                      <div className="flex items-center gap-2">
                        <span className="truncate text-sm font-semibold text-slate-900">{session.customer_name || 'Website visitor'}</span>
                        {session.customer_phone && <span className="text-xs text-slate-500">{session.customer_phone}</span>}
                        {session.needs_attention && <span className="rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-bold text-red-700">Needs reply</span>}
                        <span className="ml-auto shrink-0"><StatusPill status={session.status} /></span>
                      </div>
                      <p className="truncate text-xs text-slate-600">
                        {session.latest_message ? `${session.latest_message.sender === 'user' ? 'Visitor' : session.latest_message.sender === 'admin' ? 'You' : 'Bot'}: ${session.latest_message.message}` : '—'}
                      </p>
                      <div className="flex flex-wrap items-center gap-x-3 text-[11px] text-slate-400">
                        <span>{formatDateTime(session.last_message_at || session.created_at)}</span>
                        <span>{session.messages_count} msgs</span>
                        <span>{stepLabels[session.state] || session.state}</span>
                        {session.booking_no && <span className="font-semibold text-emerald-700">#{session.booking_no}</span>}
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {pagination.last_page > 1 && (
              <div className="flex items-center justify-between border-t border-slate-100 px-4 py-2 text-xs text-slate-600">
                <span>Page {pagination.current_page} of {pagination.last_page} • {pagination.total} chats</span>
                <div className="flex gap-2">
                  <button className="rounded-lg border px-2 py-1 disabled:opacity-40" disabled={pagination.current_page <= 1} onClick={() => loadSessions({ page: pagination.current_page - 1 })} type="button">Prev</button>
                  <button className="rounded-lg border px-2 py-1 disabled:opacity-40" disabled={pagination.current_page >= pagination.last_page} onClick={() => loadSessions({ page: pagination.current_page + 1 })} type="button">Next</button>
                </div>
              </div>
            )}
          </div>

          {/* Transcript */}
          <div className="flex min-h-[480px] flex-col overflow-hidden rounded-2xl border border-slate-200">
            {!activeSession ? (
              <div className="flex flex-1 items-center justify-center p-6 text-sm text-slate-500">Select a chat to see the conversation.</div>
            ) : (
              <>
                <div className="space-y-2 border-b border-slate-100 bg-slate-50 px-4 py-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-bold text-slate-900">{activeSession.customer_name || 'Website visitor'}</p>
                    <StatusPill status={activeSession.status} />
                    {takeover && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800">Bot paused — you are replying</span>}
                  </div>
                  <div className="grid gap-1 text-xs text-slate-600 sm:grid-cols-2">
                    <span>Phone: {activeSession.customer_phone || '—'}</span>
                    <span>Customer: {activeSession.customer ? `${activeSession.customer.name} (#${activeSession.customer.id})` : 'Guest'}</span>
                    <span>Started: {formatDateTime(activeSession.created_at)}</span>
                    <span>Step: {stepLabels[activeSession.state] || activeSession.state}</span>
                    {activeSession.booking && (
                      <span className="sm:col-span-2">
                        Booking: <b>{activeSession.booking.booking_no}</b> • {activeSession.booking.service_name} • ₹{Number(activeSession.booking.amount || 0).toLocaleString('en-IN')} • {activeSession.booking.status}
                      </span>
                    )}
                    {activeSession.page_url && <span className="truncate sm:col-span-2">Page: {activeSession.page_url}</span>}
                  </div>
                  {canReply && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      <button
                        className="rounded-lg border border-amber-300 bg-white px-3 py-1 text-xs font-semibold text-amber-800 hover:bg-amber-50"
                        onClick={() => updateSession({ takeover: !takeover }, takeover ? 'Bot resumed for this chat' : 'Bot paused — you can reply now')}
                        type="button"
                      >
                        {takeover ? 'Resume bot' : 'Take over (pause bot)'}
                      </button>
                      {activeSession.status !== 'closed' ? (
                        <button className="rounded-lg border border-slate-300 bg-white px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100" onClick={() => updateSession({ needs_attention: false, status: 'closed' }, 'Chat closed')} type="button">Close chat</button>
                      ) : (
                        <button className="rounded-lg border border-slate-300 bg-white px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100" onClick={() => updateSession({ status: 'active' }, 'Chat reopened')} type="button">Reopen</button>
                      )}
                      {activeSession.needs_attention && (
                        <button className="rounded-lg border border-slate-300 bg-white px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100" onClick={() => updateSession({ needs_attention: false }, 'Marked as handled')} type="button">Mark handled</button>
                      )}
                      {canDelete && (
                        <button className="ml-auto rounded-lg border border-red-200 bg-white px-3 py-1 text-xs font-semibold text-red-600 hover:bg-red-50" onClick={deleteSession} type="button">Delete</button>
                      )}
                    </div>
                  )}
                </div>

                <div className="max-h-[460px] flex-1 space-y-3 overflow-y-auto bg-white px-4 py-4" ref={transcriptRef}>
                  {(activeSession.messages || []).map((message) => {
                    const isUser = message.sender === 'user'
                    const isAdmin = message.sender === 'admin'
                    return (
                      <div className={`flex ${isUser ? 'justify-start' : 'justify-end'}`} key={message.id}>
                        <div className="max-w-[85%]">
                          <p className={`mb-0.5 text-[10px] font-semibold ${isUser ? 'text-slate-500' : isAdmin ? 'text-emerald-700 text-right' : 'text-blue-700 text-right'}`}>
                            {isUser ? 'Visitor' : isAdmin ? (message.payload?.admin_name || 'Admin') : 'AI Bot'} • {formatDateTime(message.created_at)}
                          </p>
                          <div className={`whitespace-pre-line break-words rounded-2xl px-3 py-2 text-sm ${isUser ? 'bg-slate-100 text-slate-800' : isAdmin ? 'bg-emerald-50 text-slate-800 ring-1 ring-emerald-200' : 'bg-blue-50 text-slate-800'}`}>
                            {message.message}
                          </div>
                          {!isUser && message.payload?.options?.length > 0 && (
                            <p className="mt-1 text-right text-[10px] text-slate-400">Options: {message.payload.options.map((option) => option.label).join(' | ')}</p>
                          )}
                        </div>
                      </div>
                    )
                  })}
                </div>

                {canReply && (
                  <form className="flex gap-2 border-t border-slate-100 p-3" onSubmit={sendReply}>
                    <textarea
                      className="min-h-[44px] flex-1 resize-none rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#003F86]"
                      maxLength={2000}
                      onChange={(event) => setReply(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter' && !event.shiftKey) sendReply(event)
                      }}
                      placeholder={takeover ? 'Reply to the visitor…' : 'Reply to the visitor (tip: take over to pause the bot)…'}
                      rows={2}
                      value={reply}
                    />
                    <button className="self-end rounded-xl bg-[#003F86] px-4 py-2 text-sm font-semibold text-white disabled:opacity-40" disabled={!reply.trim() || isReplying} type="submit">
                      {isReplying ? 'Sending…' : 'Send'}
                    </button>
                  </form>
                )}
              </>
            )}
          </div>
        </div>
      </Panel>
    </div>
  )
}
