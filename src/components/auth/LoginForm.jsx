import useResendCountdown from '../../hooks/useResendCountdown'
import { useState } from 'react'
import { frontendApi } from '../../services/frontendApi'
import { notify } from '../../utils/feedback'

const isEmailValue = (value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value || '').trim())
const isPhoneValue = (value) => String(value || '').replace(/\D+/g, '').length >= 10

// initialLogin / initialName prefill the mobile number and new-account name (e.g. details given to the chatbot).
function LoginForm({ compact = false, initialLogin = '', initialName = '', onLogin, onOpenBecomeProvider }) {
  const [step, setStep] = useState('identifier')
  const [form, setForm] = useState({ login: initialLogin, otp: '' })
  const [onboarding, setOnboarding] = useState({ name: initialName, email: '', phone: '' })
  const [channel, setChannel] = useState('phone')
  const [identifier, setIdentifier] = useState('')
  const [verificationToken, setVerificationToken] = useState('')
  const [fieldErrors, setFieldErrors] = useState({})
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [otpMeta, setOtpMeta] = useState(null)
  const [resendIn, setResendIn] = useResendCountdown()


  const updateForm = (field, value) => {
    setFieldErrors((current) => ({ ...current, [field]: '' }))
    setForm((current) => ({ ...current, [field]: value }))
  }

  const updateOnboarding = (field, value) => {
    setFieldErrors((current) => ({ ...current, [field]: '' }))
    setOnboarding((current) => ({ ...current, [field]: value }))
  }

  const backToIdentifier = () => {
    setStep('identifier')
    setForm((current) => ({ ...current, otp: '' }))
    setOtpMeta(null)
    setFieldErrors({})
    setResendIn(0)
  }

  const sendOtp = async (event) => {
    event?.preventDefault?.()
    const login = form.login.trim()
    if (!login) {
      setFieldErrors({ login: 'Please enter your mobile number or email address.' })
      return
    }
    if (!isEmailValue(login) && !isPhoneValue(login)) {
      setFieldErrors({ login: 'Enter a valid email or 10-digit mobile number.' })
      return
    }

    setIsSubmitting(true)
    setFieldErrors({})

    try {
      if (step === 'identifier') await frontendApi.guestCartCheckIdentifier({ login })
      const response = await frontendApi.guestCartSendOtp({ login })
      setOtpMeta(response)
      setChannel(response.channel || (isEmailValue(login) ? 'email' : 'phone'))
      setIdentifier(login)
      setStep('otp')
      setResendIn(Number(response.resend_after) || 0)
      setForm((current) => ({ ...current, otp: '' }))
      notify(response.message || 'OTP sent', { tone: 'success' })
    } catch (error) {
      if (error.retryAfter) setResendIn(error.retryAfter)
      setFieldErrors({ login: error.errors?.login?.[0] || error.message })
      notify(error.message || 'Unable to continue', { tone: 'error' })
    } finally {
      setIsSubmitting(false)
    }
  }

  const verifyOtp = async (event) => {
    event.preventDefault()
    const cleanOtp = form.otp.trim().replace(/\D/g, '')
    if (cleanOtp.length !== 6) {
      setFieldErrors({ otp: 'Please enter the complete 6-digit OTP.' })
      return
    }

    setIsSubmitting(true)
    setFieldErrors({})

    try {
      const response = await frontendApi.guestCartVerifyOtp({
        login: form.login.trim(),
        otp: cleanOtp,
      })

      if ((response.auth_status === 'authenticated' || response.session?.token) && response.session) {
        notify('Login successful', { tone: 'success' })
        await onLogin?.(response.session)
        return
      }

      if (response.auth_status === 'needs_onboarding') {
        const nextChannel = response.channel || channel
        const nextIdentifier = response.identifier || form.login.trim()
        setVerificationToken(response.verification_token)
        setChannel(nextChannel)
        setIdentifier(nextIdentifier)
        setOnboarding((current) => ({
          ...current,
          email: nextChannel === 'email' ? nextIdentifier : '',
          phone: nextChannel === 'phone' ? nextIdentifier : '',
        }))
        setStep('onboarding')
        return
      }

      setFieldErrors({ otp: 'Unexpected response. Please try again.' })
    } catch (error) {
      setFieldErrors({ otp: error.errors?.otp?.[0] || error.message })
      notify(error.message || 'Invalid OTP', { tone: 'error' })
    } finally {
      setIsSubmitting(false)
    }
  }

  const completeRegistration = async (event) => {
    event.preventDefault()
    const name = onboarding.name.trim()
    const email = onboarding.email.trim()
    const phone = onboarding.phone.trim()
    const nextErrors = {}

    if (!name) nextErrors.name = 'Customer name is required.'
    if (channel === 'phone' && email && !isEmailValue(email)) nextErrors.email = 'Enter a valid email address.'
    if (channel === 'email' && !isPhoneValue(phone)) nextErrors.phone = 'Enter a valid 10-digit mobile number.'
    if (Object.keys(nextErrors).length) {
      setFieldErrors(nextErrors)
      return
    }

    setIsSubmitting(true)
    setFieldErrors({})

    try {
      const response = await frontendApi.guestCartCompleteRegistration({
        verificationToken,
        name,
        email: channel === 'phone' && email ? email : undefined,
        phone: channel === 'email' ? phone : undefined,
      })

      if (response.session?.token) {
        notify('Account created successfully', { tone: 'success' })
        await onLogin?.(response.session)
        return
      }

      setFieldErrors({ name: 'Unable to complete registration. Please try again.' })
    } catch (error) {
      const secondaryKey = channel === 'phone' ? 'email' : 'phone'
      const tokenMsg = error.errors?.verification_token?.[0] || ''
      setFieldErrors({
        name: error.errors?.name?.[0] || '',
        [secondaryKey]: error.errors?.[secondaryKey]?.[0] || '',
      })
      notify(tokenMsg || error.message || 'Unable to complete registration', { tone: 'error' })
      if (tokenMsg) {
        setVerificationToken('')
        backToIdentifier()
      }
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className={compact ? '' : 'w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-xl'}>
      {!compact && (
        <div className="mb-3">
          <p className="text-xs font-bold uppercase tracking-wider text-[#0B3B7A]">Welcome back!</p>
          <h1 className="mt-0.5 text-xl font-black tracking-tight text-[#0B3B7A]">Sign in to continue to KwalityCare</h1>
        </div>
      )}

      {/* OTP Method Flow */}
      {step === 'identifier' && (
        <form className="flex min-h-[188px] flex-col justify-between" onSubmit={sendOtp}>
          <div className="space-y-1.5">
            <IdentifierField
              error={fieldErrors.login}
              onChange={(value) => updateForm('login', value)}
              value={form.login}
            />
            <p className="text-[11px] font-medium text-slate-500">
              We&apos;ll send a secure 6-digit verification code to this contact.
            </p>
          </div>

          <button
            className="group mt-2.5 flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#003F86] px-4 text-sm font-bold tracking-wide text-white shadow-md shadow-[#003F86]/20 transition-all hover:bg-[#0054A6] hover:shadow-lg hover:shadow-[#003F86]/30 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60 disabled:shadow-none"
            disabled={isSubmitting || !form.login.trim()}
            type="submit"
          >
            {isSubmitting ? (
              <>
                <svg className="h-4 w-4 animate-spin text-white" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
                </svg>
                <span>Sending Code...</span>
              </>
            ) : (
              <>
                <span>Get OTP</span>
                <svg className="h-4 w-4 transition-transform group-hover:translate-x-0.5" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M14 5l7 7m0 0l-7 7m7-7H3" />
                </svg>
              </>
            )}
          </button>
        </form>
      )}

      {/* OTP Input Step */}
      {step === 'otp' && (
        <form className="flex min-h-[188px] flex-col justify-between" onSubmit={verifyOtp}>
          <div className="space-y-2.5">
            {/* Destination Info Card */}
            <div className="flex items-center justify-between rounded-xl bg-slate-50 p-2 px-3 ring-1 ring-slate-200/70">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-blue-50 text-[#003F86]">
                  <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 18h.01M8 21h8a2 2 0 002-2V5a2 2 0 00-2-2H8a2 2 0 00-2 2v14a2 2 0 002 2z" />
                  </svg>
                </div>
                <div className="min-w-0 text-left">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Code sent to</p>
                  <p className="truncate text-xs font-bold text-slate-800">{otpMeta?.masked_destination || identifier || form.login}</p>
                </div>
              </div>
              <button
                className="shrink-0 rounded-lg bg-white px-2.5 py-1 text-[11px] font-bold text-[#003F86] shadow-xs ring-1 ring-slate-200 transition hover:bg-slate-50 hover:text-[#0054A6]"
                onClick={backToIdentifier}
                type="button"
              >
                Change
              </button>
            </div>

            <div>
              <label className="block">
                <span className="text-xs font-semibold text-slate-700">Enter 6-digit Code</span>
                <input
                  autoComplete="one-time-code"
                  autoFocus
                  className={`mt-1 h-10 w-full rounded-xl border bg-slate-50/50 px-3 text-center font-mono text-lg font-black tracking-[0.35em] text-slate-900 outline-none transition placeholder:text-xs placeholder:tracking-normal placeholder:font-sans placeholder:text-slate-400 focus:border-[#003F86] focus:bg-white focus:ring-2 focus:ring-[#003F86]/10 ${fieldErrors.otp ? 'border-rose-500 bg-rose-50/20' : 'border-slate-200'}`}
                  inputMode="numeric"
                  maxLength={6}
                  onChange={(event) => updateForm('otp', event.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="• • • • • •"
                  required
                  value={form.otp}
                />
                {fieldErrors.otp && <p className="mt-1 text-xs font-bold text-rose-600">{fieldErrors.otp}</p>}
              </label>

              <div className="mt-1 flex items-center justify-between text-[11px]">
                <span className="font-medium text-slate-500">Didn&apos;t receive code?</span>
                {resendIn > 0 ? (
                  <span className="font-semibold text-slate-400">Resend in {resendIn}s</span>
                ) : (
                  <button
                    className="font-bold text-[#003F86] hover:underline"
                    disabled={isSubmitting}
                    onClick={sendOtp}
                    type="button"
                  >
                    Resend OTP
                  </button>
                )}
              </div>
            </div>
          </div>

          <button
            className="mt-2.5 flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#003F86] px-4 text-sm font-bold tracking-wide text-white shadow-md shadow-[#003F86]/20 transition-all hover:bg-[#0054A6] hover:shadow-lg hover:shadow-[#003F86]/30 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60 disabled:shadow-none"
            disabled={isSubmitting || form.otp.length !== 6}
            type="submit"
          >
            {isSubmitting ? 'Verifying...' : 'Verify OTP'}
          </button>
        </form>
      )}

      {/* Onboarding Step (new users) */}
      {step === 'onboarding' && (
        <form className="flex min-h-[188px] flex-col justify-between" onSubmit={completeRegistration}>
          <div className="space-y-2">
            <label className="block">
              <span className="text-xs font-semibold text-slate-700">Customer Name</span>
              <input
                autoFocus
                className={`mt-1 h-10 w-full rounded-xl border bg-slate-50/50 px-3 text-xs font-medium text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-[#003F86] focus:bg-white focus:ring-2 focus:ring-[#003F86]/10 ${fieldErrors.name ? 'border-rose-500 bg-rose-50/20' : 'border-slate-200'}`}
                onChange={(event) => updateOnboarding('name', event.target.value)}
                placeholder="Your full name"
                type="text"
                value={onboarding.name}
              />
              {fieldErrors.name && <p className="mt-1 text-xs font-bold text-rose-600">{fieldErrors.name}</p>}
            </label>

            <label className="block">
              <span className="text-xs font-semibold text-slate-700">{channel === 'phone' ? 'Verified Mobile' : 'Verified Email'}</span>
              <input
                aria-readonly="true"
                className="mt-1 h-10 w-full cursor-not-allowed rounded-xl border border-slate-200 bg-slate-100 px-3 text-xs font-semibold text-slate-600"
                readOnly
                tabIndex={-1}
                type="text"
                value={identifier}
              />
            </label>

            <label className="block">
              <span className="text-xs font-semibold text-slate-700">{channel === 'phone' ? 'Email Address (optional)' : 'Mobile Number'}</span>
              <input
                className={`mt-1 h-10 w-full rounded-xl border bg-slate-50/50 px-3 text-xs font-medium text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-[#003F86] focus:bg-white focus:ring-2 focus:ring-[#003F86]/10 ${(channel === 'phone' ? fieldErrors.email : fieldErrors.phone) ? 'border-rose-500 bg-rose-50/20' : 'border-slate-200'}`}
                inputMode={channel === 'phone' ? 'email' : 'tel'}
                onChange={(event) => updateOnboarding(channel === 'phone' ? 'email' : 'phone', event.target.value)}
                placeholder={channel === 'phone' ? 'email@example.com (optional)' : '10-digit mobile number'}
                type={channel === 'phone' ? 'email' : 'tel'}
                value={channel === 'phone' ? onboarding.email : onboarding.phone}
              />
              {(channel === 'phone' ? fieldErrors.email : fieldErrors.phone) && (
                <p className="mt-1 text-xs font-bold text-rose-600">{channel === 'phone' ? fieldErrors.email : fieldErrors.phone}</p>
              )}
            </label>
          </div>

          <button
            className="mt-2.5 flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#003F86] px-4 text-sm font-bold tracking-wide text-white shadow-md shadow-[#003F86]/20 transition-all hover:bg-[#0054A6] hover:shadow-lg hover:shadow-[#003F86]/30 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60 disabled:shadow-none"
            disabled={isSubmitting}
            type="submit"
          >
            {isSubmitting ? 'Creating account...' : 'Continue'}
          </button>
        </form>
      )}

      {/* Partner Onboarding Card */}
      {onOpenBecomeProvider && (
        <div className="mt-3 rounded-xl border border-[#A3E9C6] bg-[#EAFBF3] p-2.5 transition hover:border-[#86dfaf]">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-[#00875A] text-white shadow-sm">
                <svg className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M21 13.255A23.931 23.931 0 0112 15c-3.183 0-6.22-.62-9-1.745M16 6V4a2 2 0 00-2-2h-4a2 2 0 00-2 2v2m4 6h.01M5 20h14a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                </svg>
              </div>
              <div className="text-left">
                <p className="text-xs font-bold text-slate-900 leading-tight">Join as Service Partner</p>
                <p className="text-[10px] font-medium text-emerald-700 leading-tight">Get jobs & grow income</p>
              </div>
            </div>
            <button
              className="shrink-0 rounded-lg bg-[#00875A] px-3 py-1.5 text-xs font-bold text-white shadow-sm transition hover:bg-[#00704A] active:scale-[0.98]"
              onClick={onOpenBecomeProvider}
              type="button"
            >
              Join Us →
            </button>
          </div>
        </div>
      )}

      {/* Compact Trust Badges */}
      <div className="mt-3 flex items-center justify-center gap-3 text-[10px] font-semibold text-slate-500">
        <span className="flex items-center gap-1">
          <svg className="h-3 w-3 text-emerald-600" fill="none" stroke="currentColor" strokeWidth="2.2" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
          </svg>
          100% Secure
        </span>
        <span className="text-slate-300">•</span>
        <span className="flex items-center gap-1">
          <svg className="h-3 w-3 text-blue-600" fill="none" stroke="currentColor" strokeWidth="2.2" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
          </svg>
          Data Safe
        </span>
        <span className="text-slate-300">•</span>
        <span className="flex items-center gap-1">
          <svg className="h-3 w-3 text-indigo-600" fill="none" stroke="currentColor" strokeWidth="2.2" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
          </svg>
          Trusted
        </span>
      </div>
    </div>
  )
}

function IdentifierField({ error, onChange, value }) {
  const isPhone = value && !value.includes('@') && /^[\d\s+()-]*$/.test(value)

  return (
    <div>
      <label className="text-xs font-semibold text-slate-700">Mobile Number or Email</label>
      <div className={`mt-1 flex h-10 items-center overflow-hidden rounded-xl border bg-slate-50/50 transition focus-within:border-[#003F86] focus-within:bg-white focus-within:ring-2 focus-within:ring-[#003F86]/10 ${error ? 'border-rose-500 bg-rose-50/20' : 'border-slate-200'}`}>
        {isPhone ? (
          <div className="flex h-full items-center gap-1 border-r border-slate-200 bg-slate-100/70 px-2.5 text-xs font-black text-slate-800">
            <span>🇮🇳</span>
            <span>+91</span>
          </div>
        ) : (
          <div className="flex h-full items-center px-3 text-slate-400">
            <svg className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
            </svg>
          </div>
        )}
        <input
          autoComplete="username"
          className="h-full w-full bg-transparent px-2.5 text-xs font-medium text-slate-900 outline-none placeholder:text-slate-400"
          onChange={(event) => onChange(event.target.value)}
          placeholder="Mobile or Email"
          type="text"
          value={value}
        />
      </div>
      {error && <p className="mt-1 text-xs font-bold text-rose-600">{error}</p>}
    </div>
  )
}

export default LoginForm
