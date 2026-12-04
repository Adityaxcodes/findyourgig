'use client'

import { useState, type FormEvent } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowRight, BriefcaseBusiness, Loader2, Sparkles } from 'lucide-react'
import { OtpVerification } from '@/components/otp-verification'
import { formatE164Phone, mapAuthError, syncProfileWithBackend } from '@/lib/auth'
import { getSupabaseBrowserClient } from '@/lib/supabase/client'

function BrandMark() {
  return (
    <Link className="brand" href="/" aria-label="FindYourGig home">
      <span className="brand-mark" aria-hidden="true">
        <span />
        <span />
        <span />
      </span>
      <span className="brand-name">findyourgig<span>.</span></span>
    </Link>
  )
}

function OpportunityCard() {
  return (
    <div className="opportunity-card" aria-hidden="true">
      <div className="opportunity-topline">
        <span className="opportunity-icon"><BriefcaseBusiness size={17} strokeWidth={1.8} /></span>
        <span className="opportunity-status"><span /> YOUR NEXT CHAPTER</span>
      </div>
      <div className="opportunity-title">Make room<br />for <em>what&apos;s next.</em></div>
      <div className="opportunity-bottom">
        <div className="avatar-stack"><i>R</i><i>A</i><i>M</i><b>+</b></div>
        <span>Good work starts<br />with the right connection.</span>
      </div>
      <span className="card-sparkle"><Sparkles size={21} /></span>
    </div>
  )
}

