'use client'

import { useEffect, useState, type FormEvent } from 'react'
import { ArrowLeft, ArrowRight, Loader2, RefreshCw } from 'lucide-react'

interface OtpVerificationProps {
  target: string
  channel?: 'phone' | 'email'
  variant: 'signup' | 'login'
  isVerifying: boolean
  isResending: boolean
  error: string | null
  infoMessage?: string | null
  onVerify: (token: string) => Promise<void>
  onResend: () => Promise<void>
  onBack: () => void
}

const RESEND_COOLDOWN_SECONDS = 60

export function OtpVerification({
  target,
  channel = 'phone',
  variant,
  isVerifying,
  isResending,
  error,
  infoMessage,
  onVerify,
  onResend,
  onBack,
}: OtpVerificationProps) {
  const [otp, setOtp] = useState('')
  const [countdown, setCountdown] = useState(RESEND_COOLDOWN_SECONDS)

  useEffect(() => {
    if (countdown <= 0) return
    const timer = setInterval(() => {
      setCountdown((prev) => (prev > 0 ? prev - 1 : 0))
    }, 1000)
    return () => clearInterval(timer)
  }, [countdown])

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    const cleanOtp = otp.replace(/\D/g, '')
    if (cleanOtp.length !== 6 || isVerifying) return
    await onVerify(cleanOtp)
  }

  const handleResendClick = async () => {
    if (countdown > 0 || isResending) return
    await onResend()
    setCountdown(RESEND_COOLDOWN_SECONDS)
  }

  return (
    <form className="otp-form" onSubmit={handleSubmit} noValidate>
      <div className="form-kicker">
        {channel === 'email' ? 'VERIFY YOUR EMAIL' : 'VERIFY YOUR NUMBER'}
      </div>
      <h2 id="otp-heading">
        Enter the code<span>.</span>
      </h2>
      <p className={variant === 'signup' ? 'form-intro' : 'form-description'}>
        We sent a 6-digit verification code to <strong>{target}</strong>.
      </p>

      <div className={variant === 'signup' ? 'signup-fields' : 'login-fields'}>
        <label className={variant === 'signup' ? 'signup-field' : 'field-label'} htmlFor="otp-code">
          <span>6-digit verification code</span>
          {variant === 'signup' && (
            <input
              id="otp-code"
              name="otp"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              placeholder="000000"
              className="otp-input"
              value={otp}
              onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
              disabled={isVerifying}
              autoFocus
            />
          )}
        </label>

        {variant === 'login' && (
          <div className="phone-field otp-phone-field">
            <input
              id="otp-code"
              name="otp"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              placeholder="000000"
              className="otp-input"
              value={otp}
              onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
              disabled={isVerifying}
              autoFocus
            />
          </div>
        )}
      </div>

      {error && (
        <p className="auth-error" role="alert">
          {error}
        </p>
      )}

      {infoMessage && !error && (
        <p className="auth-info" role="status">
          {infoMessage}
        </p>
      )}

      {variant === 'signup' ? (
        <button
          className="create-account-button"
          type="submit"
          disabled={isVerifying || otp.length !== 6}
        >
          <span>{isVerifying ? 'Verifying…' : 'Verify & Create Account'}</span>
          <span className="button-arrow">
            {isVerifying ? (
              <Loader2 size={17} strokeWidth={1.8} className="spin-icon" />
            ) : (
              <ArrowRight size={17} strokeWidth={1.8} />
            )}
          </span>
        </button>
      ) : (
        <button
          className="continue-button otp-submit-btn"
          type="submit"
          disabled={isVerifying || otp.length !== 6}
        >
          {isVerifying ? (
            <>
              <Loader2 size={17} strokeWidth={1.8} className="spin-icon" /> Verifying…
            </>
          ) : (
            <>
              Verify &amp; Log in <ArrowRight size={18} strokeWidth={1.8} />
            </>
          )}
        </button>
      )}

      <div className="otp-actions">
        <button
          type="button"
          className="otp-text-btn"
          onClick={handleResendClick}
          disabled={countdown > 0 || isResending}
        >
          <RefreshCw size={12} className={isResending ? 'spin-icon' : ''} />
          {isResending
            ? 'Sending code…'
            : countdown > 0
              ? `Resend code in ${countdown}s`
              : 'Resend code'}
        </button>

        <button
          type="button"
          className="otp-text-btn"
          onClick={onBack}
          disabled={isVerifying}
        >
          <ArrowLeft size={12} /> {channel === 'email' ? 'Change email' : 'Change number'}
        </button>
      </div>
    </form>
  )
}
