import { useEffect, useMemo, useState } from 'react'
import { ActionButton, Modal } from '../../../components/admin/AdminUI'
import { InvoiceView } from '../../../components/profile/OrderHistorySection'
import { buildBackendUrl } from '../../../config/urls'
import { adminApi } from '../../../services/adminApi'
import { notify } from '../../../utils/feedback'
import { readRows } from '../utils/formatters'

// Form layout: each section is a card. Field = [key, label, type, placeholder, hint, fullWidth]
const sections = [
  {
    id: 'business',
    title: 'Business details',
    description: 'Shown in the invoice header.',
    icon: 'M3 21h18M5 21V7l7-4 7 4v14M9 21v-6h6v6',
    fields: [
      ['business_name', 'Business name', 'text', 'e.g. Kwality Care'],
      ['tagline', 'Tagline', 'text', 'e.g. Home services and professional care'],
      ['address', 'Address', 'textarea', 'Full registered address', '', true],
      ['phone', 'Phone', 'tel', '+91 98765 43210'],
      ['email', 'Email', 'email', 'billing@example.com'],
      ['website', 'Website', 'text', 'https://example.com', '', true],
    ],
  },
  {
    id: 'tax',
    title: 'Tax & numbering',
    description: 'PAN, GST and invoice number format.',
    icon: 'M9 14 15 8M9.5 8.5h.01M14.5 13.5h.01M5 3h14v18l-3-2-2 2-2-2-2 2-2-2-3 2Z',
    fields: [
      ['pan_number', 'PAN number', 'text', 'ABCDE1234F'],
      ['gst_number', 'GST number', 'text', '22ABCDE1234F1Z5', 'Printed only when GST is turned on'],
      ['invoice_prefix', 'Invoice number prefix', 'text', 'INV', 'Invoice no. looks like PREFIX-BookingNo'],
    ],
  },
  {
    id: 'bank',
    title: 'Bank & payment',
    description: 'Printed in the bank details box.',
    icon: 'M3 10h18M5 10v8M9 10v8M15 10v8M19 10v8M3 21h18M12 3l9 5H3Z',
    fields: [
      ['bank_name', 'Bank name', 'text', 'e.g. State Bank of India'],
      ['bank_branch', 'Branch', 'text', 'e.g. Chinhat, Lucknow'],
      ['account_number', 'Account number', 'text', '0000 0000 0000'],
      ['ifsc', 'IFSC', 'text', 'SBIN0000000'],
      ['upi_id', 'UPI ID', 'text', 'name@upi', '', true],
    ],
  },
  {
    id: 'footer',
    title: 'Terms & footer',
    description: 'Fine print at the bottom of the invoice.',
    icon: 'M14 3H6v18h12V7Zm0 0v4h4M9 13h6M9 17h6',
    fields: [
      ['terms', 'Terms and conditions', 'textarea', 'One term per line', 'Each line prints on its own row', true],
      ['footer_note', 'Footer note', 'text', 'Thank you for shopping with us!'],
      ['footer_note2', 'Powered by text', 'text', 'Powered by ...'],
    ],
  },
]

// Images shown on the invoice. Each one is uploaded separately from the site branding.
const imageFields = [
  ['logo_image', 'Invoice logo', 'Top-left of the invoice'],
  ['signature_image', 'Authorised signature', 'Above "Authorised Signatory"'],
  ['qr_image', 'Payment QR', 'Next to the bank details'],
]
const imageKeys = new Set(imageFields.map(([key]) => key))

const textKeys = sections.flatMap((section) => section.fields.map(([key, , type]) => [key, type]))

const defaults = {
  account_number: '',
  address: '',
  bank_branch: '',
  bank_name: '',
  business_name: 'KwalityCareServices',
  email: '',
  footer_note: 'Thank you for shopping with us!',
  footer_note2: 'Power By-BrainTech Info Solutions',
  gst_number: '',
  ifsc: '',
  invoice_prefix: 'INV',
  logo_image: '',
  pan_number: '',
  phone: '',
  qr_image: '',
  show_gst_on_invoice: '0',
  signature_image: '',
  tagline: 'Home services and professional care',
  terms: 'Subject to local jurisdiction.\nServices once completed cannot be cancelled.\nPayment disputes must be raised within 48 hours.',
  upi_id: '',
  website: '',
}

const emptyUploads = { logo_image: null, qr_image: null, signature_image: null }