export function LoginPage() {
  const router = useRouter()
  const [countryCode, setCountryCode] = useState('+91')
  const [phoneInput, setPhoneInput] = useState('')
  const [e164Phone, setE164Phone] = useState<string | null>(null)
  const [step, setStep] = useState<'form' | 'otp'>('form')
  const [isLoading, setIsLoading] = useState(false)
  const [isResending, setIsResending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [isUnregistered, setIsUnregistered] = useState(false)
  const [infoMessage, setInfoMessage] = useState<string | null>(null)

  const handleRequestOtp = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    setIsUnregistered(false)
    setInfoMessage(null)

    const formatted = formatE164Phone(countryCode, phoneInput)
    if (!formatted) {
      setError('Please enter a valid phone number.')
      return
    }

    setIsLoading(true)
    try {
      const supabase = getSupabaseBrowserClient()
      const { error: otpError } = await supabase.auth.signInWithOtp({
        phone: formatted,
        options: {
          shouldCreateUser: false,
        },
      })

      if (otpError) {
        const mapped = mapAuthError(otpError, 'login')
        setError(mapped.message)
        setIsUnregistered(Boolean(mapped.isUnregistered))
        return
      }

      setE164Phone(formatted)
      setStep('otp')
    } catch (err) {
      const mapped = mapAuthError(err, 'login')
      setError(mapped.message)
      setIsUnregistered(Boolean(mapped.isUnregistered))
    } finally {
      setIsLoading(false)
    }
  }

  const handleVerifyOtp = async (token: string) => {
    if (!e164Phone) return
    setError(null)
    setInfoMessage(null)
    setIsLoading(true)

    try {
      const supabase = getSupabaseBrowserClient()
      const { data, error: verifyError } = await supabase.auth.verifyOtp({
        phone: e164Phone,
        token,
        type: 'sms',
      })

      if (verifyError || !data.session) {
        const mapped = mapAuthError(verifyError || new Error('Verification failed.'), 'otp')
        setError(mapped.message)
        return
      }

      // Retrieve or create profile in PostgreSQL (idempotent, no duplicates)
      await syncProfileWithBackend(data.session.access_token)
      const params = new URLSearchParams(window.location.search)
      const redirectedFrom = params.get('redirectedFrom')
      const target =
        redirectedFrom && redirectedFrom.startsWith('/') && !redirectedFrom.startsWith('//')
          ? redirectedFrom
          : '/browse'
      router.push(target)
      router.refresh()
    } catch (err) {
      const mapped = mapAuthError(err, 'otp')
      setError(mapped.message)
    } finally {
      setIsLoading(false)
    }
  }

  const handleResendOtp = async () => {
    if (!e164Phone) return
    setError(null)
    setInfoMessage(null)
    setIsResending(true)

    try {
      const supabase = getSupabaseBrowserClient()
      const { error: resendError } = await supabase.auth.signInWithOtp({
        phone: e164Phone,
        options: {
          shouldCreateUser: false,
        },
      })

      if (resendError) {
        const mapped = mapAuthError(resendError, 'login')
        setError(mapped.message)
        return
      }

      setInfoMessage('A new verification code has been sent.')
    } catch (err) {
      const mapped = mapAuthError(err, 'login')
      setError(mapped.message)
    } finally {
      setIsResending(false)
    }
  }

  return (
    <main className="login-shell">
      <section className="story-panel" aria-label="Find your next opportunity">
        <div className="story-inner">
          <BrandMark />
          <div className="story-copy">
            <p className="eyebrow"><span /> YOUR TALENT. YOUR TERMS.</p>
            <h1>Good things<br />happen when<br />you <em>show up.</em></h1>
            <p className="story-description">A place for the people who make every moment matter — and the opportunities that find them.</p>
            <OpportunityCard />
          </div>
          <p className="story-footer">A better way to find your next gig.</p>
        </div>
        <div className="story-orb story-orb-one" />
        <div className="story-orb story-orb-two" />
      </section>

      <section className="form-panel" aria-labelledby={step === 'form' ? 'welcome-title' : 'otp-heading'}>
        <div className="mobile-brand"><BrandMark /></div>
        <div className="login-content">
          {step === 'form' ? (
            <form onSubmit={handleRequestOtp} noValidate>
              <p className="form-kicker">GOOD TO HAVE YOU BACK</p>
              <h2 id="welcome-title">Welcome back<span>.</span></h2>
              <p className="form-description">Pick up right where you left off. Your next opportunity is waiting.</p>

              <div className="login-fields">
                <label className="field-label" htmlFor="phone">Phone number</label>
                <div className="phone-field">
                  <label className="country-select-label" htmlFor="country-code">Country code</label>
                  <select
                    id="country-code"
                    className="country-select"
                    value={countryCode}
                    onChange={(e) => setCountryCode(e.target.value)}
                    aria-label="Country calling code"
                    disabled={isLoading}
                  >
                    <option value="+91">IN&nbsp; +91</option>
                    <option value="+1">US&nbsp; +1</option>
                    <option value="+44">UK&nbsp; +44</option>
                    <option value="+61">AU&nbsp; +61</option>
                  </select>
                  <span className="field-divider" aria-hidden="true" />
                  <input
                    id="phone"
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel-national"
                    placeholder="Your phone number"
                    value={phoneInput}
                    onChange={(e) => setPhoneInput(e.target.value)}
                    disabled={isLoading}
                  />
                </div>
                <p className="field-hint">We&apos;ll use this number to help you get back into your account.</p>

                {error && (
                  <p className="auth-error" role="alert">
                    {error}{' '}
                    {isUnregistered && (
                      <Link href="/signup" className="auth-error-link">
                        Sign up here →
                      </Link>
                    )}
                  </p>
                )}

                <button className="continue-button" type="submit" disabled={isLoading}>
                  {isLoading ? (
                    <>
                      <Loader2 size={17} strokeWidth={1.8} className="spin-icon" /> Sending code…
                    </>
                  ) : (
                    <>
                      Continue <ArrowRight size={18} strokeWidth={1.8} />
                    </>
                  )}
                </button>
              </div>

              <div className="signup-prompt">New to FindYourGig? <Link href="/signup">Create an account <ArrowRight size={14} /></Link></div>
            </form>
          ) : (
            <OtpVerification
              phone={e164Phone || ''}
              variant="login"
              isVerifying={isLoading}
              isResending={isResending}
              error={error}
              infoMessage={infoMessage}
              onVerify={handleVerifyOtp}
              onResend={handleResendOtp}
              onBack={() => {
                setStep('form')
                setError(null)
                setIsUnregistered(false)
                setInfoMessage(null)
              }}
            />
          )}
        </div>
        <p className="legal-note">By continuing, you agree to our <a href="/terms">Terms</a> and <a href="/privacy">Privacy Policy</a>.</p>
      </section>
    </main>
  )
}
