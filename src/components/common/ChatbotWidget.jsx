import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { frontendApi } from '../../services/frontendApi'
import { useBodyScrollLock } from '../../utils/modalScrollLock'

// AI booking / help assistant. The chat (and its booking steps) is kept server-side; this browser only
// remembers its session key so the conversation continues after a reload.
const SESSION_STORAGE_KEY = 'kc_chatbot_session_key'
const POLL_MS = 5000

const readSessionKey = () => {
  try {
    return window.localStorage.getItem(SESSION_STORAGE_KEY) || ''
  } catch {
    return ''
  }
}

const saveSessionKey = (key) => {
  try {
    if (key) window.localStorage.setItem(SESSION_STORAGE_KEY, key)
    else window.localStorage.removeItem(SESSION_STORAGE_KEY)
  } catch {
    // Storage blocked (private mode): the chat still works for this page view.
  }
}

const mergeMessages = (current, incoming = []) => {
  const byId = new Map(current.map((message) => [message.id, message]))
  incoming.forEach((message) => {
    if (message?.id) byId.set(message.id, message)
  })
  return [...byId.values()].sort((a, b) => a.id - b.id)
}

const formatTime = (value) => {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true })
}

function BotIcon({ className = 'h-7 w-7' }) {
  return (
    <svg aria-hidden="true" className={className} fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" viewBox="0 0 24 24">
      <path d="M12 3v3M8 2.5h8" />
      <rect height="12" rx="3.5" width="16" x="4" y="6" />
      <path d="M9 11.5h.01M15 11.5h.01M9.5 15h5M2 11v3M22 11v3" />
    </svg>
  )
}

const MOBILE_QUERY = '(max-width: 639px)'

