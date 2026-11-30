import { useState } from 'react'
import PasswordInput from '../common/PasswordInput'
import useResendCountdown from '../../hooks/useResendCountdown'
import { vendorApi } from '../../services/vendorApi'
import { notify } from '../../utils/feedback'

const inputClass = 'w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-semibold text-slate-900 outline-none focus:border-[#003F86]'

function VendorForgotPasswordModal({ initialLogin = '', onClose }) {
  const [step, setStep] = useState('login')
  const [login, setLogin] = useState(initialLogin)
  const [otp, setOtp] = useState('')
  const [password, setPassword] = useState('')
  const [passwordConfirmation, setPasswordConfirmation] = useState('')
  const [resetToken, setResetToken] = useState('')
  const [error, setError] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [resendIn, setResendIn] = useResendCountdown()

  const run = async (task) => {
    setIsLoading(true)
    setError('')
    try {
      await task()
    } catch (requestError) {
      if (requestError.retryAfter) setResendIn(requestError.retryAfter)
      setError(requestError.errors?.otp?.[0] || requestError.errors?.password?.[0] || requestError.message)
    } finally {
      setIsLoading(false)
    }
  }

  const sendOtp = (event) => {
    event?.preventDefault()
    if (resendIn > 0) return
    run(async () => {
      const response = await vendorApi.sendPasswordOtp(login)
      setResendIn(Number(response.resend_after) || 0)
      setOtp('')
      setStep('otp')
      notify(response.message, { tone: 'success' })
    })
  }

  const verifyOtp = (event) => {
    event.preventDefault()
    run(async () => {
      const response = await vendorApi.verifyPasswordOtp(login, otp.trim())
      setResetToken(response.reset_token)
      setStep('password')
    })
  }

  const resetPassword = (event) => {
    event.preventDefault()
    if (password !== passwordConfirmation) {
      setError('Passwords do not match.')
      return
    }
    run(async () => {
      const response = await vendorApi.resetPassword({ login, password, passwordConfirmation, resetToken })
      notify(response.message, { tone: 'success' })
      onClose()
    })
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-slate-900/50 px-4" role="dialog" aria-modal="true">
      <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl">
        <div className="mb-3 flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-extrabold text-slate-900">Reset vendor password</h2>
            <p className="mt-0.5 text-xs font-medium text-slate-500">
              {step === 'login' && 'Enter your registered mobile number or email. We will send an OTP.'}
              {step === 'otp' && 'Enter the 6-digit OTP sent to your registered mobile number / email.'}
              {step === 'password' && 'Choose a new password (minimum 8 characters).'}
            </p>
          </div>
          <button aria-label="Close" className="text-xl font-black leading-none text-slate-400 hover:text-slate-700" onClick={onClose} type="button">×</button>
        </div>

        {step === 'login' && (
          <form className="space-y-3" onSubmit={sendOtp}>
            <input autoFocus className={inputClass} onChange={(event) => setLogin(event.target.value)} placeholder="Mobile number or email" required value={login} />
            <button className="w-full rounded-xl bg-[#003F86] px-4 py-2.5 text-sm font-bold text-white disabled:opacity-60" disabled={isLoading || resendIn > 0} type="submit">
              {resendIn > 0 ? `Try again in ${resendIn}s` : isLoading ? 'Sending...' : 'Send OTP'}
            </button>
          </form>
        )}

        {step === 'otp' && (
          <form className="space-y-3" onSubmit={verifyOtp}>
            <input autoFocus className={`${inputClass} tracking-[0.4em]`} inputMode="numeric" maxLength={6} onChange={(event) => setOtp(event.target.value.replace(/\D/g, ''))} placeholder="000000" required value={otp} />
            <button className="w-full rounded-xl bg-[#003F86] px-4 py-2.5 text-sm font-bold text-white disabled:opacity-60" disabled={isLoading || otp.length !== 6} type="submit">
              {isLoading ? 'Verifying...' : 'Verify OTP'}
            </button>
            <div className="text-center text-xs font-semibold">
              {resendIn > 0 ? (
                <span className="text-slate-400">Resend OTP in {resendIn}s</span>
              ) : (
                <button className="text-[#003F86] underline" disabled={isLoading} onClick={sendOtp} type="button">Resend OTP</button>
              )}
            </div>
          </form>
        )}

        {step === 'password' && (
          <form className="space-y-3" onSubmit={resetPassword}>
            <PasswordInput autoComplete="new-password" className={inputClass} minLength={8} onChange={(event) => setPassword(event.target.value)} placeholder="New password" required value={password} />
            <PasswordInput autoComplete="new-password" className={inputClass} minLength={8} onChange={(event) => setPasswordConfirmation(event.target.value)} placeholder="Confirm new password" required value={passwordConfirmation} />
            <button className="w-full rounded-xl bg-[#003F86] px-4 py-2.5 text-sm font-bold text-white disabled:opacity-60" disabled={isLoading} type="submit">
              {isLoading ? 'Saving...' : 'Change password'}
            </button>
          </form>
        )}

        {error && <p className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">{error}</p>}
      </div>
    </div>
  )
}

export default VendorForgotPasswordModal
