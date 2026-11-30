import { useCallback, useEffect, useState } from 'react'
import { vendorApi } from '../../services/vendorApi'
import { notify } from '../../utils/feedback'

const MAX_IMAGES = 5

const statusTone = {
  Open: 'bg-amber-50 text-amber-700 ring-amber-100',
  Resolved: 'bg-emerald-50 text-emerald-700 ring-emerald-100',
  Closed: 'bg-slate-100 text-slate-600 ring-slate-200',
}

function VendorHelpPanel({ adminPhone = '', initialSubject = '' }) {
  const adminCallNumber = String(adminPhone || '').replace(/[^\d+]/g, '')
  const [subject, setSubject] = useState(initialSubject)
  const [message, setMessage] = useState('')
  const [files, setFiles] = useState([])
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [tickets, setTickets] = useState([])

  const loadTickets = useCallback(async () => {
    try {
      setTickets(await vendorApi.helpRequests())
    } catch {
      setTickets([])
    }
  }, [])

  useEffect(() => {
    loadTickets()
  }, [loadTickets])

  const addFiles = (event) => {
    const picked = Array.from(event.target.files || [])
    event.target.value = ''
    setFiles((current) => [...current, ...picked].slice(0, MAX_IMAGES))
  }

  const submit = async (event) => {
    event.preventDefault()
    if (message.trim().length < 5) {
      notify('Please describe your issue in a few words.', { tone: 'error' })
      return
    }

    const body = new FormData()
    body.append('subject', subject.trim())
    body.append('message', message.trim())
    files.forEach((file) => body.append('images[]', file))

    setIsSubmitting(true)
    try {
      const ticket = await vendorApi.submitHelpRequest(body)
      notify(`Help request ${ticket.ticket_no} sent to admin.`, { tone: 'success' })
      setSubject('')
      setMessage('')
      setFiles([])
      loadTickets()
    } catch (error) {
      notify(error.errors?.message?.[0] || error.errors?.['images.0']?.[0] || error.message, { tone: 'error' })
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <section className="mx-auto grid max-w-7xl gap-5 px-4 py-6 lg:grid-cols-[1fr_380px] lg:px-8" id="vendor-help">
      <form className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm" onSubmit={submit}>
        <p className="text-xs font-black uppercase text-slate-400">Help and support</p>
        <h2 className="mt-1 text-2xl font-semibold text-slate-900">Tell us what went wrong</h2>
        <p className="mt-1 text-sm font-medium text-slate-500">Your request goes straight to the admin team. Add screenshots if they help explain the issue.</p>
        {adminCallNumber && (
          <a className="mt-3 inline-flex items-center gap-2 rounded-md border border-[#67B529]/40 bg-[#EEF9E8] px-4 py-2.5 text-sm font-semibold text-[#2F6412] hover:bg-[#E3F5DC]" href={`tel:${adminCallNumber}`}>
            <svg aria-hidden="true" className="h-4 w-4" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.2" viewBox="0 0 24 24">
              <path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2Z" />
            </svg>
            Call admin: {adminPhone}
          </a>
        )}

        <input className="mt-4 w-full rounded-md border border-slate-200 px-4 py-3 text-sm font-semibold outline-none focus:border-[#67B529]" maxLength={120} onChange={(event) => setSubject(event.target.value)} placeholder="Subject (optional)" value={subject} />
        <textarea className="mt-3 min-h-[140px] w-full rounded-md border border-slate-200 px-4 py-3 text-sm font-semibold outline-none focus:border-[#67B529]" maxLength={2000} onChange={(event) => setMessage(event.target.value)} placeholder="Describe your issue" required value={message} />

        <div className="mt-3">
          <label className={`inline-flex cursor-pointer items-center rounded-md border border-dashed border-slate-300 px-4 py-2.5 text-sm font-bold text-slate-700 hover:bg-slate-50 ${files.length >= MAX_IMAGES ? 'pointer-events-none opacity-50' : ''}`}>
            Attach screenshots ({files.length}/{MAX_IMAGES})
            <input accept="image/*" className="hidden" multiple onChange={addFiles} type="file" />
          </label>
          {files.length > 0 && (
            <ul className="mt-2 grid gap-1 text-xs font-semibold text-slate-600">
              {files.map((file, index) => (
                <li className="flex items-center justify-between gap-2 rounded-md bg-slate-50 px-3 py-1.5" key={`${file.name}-${index}`}>
                  <span className="truncate">{file.name}</span>
                  <button className="font-black text-rose-600" onClick={() => setFiles((current) => current.filter((_, i) => i !== index))} type="button">Remove</button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <button className="mt-4 rounded-md bg-[#67B529] px-5 py-3 text-sm font-semibold text-white hover:bg-[#5aa022] disabled:opacity-60" disabled={isSubmitting} type="submit">
          {isSubmitting ? 'Sending...' : 'Submit request'}
        </button>
      </form>

      <aside className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
        <p className="text-xs font-black uppercase text-slate-400">Your requests</p>
        <div className="mt-3 grid gap-2">
          {tickets.length === 0 && <p className="text-sm font-semibold text-slate-500">No help requests yet.</p>}
          {tickets.map((ticket) => (
            <div className="rounded-md border border-slate-100 p-3" key={ticket.id}>
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-black text-slate-500">{ticket.ticket_no}</span>
                <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 ${statusTone[ticket.status] || statusTone.Closed}`}>{ticket.status}</span>
              </div>
              <p className="mt-1 line-clamp-2 text-sm font-semibold text-slate-900">{ticket.subject}</p>
            </div>
          ))}
        </div>
      </aside>
    </section>
  )
}

export default VendorHelpPanel