// Dummy booking used only for the preview.
const sampleOrder = {
  address: 'Gomti Nagar, Lucknow, Uttar Pradesh 226010',
  amount: 1299,
  bookingNo: 'BK10245',
  createdAt: new Date().toISOString(),
  customer_name: 'Sample Customer',
  customer_phone: '+91 98765 43210',
  id: 10245,
  metadata: {
    items: [
      { hsn: '998719', name: 'AC Service (Split)', price: 599, quantity: 1 },
      { hsn: '998719', name: 'Gas refill', price: 700, quantity: 1 },
    ],
    place_of_supply: 'Uttar Pradesh',
  },
  payment: 'Paid (UPI)',
  updatedAt: new Date().toISOString(),
}

const getSetting = (rows, key) => rows.find((item) => item.group === 'invoice' && item.key === key)
const isOn = (value) => value === '1' || value === true

const inputClass = 'mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-[#67B529] focus:ring-2 focus:ring-[#67B529]/20'

function SectionCard({ children, description, icon, title }) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white shadow-xs">
      <header className="flex items-center gap-3 border-b border-slate-100 px-5 py-3.5">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-[#EEF9E8] text-[#2E7D32]">
          <svg aria-hidden="true" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" viewBox="0 0 24 24">
            <path d={icon} />
          </svg>
        </span>
        <div>
          <h3 className="text-sm font-black text-slate-800">{title}</h3>
          <p className="text-xs font-medium text-slate-500">{description}</p>
        </div>
      </header>
      <div className="p-5">{children}</div>
    </section>
  )
}

function ImageUploadTile({ hint, isNew, label, onPick, src }) {
  return (
    <div className="flex flex-col rounded-xl border border-slate-200 bg-slate-50/60 p-3">
      <div className="mb-2 flex items-start justify-between gap-2">
        <div>
          <p className="text-sm font-bold text-slate-800">{label}</p>
          <p className="text-[11px] font-medium text-slate-500">{hint}</p>
        </div>
        {isNew && <span className="shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-black uppercase text-amber-700">Not saved</span>}
      </div>
      <label className="group relative grid h-32 cursor-pointer place-items-center overflow-hidden rounded-lg border-2 border-dashed border-slate-300 bg-white transition hover:border-[#67B529] hover:bg-[#F7FCF3]">
        {src ? (
          <>
            <img alt={label} className="h-full w-full object-contain p-2" src={src} />
            <span className="absolute inset-0 grid place-items-center bg-slate-900/55 text-xs font-bold text-white opacity-0 transition group-hover:opacity-100">Change image</span>
          </>
        ) : (
          <span className="grid justify-items-center gap-1 text-slate-400 group-hover:text-[#2E7D32]">
            <svg aria-hidden="true" className="h-7 w-7" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" viewBox="0 0 24 24">
              <path d="M12 16V4M7 9l5-5 5 5M4 20h16" />
            </svg>
            <span className="text-xs font-bold">Click to upload</span>
            <span className="text-[10px] font-medium">PNG / JPG</span>
          </span>
        )}
        <input accept="image/*" className="sr-only" onChange={(event) => onPick(event.target.files?.[0] || null)} type="file" />
      </label>
    </div>
  )
}

