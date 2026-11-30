// Floating AI assistant + WhatsApp + Call buttons. Numbers come from Admin Settings > contact group (whatsapp, phone).
import ChatbotWidget from './ChatbotWidget'

const digitsOnly = (value) => String(value || '').replace(/\D/g, '')

const toWhatsappNumber = (value) => {
  const digits = digitsOnly(value)
  return digits.length === 10 ? `91${digits}` : digits
}

function FloatingContactButtons({ appSettings = {}, onChatbotCheckout }) {
  const contact = appSettings?.contact || {}
  const phoneValue = contact.phone?.value || ''
  const whatsappValue = contact.whatsapp?.value || phoneValue

  const phoneDigits = digitsOnly(phoneValue)
  const whatsappNumber = toWhatsappNumber(whatsappValue)

  const callHref = `tel:${String(phoneValue).replace(/[^\d+]/g, '')}`
  const whatsappHref = `https://wa.me/${whatsappNumber}?text=${encodeURIComponent('Hi, I need help with a service.')}`

  return (
    <div className="fixed bottom-16 right-4 z-40 flex flex-col gap-3 lg:bottom-6 lg:right-6">
      <ChatbotWidget onCheckout={onChatbotCheckout} />
      {whatsappNumber && (
        <a
          aria-label="Chat on WhatsApp"
          className="flex h-12 w-12 items-center justify-center rounded-full bg-[#25D366] text-white shadow-lg ring-2 ring-white transition hover:scale-110 sm:h-14 sm:w-14"
          href={whatsappHref}
          rel="noopener noreferrer"
          target="_blank"
          title="Chat on WhatsApp"
        >
          <svg className="h-7 w-7 sm:h-8 sm:w-8" fill="currentColor" viewBox="0 0 24 24">
            <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38a9.9 9.9 0 0 0 4.74 1.21h.01c5.46 0 9.91-4.45 9.91-9.91 0-2.65-1.03-5.14-2.9-7.01A9.82 9.82 0 0 0 12.04 2Zm0 18.15h-.01a8.2 8.2 0 0 1-4.18-1.15l-.3-.18-3.12.82.83-3.04-.2-.31a8.2 8.2 0 0 1-1.26-4.38c0-4.54 3.7-8.24 8.25-8.24 2.2 0 4.27.86 5.82 2.42a8.18 8.18 0 0 1 2.41 5.83c0 4.54-3.7 8.23-8.24 8.23Zm4.52-6.16c-.25-.12-1.47-.72-1.69-.81-.23-.08-.39-.12-.56.12-.17.25-.64.81-.78.97-.14.17-.29.19-.54.06-.25-.12-1.05-.39-2-1.23-.74-.66-1.23-1.47-1.38-1.72-.14-.25-.02-.38.11-.5.11-.11.25-.29.37-.43.12-.14.17-.25.25-.41.08-.17.04-.31-.02-.43-.06-.12-.56-1.34-.76-1.84-.2-.48-.4-.42-.56-.43h-.48c-.17 0-.43.06-.66.31-.23.25-.87.85-.87 2.07 0 1.22.89 2.4 1.01 2.56.12.17 1.75 2.67 4.23 3.74.59.26 1.05.41 1.41.52.59.19 1.13.16 1.56.1.48-.07 1.47-.6 1.67-1.18.21-.58.21-1.07.14-1.18-.06-.1-.23-.16-.48-.29Z" />
          </svg>
        </a>
      )}
      {phoneDigits && (
        <a
          aria-label="Call us"
          className="flex h-12 w-12 items-center justify-center rounded-full bg-[#003F86] text-white shadow-lg ring-2 ring-white transition hover:scale-110 sm:h-14 sm:w-14"
          href={callHref}
          title="Call us"
        >
          <svg className="h-6 w-6 sm:h-7 sm:w-7" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
            <path
              d="M22 16.92v3a2 2 0 0 1-2.18 2 19.8 19.8 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.12 4.18 2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92Z"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </a>
      )}
    </div>
  )
}

export default FloatingContactButtons