function ChatbotWidget({ onCheckout }) {
  const [isOpen, setIsOpen] = useState(false)
  const [sessionKey, setSessionKey] = useState(readSessionKey)
  const [messages, setMessages] = useState([])
  const [text, setText] = useState('')
  const [isSending, setIsSending] = useState(false)
  const [isStarting, setIsStarting] = useState(false)
  const [error, setError] = useState('')
  const [unread, setUnread] = useState(0)
  const listRef = useRef(null)
  const inputRef = useRef(null)
  const handledActionsRef = useRef(new Set())
  const lastIdRef = useRef(0)
  const tempIdRef = useRef(Number.MAX_SAFE_INTEGER)
  const isOpenRef = useRef(false)

  const [isMobileView, setIsMobileView] = useState(() => typeof window !== 'undefined' && window.matchMedia(MOBILE_QUERY).matches)

  useEffect(() => {
    isOpenRef.current = isOpen
  }, [isOpen])

  useEffect(() => {
    const media = window.matchMedia(MOBILE_QUERY)
    const update = () => setIsMobileView(media.matches)
    media.addEventListener('change', update)
    return () => media.removeEventListener('change', update)
  }, [])

  // Only the mobile bottom sheet locks page scroll; the desktop panel floats over a scrollable page.
  useBodyScrollLock(isOpen && isMobileView)

  useEffect(() => {
    lastIdRef.current = messages.length ? messages[messages.length - 1].id : 0
  }, [messages])

  const runActions = useCallback((incoming = []) => {
    incoming.forEach((message) => {
      const action = message?.payload?.action
      if (!action || handledActionsRef.current.has(message.id)) return
      handledActionsRef.current.add(message.id)
      if (action.type === 'checkout' && Array.isArray(action.items) && action.items.length) {
        // Close the chat so the OTP login and checkout page underneath are visible.
        setIsOpen(false)
        onCheckout?.(action.items, action.details)
      }
    })
  }, [onCheckout])

  const receive = useCallback((incoming = [], { runAction = true } = {}) => {
    if (!incoming.length) return
    setMessages((current) => mergeMessages(current, incoming))
    if (!isOpenRef.current) {
      setUnread((count) => count + incoming.filter((message) => message.sender !== 'user').length)
    }
    if (runAction) runActions(incoming)
  }, [runActions])

  const startSession = useCallback(async (key = sessionKey) => {
    setIsStarting(true)
    setError('')
    try {
      const response = await frontendApi.chatbotStart({
        page_url: window.location.href.slice(0, 500),
        session_key: key || undefined,
      })
      const nextKey = response?.session?.session_key || ''
      saveSessionKey(nextKey)
      setSessionKey(nextKey)
      // History is shown but its old actions (e.g. a checkout hand-off) are not replayed.
      ;(response?.messages || []).forEach((message) => handledActionsRef.current.add(message.id))
      setMessages(mergeMessages([], response?.messages || []))
    } catch (requestError) {
      setError(requestError.message || 'Chat could not be started. Please try again.')
    } finally {
      setIsStarting(false)
    }
  }, [sessionKey])


  // Pick up replies an admin sends from the panel.
  useEffect(() => {
    if (!isOpen || !sessionKey) return undefined
    const timer = window.setInterval(async () => {
      if (document.hidden) return
      try {
        const response = await frontendApi.chatbotMessages(sessionKey, lastIdRef.current)
        receive(response?.messages || [])
      } catch {
        // Temporary network error: try again on the next tick.
      }
    }, POLL_MS)
    return () => window.clearInterval(timer)
  }, [isOpen, sessionKey, receive])

  useEffect(() => {
    const list = listRef.current
    if (list) list.scrollTop = list.scrollHeight
  }, [messages, isOpen, isSending])

  const send = async ({ label, value }) => {
    const messageText = String(label ?? '').trim()
    if ((!messageText && !value) || isSending) return
    if (!sessionKey) {
      await startSession('')
      return
    }

    setIsSending(true)
    setError('')
    tempIdRef.current -= 1
    const tempId = tempIdRef.current
    setMessages((current) => [...current, { created_at: new Date().toISOString(), id: tempId, message: messageText || value, pending: true, sender: 'user' }])
    setText('')

    try {
      const response = await frontendApi.chatbotSend({ session_key: sessionKey, text: messageText, value: value || undefined })
      setMessages((current) => mergeMessages(current.filter((message) => message.id !== tempId), response?.messages || []))
      runActions(response?.messages || [])
    } catch (requestError) {
      setMessages((current) => current.filter((message) => message.id !== tempId))
      setText(messageText)
      if (requestError.status === 404) {
        // The saved chat no longer exists (e.g. deleted by an admin): start a fresh one.
        saveSessionKey('')
        setSessionKey('')
        setMessages([])
        await startSession('')
      } else {
        setError(requestError.status === 429 ? 'You are sending messages too quickly. Please wait a moment and try again.' : (requestError.message || 'Your message could not be sent. Please try again.'))
      }
    } finally {
      setIsSending(false)
      inputRef.current?.focus()
    }
  }

  const handleSubmit = (event) => {
    event.preventDefault()
    send({ label: text })
  }

  const startNewChat = async () => {
    saveSessionKey('')
    setSessionKey('')
    setMessages([])
    handledActionsRef.current = new Set()
    await startSession('')
  }

  const lastMessage = messages[messages.length - 1]
  const quickReplies = lastMessage && lastMessage.sender !== 'user' && !isSending ? (lastMessage.payload?.options || []) : []
  const inputMode = lastMessage?.payload?.input === 'tel' ? 'tel' : lastMessage?.payload?.input === 'number' ? 'numeric' : 'text'

  return (
    <>
      <button
        aria-expanded={isOpen}
        aria-label={isOpen ? 'Close AI assistant' : 'Chat with AI assistant'}
        className="relative flex h-12 w-12 items-center justify-center rounded-full bg-gradient-to-br from-[#003F86] to-[#0a6fd6] text-white shadow-lg ring-2 ring-white transition hover:scale-110 sm:h-14 sm:w-14"
        onClick={() => {
          setUnread(0)
          // Start / resume the chat the first time it is opened.
          if (!isOpen && !messages.length && !isStarting) startSession()
          setIsOpen((open) => !open)
        }}
        title="AI Assistant — book a service or ask a question"
        type="button"
      >
        {isOpen ? (
          <svg aria-hidden="true" className="h-6 w-6" fill="none" stroke="currentColor" strokeLinecap="round" strokeWidth="2.2" viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18" /></svg>
        ) : (
          <BotIcon />
        )}
        {!isOpen && unread > 0 && (
          <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-500 px-1 text-[11px] font-bold text-white ring-2 ring-white">
            {unread > 9 ? '9+' : unread}
          </span>
        )}
        {!isOpen && !messages.length && (
          <span className="pointer-events-none absolute right-full mr-3 hidden whitespace-nowrap rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-[#003F86] shadow-md sm:block">
            Book with AI ✨
          </span>
        )}
      </button>

      {/* Portalled to <body> so it sits above page-level fixed bars. Mobile: bottom sheet; sm+: floating panel. */}
      {isOpen && createPortal(
        <>
        <div aria-hidden="true" className="fixed inset-0 z-[80] bg-slate-900/40 sm:hidden" onClick={() => setIsOpen(false)} />
        <section
          aria-label="AI assistant chat"
          data-scroll-lock-ignore=""
          className="fixed inset-x-0 bottom-0 z-[81] flex h-[85dvh] flex-col overflow-hidden rounded-t-2xl border border-slate-200 bg-white pb-[env(safe-area-inset-bottom)] shadow-2xl sm:inset-x-auto sm:bottom-20 sm:right-24 sm:h-[min(640px,calc(100vh-7rem))] sm:w-[380px] sm:rounded-2xl sm:pb-0 lg:bottom-6"
          role="dialog"
        >
          <header className="flex items-center gap-3 bg-gradient-to-r from-[#003F86] to-[#0a6fd6] px-4 py-3 text-white">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/15"><BotIcon className="h-5 w-5" /></span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-bold leading-tight">AI Assistant</p>
              <p className="flex items-center gap-1.5 text-[11px] text-white/80"><span className="h-1.5 w-1.5 rounded-full bg-emerald-300" />Online</p>
            </div>
            <button
              aria-label="Start a new chat"
              className="grid h-8 w-8 shrink-0 place-items-center rounded-lg hover:bg-white/15"
              onClick={startNewChat}
              title="New chat"
              type="button"
            >
              <svg aria-hidden="true" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" viewBox="0 0 24 24"><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" /></svg>
            </button>
            <button aria-label="Close chat" className="grid h-8 w-8 shrink-0 place-items-center rounded-lg hover:bg-white/15" onClick={() => setIsOpen(false)} title="Close" type="button">
              <svg aria-hidden="true" className="h-5 w-5" fill="none" stroke="currentColor" strokeLinecap="round" strokeWidth="2.2" viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18" /></svg>
            </button>
          </header>

          <div className="flex-1 space-y-3 overflow-y-auto bg-slate-50 px-3 py-4" ref={listRef}>
            {isStarting && !messages.length && (
              <p className="py-8 text-center text-sm text-slate-500">Connecting to the assistant…</p>
            )}
            {messages.map((message) => {
              const isUser = message.sender === 'user'
              const isAdmin = message.sender === 'admin'
              return (
                <div className={`flex ${isUser ? 'justify-end' : 'justify-start'}`} key={message.id}>
                  <div className={`max-w-[85%] ${isUser ? 'items-end' : 'items-start'} flex flex-col`}>
                    {isAdmin && <span className="mb-0.5 text-[11px] font-semibold text-emerald-700">Support team</span>}
                    <div
                      className={`whitespace-pre-line break-words rounded-2xl px-3.5 py-2 text-sm leading-relaxed shadow-sm ${
                        isUser
                          ? 'rounded-br-md bg-[#003F86] text-white'
                          : isAdmin
                            ? 'rounded-bl-md border border-emerald-200 bg-emerald-50 text-slate-800'
                            : 'rounded-bl-md bg-white text-slate-800'
                      } ${message.pending ? 'opacity-60' : ''}`}
                    >
                      {message.message}
                    </div>
                    <span className="mt-0.5 px-1 text-[10px] text-slate-400">{formatTime(message.created_at)}</span>
                  </div>
                </div>
              )
            })}
            {isSending && (
              <div className="flex justify-start">
                <div className="flex gap-1 rounded-2xl rounded-bl-md bg-white px-4 py-3 shadow-sm">
                  {[0, 150, 300].map((delay) => (
                    <span className="h-2 w-2 animate-bounce rounded-full bg-slate-400" key={delay} style={{ animationDelay: `${delay}ms` }} />
                  ))}
                </div>
              </div>
            )}
          </div>

          {quickReplies.length > 0 && (
            <div className="flex max-h-40 flex-wrap gap-2 overflow-y-auto border-t border-slate-100 bg-white px-3 py-2">
              {quickReplies.map((option) => (
                <button
                  className="rounded-full border border-[#003F86]/30 bg-[#003F86]/5 px-3 py-1.5 text-left text-xs font-semibold text-[#003F86] transition hover:bg-[#003F86] hover:text-white"
                  key={`${option.value}-${option.label}`}
                  onClick={() => send(option)}
                  type="button"
                >
                  {option.label}
                </button>
              ))}
            </div>
          )}

          {error && <p className="bg-red-50 px-3 py-1.5 text-xs text-red-600">{error}</p>}

          <form className="flex items-center gap-2 border-t border-slate-200 bg-white p-2" onSubmit={handleSubmit}>
            <input
              aria-label="Type your message"
              className="min-w-0 flex-1 rounded-full border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm outline-none focus:border-[#003F86] focus:bg-white"
              disabled={isStarting && !messages.length}
              inputMode={inputMode}
              maxLength={1000}
              onChange={(event) => setText(event.target.value)}
              placeholder="Type your message…"
              ref={inputRef}
              value={text}
            />
            <button
              aria-label="Send message"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#003F86] text-white transition hover:bg-[#002d61] disabled:opacity-40"
              disabled={!text.trim() || isSending}
              type="submit"
            >
              <svg aria-hidden="true" className="h-5 w-5" fill="currentColor" viewBox="0 0 24 24"><path d="M3.4 20.4 21 12 3.4 3.6 3.4 10l12.6 2-12.6 2z" /></svg>
            </button>
          </form>
        </section>
        </>,
        document.body,
      )}
    </>
  )
}

export default ChatbotWidget