function InvoiceSettingsView() {
  const [rows, setRows] = useState([])
  const [form, setForm] = useState(defaults)
  const [savedForm, setSavedForm] = useState(defaults)
  const [uploads, setUploads] = useState(emptyUploads)
  const [isLoading, setIsLoading] = useState(true)
  const [isSaving, setIsSaving] = useState(false)
  const [isPreviewOpen, setIsPreviewOpen] = useState(false)

  const loadSettings = async () => {
    const response = await adminApi.list('/settings', { per_page: 500 })
    const nextRows = readRows(response)
    const next = { ...defaults }
    Object.keys(defaults).forEach((key) => {
      const setting = getSetting(nextRows, key)
      if (setting) next[key] = setting.value || ''
    })
    setRows(nextRows)
    setForm(next)
    setSavedForm(next)
  }

  useEffect(() => {
    loadSettings()
      .catch((error) => notify(error.message, { tone: 'error' }))
      .finally(() => setIsLoading(false))
  }, [])

  // Object URLs for freshly picked files; revoked when the files change.
  const uploadUrls = useMemo(() => Object.fromEntries(
    Object.entries(uploads).map(([key, file]) => [key, file ? URL.createObjectURL(file) : '']),
  ), [uploads])
  useEffect(() => () => Object.values(uploadUrls).forEach((url) => url && URL.revokeObjectURL(url)), [uploadUrls])

  const hasChanges = useMemo(
    () => Object.keys(defaults).some((key) => String(form[key] ?? '') !== String(savedForm[key] ?? ''))
      || Object.values(uploads).some(Boolean),
    [form, savedForm, uploads],
  )

  // Same shape the real invoice reads: { invoice: { key: { value } } }.
  const previewSettings = useMemo(() => ({
    invoice: Object.fromEntries(Object.keys(defaults).map((key) => [
      key,
      { value: imageKeys.has(key) ? (uploadUrls[key] || form[key]) : form[key] },
    ])),
  }), [form, uploadUrls])

  const imageSrc = (key) => uploadUrls[key] || (form[key] ? buildBackendUrl(form[key]) : '')
  const setField = (key, value) => setForm((current) => ({ ...current, [key]: value }))

  const saveSetting = async (key, value, type = 'text') => {
    const existing = getSetting(rows, key)
    const isFile = value instanceof File
    const payload = isFile ? new FormData() : {
      group: 'invoice',
      key,
      metadata: { label: key.replace(/_/g, ' ') },
      type,
      value: value ?? '',
    }

    if (isFile) {
      payload.append('group', 'invoice')
      payload.append('key', key)
      payload.append('metadata', JSON.stringify({ label: key.replace(/_/g, ' ') }))
      payload.append('type', 'image')
      payload.append('value', value)
    }

    return existing?.id ? adminApi.update('/settings', existing.id, payload) : (isFile ? adminApi.createForm('/settings', payload) : adminApi.create('/settings', payload))
  }

  const saveInvoiceSettings = async () => {
    setIsSaving(true)
    try {
      await Promise.all([
        ...textKeys.map(([key, type]) => saveSetting(key, form[key], type === 'textarea' ? 'textarea' : 'text')),
        saveSetting('show_gst_on_invoice', isOn(form.show_gst_on_invoice) ? '1' : '0', 'boolean'),
        ...imageFields
          .filter(([key]) => uploads[key])
          .map(([key]) => saveSetting(key, uploads[key], 'image')),
      ])
      setUploads(emptyUploads)
      await loadSettings()
      notify('Invoice settings saved.', { tone: 'success' })
    } catch (error) {
      notify(error.message, { tone: 'error' })
    } finally {
      setIsSaving(false)
    }
  }

  const discardChanges = () => {
    setForm(savedForm)
    setUploads(emptyUploads)
  }

  const renderField = ([key, label, type, placeholder, hint, fullWidth]) => (
    <label className={fullWidth || type === 'textarea' ? 'sm:col-span-2' : ''} key={key}>
      <span className="text-xs font-bold uppercase tracking-wide text-slate-600">{label}</span>
      {type === 'textarea' ? (
        <textarea className={`${inputClass} min-h-24 resize-y`} onChange={(event) => setField(key, event.target.value)} placeholder={placeholder} value={form[key] || ''} />
      ) : (
        <input className={inputClass} onChange={(event) => setField(key, event.target.value)} placeholder={placeholder} type={type} value={form[key] || ''} />
      )}
      {hint && <span className="mt-1 block text-[11px] font-medium text-slate-400">{hint}</span>}
    </label>
  )

  const gstOn = isOn(form.show_gst_on_invoice)
  const [businessSection, taxSection, ...restSections] = sections

  return (
    <div className="grid gap-4">
      {/* Sticky action bar */}
      <div className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white/95 px-4 py-3 shadow-sm backdrop-blur">
        <div className="flex items-center gap-2 text-sm font-semibold">
          {isLoading ? (
            <span className="text-slate-400">Loading settings…</span>
          ) : hasChanges ? (
            <><span className="h-2 w-2 rounded-full bg-amber-500" /><span className="text-amber-700">You have unsaved changes</span></>
          ) : (
            <><span className="h-2 w-2 rounded-full bg-[#67B529]" /><span className="text-slate-600">All changes saved</span></>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {hasChanges && <ActionButton disabled={isSaving} onClick={discardChanges}>Discard</ActionButton>}
          <ActionButton onClick={() => setIsPreviewOpen(true)}>
            <svg aria-hidden="true" className="h-4 w-4" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" viewBox="0 0 24 24">
              <path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6Z" />
              <circle cx="12" cy="12" r="3" />
            </svg>
            Preview Invoice
          </ActionButton>
          <ActionButton disabled={isSaving || isLoading || !hasChanges} onClick={saveInvoiceSettings} tone="primary">
            {isSaving ? 'Saving…' : 'Save Changes'}
          </ActionButton>
        </div>
      </div>

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_400px]">
        <div className="grid gap-4">
          <SectionCard description={businessSection.description} icon={businessSection.icon} title={businessSection.title}>
            <div className="grid gap-4 sm:grid-cols-2">{businessSection.fields.map(renderField)}</div>
          </SectionCard>

          <SectionCard description="Logo, signature and payment QR printed on every invoice." icon="M4 5h16v14H4ZM8 9h.01M20 15l-5-5L5 19" title="Invoice images">
            <div className="grid gap-3 sm:grid-cols-3">
              {imageFields.map(([key, label, hint]) => (
                <ImageUploadTile
                  hint={hint}
                  isNew={Boolean(uploads[key])}
                  key={key}
                  label={label}
                  onPick={(file) => setUploads((current) => ({ ...current, [key]: file }))}
                  src={imageSrc(key)}
                />
              ))}
            </div>
          </SectionCard>

          <SectionCard description={taxSection.description} icon={taxSection.icon} title={taxSection.title}>
            <label className={`mb-4 flex cursor-pointer items-center justify-between gap-4 rounded-lg border p-4 transition ${gstOn ? 'border-[#67B529]/50 bg-[#F7FCF3]' : 'border-slate-200 bg-slate-50'}`}>
              <span>
                <span className="block text-sm font-bold text-slate-800">Add & show GST on customer invoice</span>
                <span className="mt-0.5 block text-xs font-medium text-slate-500">18% GST is added to the bill (if not already included) and the tax column is shown.</span>
              </span>
              <span className="relative inline-flex shrink-0 items-center">
                <input checked={gstOn} className="peer sr-only" onChange={(event) => setField('show_gst_on_invoice', event.target.checked ? '1' : '0')} type="checkbox" />
                <span className="h-6 w-11 rounded-full bg-slate-300 transition peer-checked:bg-[#67B529] peer-focus-visible:ring-2 peer-focus-visible:ring-[#67B529]/40" />
                <span className="absolute left-0.5 h-5 w-5 rounded-full bg-white shadow transition peer-checked:translate-x-5" />
              </span>
            </label>
            <div className="grid gap-4 sm:grid-cols-2">{taxSection.fields.map(renderField)}</div>
          </SectionCard>

          {restSections.map((section) => (
            <SectionCard description={section.description} icon={section.icon} key={section.id} title={section.title}>
              <div className="grid gap-4 sm:grid-cols-2">{section.fields.map(renderField)}</div>
            </SectionCard>
          ))}
        </div>

        {/* Live mini preview of the real invoice */}
        <aside className="sticky top-20 hidden xl:block">
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
            <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
              <div>
                <p className="text-sm font-black text-slate-800">Live preview</p>
                <p className="text-[11px] font-medium text-slate-500">Updates as you type · sample booking</p>
              </div>
              <button className="text-xs font-bold text-[#2E7D32] hover:underline" onClick={() => setIsPreviewOpen(true)} type="button">Full view</button>
            </div>
            <button
              aria-label="Open full invoice preview"
              className="block max-h-[70vh] w-full overflow-hidden bg-slate-100 p-2 text-left"
              onClick={() => setIsPreviewOpen(true)}
              type="button"
            >
              <div className="pointer-events-none" style={{ width: 800, zoom: 0.47 }}>
                <InvoiceView invoiceSettings={previewSettings} order={sampleOrder} />
              </div>
            </button>
          </div>
        </aside>
      </div>

      {isPreviewOpen && (
        <Modal maxWidth="max-w-4xl" noPadding onClose={() => setIsPreviewOpen(false)} title="Invoice preview (sample booking)">
          <div className="max-h-[78vh] overflow-auto bg-slate-100 p-3 sm:p-5">
            {hasChanges && (
              <p className="mx-auto mb-3 max-w-[794px] rounded-lg bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800 ring-1 ring-amber-200">
                This preview includes unsaved changes. Save to apply them to customer invoices.
              </p>
            )}
            <div className="min-w-[794px]">
              <InvoiceView invoiceSettings={previewSettings} order={sampleOrder} />
            </div>
          </div>
        </Modal>
      )}
    </div>
  )
}

export default InvoiceSettingsView
