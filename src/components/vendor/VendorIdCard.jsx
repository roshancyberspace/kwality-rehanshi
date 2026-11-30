import { useEffect, useRef, useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { buildApiUrl, buildBackendUrl } from '../../config/urls'
import { notify } from '../../utils/feedback'

const formatDate = (value) => {
  if (!value) return 'Not set'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return String(value)
  return date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
}

const CODE39 = {
  '0': 'nnnwwnwnn', '1': 'wnnwnnnnw', '2': 'nnwwnnnnw', '3': 'wnwwnnnnn', '4': 'nnnwwnnnw',
  '5': 'wnnwwnnnn', '6': 'nnwwwnnnn', '7': 'nnnwnnwnw', '8': 'wnnwnnwnn', '9': 'nnwwnnwnn',
  A: 'wnnnnwnnw', B: 'nnwnnwnnw', C: 'wnwnnwnnn', D: 'nnnnwwnnw', E: 'wnnnwwnnn',
  F: 'nnwnwwnnn', G: 'nnnnnwwnw', H: 'wnnnnwwnn', I: 'nnwnnwwnn', J: 'nnnnwwwnn',
  K: 'wnnnnnnww', L: 'nnwnnnnww', M: 'wnwnnnnwn', N: 'nnnnwnnww', O: 'wnnnwnnwn',
  P: 'nnwnwnnwn', Q: 'nnnnnnwww', R: 'wnnnnnwwn', S: 'nnwnnnwwn', T: 'nnnnwnwwn',
  U: 'wwnnnnnnw', V: 'nwwnnnnnw', W: 'wwwnnnnnn', X: 'nwnnwnnnw', Y: 'wwnnwnnnn',
  Z: 'nwwnwnnnn', '-': 'nwnnnnwnw', '.': 'wwnnnnwnn', ' ': 'nwwnnnwnn', '*': 'nwnnwnwnn',
}

function Code39Barcode({ value, height = 44 }) {
  const text = `*${String(value || '').toUpperCase().replace(/[^0-9A-Z.\- ]/g, '')}*`
  const bars = []
  let x = 0
  for (const char of text) {
    const pattern = CODE39[char]
    if (!pattern) continue
    for (let index = 0; index < pattern.length; index += 1) {
      const width = pattern[index] === 'w' ? 3 : 1
      if (index % 2 === 0) bars.push(<rect fill="#111" height={height} key={`${x}-${index}`} width={width} x={x} y="0" />)
      x += width
    }
    x += 1
  }

  return (
    <svg aria-label={`Barcode ${value}`} className="mx-auto block h-9 w-[160px]" preserveAspectRatio="none" viewBox={`0 0 ${x} ${height}`}>
      {bars}
    </svg>
  )
}

function CardWaves() {
  return (
    <svg aria-hidden="true" className="block h-full w-full" preserveAspectRatio="none" viewBox="0 0 320 90">
      <path d="M0 34 C85 -6 170 26 235 46 S300 50 320 30" fill="none" stroke="#67B529" strokeLinecap="round" strokeWidth="16" />
      <path d="M0 50 C80 18 160 40 230 58 S300 62 320 46" fill="none" stroke="#A3D977" strokeLinecap="round" strokeWidth="9" />
      <path d="M0 56 C85 28 170 52 235 68 S300 70 320 58 V90 H0 Z" fill="#0B3B7A" />
    </svg>
  )
}

function CardRow({ label, value }) {
  return (
    <p className="flex gap-2 text-[13px] leading-[1.55]">
      <span className="w-[100px] shrink-0 text-white">{label}</span>
      <span className="min-w-0 [overflow-wrap:anywhere] font-normal text-white">: {value}</span>
    </p>
  )
}

function BackRow({ label, value }) {
  return (
    <p className="flex gap-2">
      <span className="w-[62px] shrink-0 text-slate-500">{label}</span>
      <span className="min-w-0 [overflow-wrap:anywhere] font-semibold">: {value}</span>
    </p>
  )
}

const printStyles = `@media print {
  body * { visibility: hidden !important; }
  .vendor-id-print, .vendor-id-print * { visibility: visible !important; }
  .vendor-id-print { position: absolute; left: 0; top: 0; width: 100%; justify-content: flex-start; }
  .vendor-id-controls { display: none !important; }
  .vendor-id-card { break-inside: avoid; box-shadow: none !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
}`

const CARD_WIDTH = 390
const CARD_GAP = 20
const CARD_HEIGHT = 465

const VIEW_OPTIONS = [
  ['front', 'Front'],
  ['back', 'Back'],
  ['both', 'Front & Back'],
]

// Same authorised signature that is printed on invoices (Invoice Settings), fetched once and shared.
let signaturePromise = null
const loadInvoiceSignature = () => {
  if (!signaturePromise) {
    signaturePromise = fetch(buildApiUrl('invoice-signature'), { headers: { Accept: 'application/json' } })
      .then((response) => (response.ok ? response.json() : null))
      .then((payload) => payload?.data_url || (payload?.path ? buildBackendUrl(payload.path) : ''))
      .catch(() => {
        signaturePromise = null
        return ''
      })
  }
  return signaturePromise
}

// Company contact details from Admin Settings (contact group), fetched once and shared; encoded into the QR code.
let companyContactPromise = null
const loadCompanyContact = () => {
  if (!companyContactPromise) {
    companyContactPromise = fetch(buildApiUrl('company-contact'), { headers: { Accept: 'application/json' } })
      .then((response) => (response.ok ? response.json() : null))
      .catch(() => {
        companyContactPromise = null
        return null
      })
  }
  return companyContactPromise
}

const buildCompanyQrText = (company) => [
  `Company: ${company?.name || 'KwalityCare'}`,
  company?.phone ? `Phone: ${company.phone}` : '',
  company?.email ? `Email: ${company.email}` : '',
  company?.address ? `Address: ${company.address}` : '',
].filter(Boolean).join('\n')

const withTimeout = (promise, ms) => Promise.race([
  promise,
  new Promise((_, reject) => setTimeout(() => reject(new Error('Timed out while generating the ID card PDF.')), ms)),
])

const blobToDataUrl = (blob) => new Promise((resolve, reject) => {
  const reader = new FileReader()
  reader.onloadend = () => resolve(reader.result)
  reader.onerror = reject
  reader.readAsDataURL(blob)
})

// Large uploads make the capture very slow, so shrink the photo to a small square before embedding it.
const downscaleDataUrl = (dataUrl, size = 360) => new Promise((resolve) => {
  const image = new Image()
  image.onload = () => {
    try {
      const canvas = document.createElement('canvas')
      canvas.width = size
      canvas.height = size
      const side = Math.min(image.width, image.height)
      canvas.getContext('2d').drawImage(image, (image.width - side) / 2, (image.height - side) / 2, side, side, 0, 0, size, size)
      resolve(canvas.toDataURL('image/jpeg', 0.9))
    } catch {
      resolve(dataUrl)
    }
  }
  image.onerror = () => resolve('')
  image.src = dataUrl
})

// The photo is served from the backend origin, which may block canvas capture; embed it as a data URL.
async function resolvePhotoDataUrl(url, partnerId) {
  if (!url) return ''
  try {
    const response = await fetch(url, { mode: 'cors' })
    if (response.ok) return await downscaleDataUrl(await blobToDataUrl(await response.blob()))
  } catch {
    // fall through to the API fallback
  }

  try {
    if (partnerId) {
      const response = await fetch(buildApiUrl(`partners/${partnerId}/profile-picture-data`), { headers: { Accept: 'application/json' } })
      if (response.ok) {
        const payload = await response.json()
        if (payload?.data_url) return await downscaleDataUrl(payload.data_url)
      }
    }
  } catch {
    // photo is optional on the PDF
  }

  return ''
}

export default function VendorIdCard({ downloadRef, hideDownload = false, membership = {}, onBusyChange, partner = {}, profilePicture }) {
  const vendorId = membership.id_card_no || `VEN-${String(partner.id || '').padStart(5, '0')}`
  const designation = membership.designation || partner.skill || 'Service Professional'
  const joinDate = membership.member_since || partner.created_at
  const email = String(partner.email || '').trim()
  const phone = String(partner.phone || '').trim() || '-'
  const meta = partner.metadata || {}
  const bloodGroup = meta.blood_group || meta.bloodGroup || ''
  const dob = meta.date_of_birth || meta.dob || ''
  const gender = meta.gender || meta.sex || ''
  const [view, setView] = useState('front')
  const [boxWidth, setBoxWidth] = useState(0)
  const boxRef = useRef(null)

  useEffect(() => {
    const node = boxRef.current
    if (!node) return undefined
    const update = () => setBoxWidth(node.clientWidth)
    update()
    const observer = new ResizeObserver(update)
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  // Side by side needs 2 cards + gap; shrink (never overflow) when the container is narrower.
  const naturalWidth = view === 'both' ? CARD_WIDTH * 2 + CARD_GAP : CARD_WIDTH
  const scale = boxWidth > 0 ? Math.min(1, boxWidth / naturalWidth) : 1
  const initials = partner.name?.slice(0, 2)?.toUpperCase() || 'VN'

  const [signature, setSignature] = useState('')
  const [companyContact, setCompanyContact] = useState(null)
  const [capturing, setCapturing] = useState(false)
  const [capturePhoto, setCapturePhoto] = useState('')
  const captureFrontRef = useRef(null)
  const captureBackRef = useRef(null)

  const downloadPdf = async () => {
    if (capturing) return
    setCapturing(true)
    onBusyChange?.(true)
    try {
      const photo = await resolvePhotoDataUrl(profilePicture, partner.id)
      setCapturePhoto(photo)
      await new Promise((resolve) => setTimeout(resolve, 80))
      await Promise.all([...document.querySelectorAll('.vendor-id-capture img')].map((img) => (
        img.complete ? Promise.resolve() : new Promise((resolve) => { img.onload = resolve; img.onerror = resolve })
      )))
      const [{ toPng }, { jsPDF }] = await Promise.all([import('html-to-image'), import('jspdf')])
      const baseOptions = { backgroundColor: null, cacheBust: false, pixelRatio: 3, style: { boxShadow: 'none' } }
      // Embedding web fonts can stall on slow/blocked font hosts, so fall back to system fonts if it does.
      const capture = async (node) => {
        try {
          return await withTimeout(toPng(node, baseOptions), 15000)
        } catch {
          return withTimeout(toPng(node, { ...baseOptions, skipFonts: true }), 20000)
        }
      }
      const frontPng = await capture(captureFrontRef.current)
      const backPng = await capture(captureBackRef.current)

      const pdf = new jsPDF({ format: 'a4', orientation: 'landscape', unit: 'mm' })
      const cardH = 120
      const cardW = (cardH * CARD_WIDTH) / CARD_HEIGHT
      const gap = 14
      const left = (pdf.internal.pageSize.getWidth() - (cardW * 2 + gap)) / 2
      const top = (pdf.internal.pageSize.getHeight() - cardH) / 2
      pdf.addImage(frontPng, 'PNG', left, top, cardW, cardH)
      pdf.addImage(backPng, 'PNG', left + cardW + gap, top, cardW, cardH)
      pdf.save(`${String(vendorId).replace(/[^\w-]+/g, '_')}-id-card.pdf`)
    } catch (error) {
      notify(error?.message || 'Unable to generate the ID card PDF.', { tone: 'error' })
    } finally {
      setCapturing(false)
      setCapturePhoto('')
      onBusyChange?.(false)
    }
  }

  useEffect(() => {
    let active = true
    loadInvoiceSignature().then((src) => { if (active) setSignature(src) })
    loadCompanyContact().then((company) => { if (active) setCompanyContact(company) })
    return () => { active = false }
  }, [])

  useEffect(() => {
    if (!downloadRef) return undefined
    downloadRef.current = downloadPdf
    return () => { downloadRef.current = null }
  })

  const renderFront = (photo, ref) => (
    <article ref={ref} className="vendor-id-card relative h-[465px] w-[390px] shrink-0 overflow-hidden rounded-[22px] border border-slate-200 bg-white shadow-lg">
        <img alt="KwalityCare" className="absolute left-4 top-4 z-10 h-9 w-auto max-w-[112px] object-contain" src="/logo2.png" />
        <div className="flex flex-col items-center px-6 pt-5">
          <div className="grid h-[92px] w-[92px] place-items-center overflow-hidden rounded-full border-[5px] border-[#67B529] bg-slate-100">
            {photo ? (
              <img alt={partner.name || 'Vendor'} className="h-full w-full object-cover" src={photo} />
            ) : (
              <span className="text-3xl font-black text-slate-500">{initials}</span>
            )}
          </div>
          <h3 className="mt-3 max-w-full break-words text-center text-[26px] font-extrabold leading-tight text-[#0B3B7A]">{partner.name || 'Vendor'}</h3>
          <p className="mt-0.5 line-clamp-2 text-center text-[11px] font-extrabold uppercase leading-[1.35] tracking-wide text-[#3F8F1F]">{designation}</p>
        </div>

        <div className="absolute inset-x-0 top-[194px] h-[90px]">
          <CardWaves />
        </div>
        <div className="absolute inset-x-0 bottom-0 top-[281px] bg-[#0B3B7A]">
          <div className="space-y-0.5 px-7 pt-1.5">
            <CardRow label="ID Number" value={vendorId} />
            <CardRow label="DOB" value={dob ? formatDate(dob) : '-'} />
            <CardRow label="Mobile" value={phone} />
            <CardRow label="Email" value={email || '-'} />
            <div className="pt-1.5 pr-[88px]">
              <CardRow label="Date of Joining" value={formatDate(joinDate)} />
              <CardRow label="Expire at" value={formatDate(membership.valid_until)} />
            </div>
          </div>
          <div className="absolute bottom-3 right-4 rounded-md bg-white p-1">
            <QRCodeSVG bgColor="#FFFFFF" fgColor="#0B3B7A" height={72} level="M" title="KwalityCare contact details" value={buildCompanyQrText(companyContact)} width={72} />
          </div>
        </div>
    </article>
  )

  const renderBack = (ref) => (
    <article ref={ref} className="vendor-id-card relative h-[465px] w-[390px] shrink-0 overflow-hidden rounded-[22px] border border-slate-200 bg-white shadow-lg">
        <div className="relative h-[134px] bg-[#0B3B7A]">
          <div className="flex flex-col items-center px-6 pt-6">
            <img alt="KwalityCare" className="h-12 w-auto object-contain" src="/white-logo.png" />
            <p className="mt-3 text-[13px] font-extrabold uppercase tracking-[0.18em] text-white">KwalityCare</p>
            <p className="mt-1 text-[10px] font-semibold uppercase tracking-widest text-white/70">Trusted home services</p>
          </div>
          <div className="absolute inset-x-0 top-full h-[90px] -translate-y-[2px] rotate-180">
            <CardWaves />
          </div>
        </div>

        <div className="px-7 pt-[84px]">
          <ul className="space-y-2 text-[11.5px] font-semibold leading-snug text-slate-700">
            <li className="flex gap-2"><span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-[#67B529]" />This card is the property of KwalityCare and must be carried while on duty.</li>
            <li className="flex gap-2"><span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-[#67B529]" />If found, please return it to the KwalityCare office or call support.</li>
          </ul>

          <div className="mt-2 flex items-end justify-between gap-3">
            <div className="min-w-0 space-y-0.5 text-[13px] leading-[1.6] text-slate-800">
              <BackRow label="Phone" value={phone} />
              <BackRow label="Blood" value={bloodGroup || '-'} />
              <BackRow label="Sex" value={gender || '-'} />
            </div>
            <div className="w-[120px] shrink-0 text-center">
              <div className="flex h-[38px] items-end justify-center">
                {signature ? <img alt="Authorised signature" className="max-h-[38px] max-w-[120px] object-contain" src={signature} /> : null}
              </div>
              <div className="mx-auto mt-0.5 h-px w-full bg-slate-300" />
              <p className="mt-1 text-[10px] font-semibold text-[#3F8F1F]">Authorised Signatory</p>
            </div>
          </div>
        </div>

        <div className="absolute inset-x-0 bottom-3 px-6 text-center">
          <Code39Barcode value={vendorId} />
          <p className="mt-1 text-[10px] font-bold tracking-[0.25em] text-slate-700">{vendorId}</p>
        </div>
    </article>
  )

  return (
    <div className="vendor-id-print">
      <style>{printStyles}</style>

      <div className="vendor-id-controls mb-4 flex flex-wrap items-center justify-center gap-3">
        <div aria-label="ID card view" className="vendor-id-controls flex w-fit rounded-full bg-slate-100 p-1 ring-1 ring-slate-200" role="group">
        {VIEW_OPTIONS.map(([key, label]) => (
          <button
            aria-pressed={view === key}
            className={`rounded-full px-4 py-1.5 text-xs font-bold transition ${view === key ? 'bg-[#0B3B7A] text-white shadow-sm' : 'text-slate-600 hover:text-slate-900'}`}
            key={key}
            onClick={() => setView(key)}
            type="button"
          >
            {label}
          </button>
        ))}
      </div>
        {!hideDownload && (
        <button
          className="inline-flex items-center gap-1.5 rounded-full bg-[#67B529] px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-[#5CA827] disabled:cursor-wait disabled:opacity-60"
          disabled={capturing}
          onClick={downloadPdf}
          type="button"
        >
          <svg aria-hidden="true" className="h-4 w-4" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.2" viewBox="0 0 24 24">
            <path d="M12 3v12m0 0 4-4m-4 4-4-4M5 21h14" />
          </svg>
          {capturing ? 'Preparing PDF...' : 'Download PDF'}
        </button>
        )}
      </div>

      <div className="flex w-full items-center justify-center" ref={boxRef} style={{ minHeight: CARD_HEIGHT }}>
      <div className="shrink-0" style={{ height: CARD_HEIGHT * scale, width: naturalWidth * scale }}>
      <div className="flex flex-nowrap items-start" style={{ gap: CARD_GAP, transform: `scale(${scale})`, transformOrigin: 'top left', width: naturalWidth }}>
      {/* Front */}
      {view !== 'back' && renderFront(profilePicture)}

      {/* Back */}
      {view !== 'front' && renderBack()}
      </div>
      </div>
      </div>

      {capturing && (
        <div aria-hidden="true" className="vendor-id-capture" style={{ left: -10000, pointerEvents: 'none', position: 'fixed', top: 0 }}>
          <div className="flex gap-5">
            {renderFront(capturePhoto || profilePicture, captureFrontRef)}
            {renderBack(captureBackRef)}
          </div>
        </div>
      )}
    </div>
  )
}
