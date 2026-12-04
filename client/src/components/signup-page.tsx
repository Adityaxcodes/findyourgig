'use client'

import { useState, type FormEvent } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowRight, ArrowUpRight, Check, Loader2, Sparkles } from 'lucide-react'
import { OtpVerification } from '@/components/otp-verification'
import { formatE164Phone, mapAuthError, syncProfileWithBackend } from '@/lib/auth'
import { getSupabaseBrowserClient } from '@/lib/supabase/client'

const benefits = ['Discover work that feels like you', 'Meet people who get your craft', 'Make your next move, together']

export default function SignupPage() {
  const router = useRouter()
  const [fullName, setFullName] = useState('')
  const [countryCode, setCountryCode] = useState('+91')
  const [phoneInput, setPhoneInput] = useState('')
  const [e164Phone, setE164Phone] = useState<string | null>(null)
  const [step, setStep] = useState<'form' | 'otp'>('form')
  const [isLoading, setIsLoading] = useState(false)
  const [isResending, setIsResending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [infoMessage, setInfoMessage] = useState<string | null>(null)

  const handleRequestOtp = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    setInfoMessage(null)

    const trimmedName = fullName.trim()
    if (trimmedName.length < 2) {
      setError('Please enter your full name (at least 2 characters).')
      return
    }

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
          shouldCreateUser: true,
          data: {
            full_name: trimmedName,
          },
        },
      })

      if (otpError) {
        const mapped = mapAuthError(otpError, 'signup')
        setError(mapped.message)
        return
      }

      setE164Phone(formatted)
      setStep('otp')
    } catch (err) {
      const mapped = mapAuthError(err, 'signup')
      setError(mapped.message)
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

      await syncProfileWithBackend(data.session.access_token, fullName.trim())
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
          shouldCreateUser: true,
          data: {
            full_name: fullName.trim(),
          },
        },
      })

      if (resendError) {
        const mapped = mapAuthError(resendError, 'signup')
        setError(mapped.message)
        return
      }

      setInfoMessage('A new verification code has been sent.')
    } catch (err) {
      const mapped = mapAuthError(err, 'signup')
      setError(mapped.message)
    } finally {
      setIsResending(false)
    }
  }

  return (
    <main className="signup-shell">
      <header className="signup-header">
        <Link className="brand-lockup" href="/" aria-label="FindYourGig home">
          <span className="brand-mark" aria-hidden="true"><span /><span /><span /></span>
          <span className="brand-name">findyourgig<span>.</span></span>
        </Link>
        <div className="header-note"><span className="online-dot" /> Your next chapter starts here</div>
      </header>

      <div className="signup-layout">
        <section className="signup-story" aria-labelledby="story-heading">
          <div className="story-topline"><Sparkles size={15} strokeWidth={1.8} /> THE WORK IS BETTER TOGETHER</div>
          <h1 id="story-heading">Good things<br />happen when<br /><em>you find your</em><br /><em>people.</em></h1>
          <p className="story-copy">A place for the people behind the work. Find your crew, your next gig, and a little more of what makes it all worth it.</p>
          <ul className="benefit-list">
            {benefits.map((benefit) => <li key={benefit}><span className="benefit-check"><Check size={13} strokeWidth={2.5} /></span>{benefit}</li>)}
          </ul>
          <div className="story-art" aria-hidden="true">
            <div className="art-orbit orbit-one" /><div className="art-orbit orbit-two" />
            <div className="art-sun" />
            <div className="art-note note-one">make<br />something<br /><strong>matter.</strong></div>
            <div className="art-note note-two">✳</div>
            <div className="art-caption">A good place to begin <span>↗</span></div>
          </div>
          <div className="story-footer"><span>BUILT FOR THE DOERS</span><span>01 — 04</span></div>
        </section>

        <section className="signup-panel" aria-labelledby={step === 'form' ? 'signup-heading' : 'otp-heading'}>
          {step === 'form' ? (
            <form onSubmit={handleRequestOtp} noValidate>
              <div className="form-kicker">YOUR PEOPLE ARE OUT THERE</div>
              <h2 id="signup-heading">Find your people.<br /><span>Get started.</span></h2>
              <p className="form-intro">Create your account and make room for what&apos;s next.</p>

              <div className="signup-fields">
                <label className="signup-field" htmlFor="full-name">
                  <span>Full name</span>
                  <input
                    id="full-name"
                    name="full-name"
                    type="text"
                    placeholder="e.g. Alex Morgan"
                    autoComplete="name"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    disabled={isLoading}
                  />
                </label>
                <label className="signup-field" htmlFor="phone-number">
                  <span>Phone number</span>
                  <div className="phone-input-wrap">
                    <select
                      aria-label="Country calling code"
                      name="country-code"
                      value={countryCode}
                      onChange={(e) => setCountryCode(e.target.value)}
                      disabled={isLoading}
                    >
                      <option value="+91">🇮🇳 &nbsp; +91</option>
                      <option value="+1">🇺🇸 &nbsp; +1</option>
                      <option value="+44">🇬🇧 &nbsp; +44</option>
                      <option value="+61">🇦🇺 &nbsp; +61</option>
                    </select>
                    <span className="phone-divider" aria-hidden="true" />
                    <input
                      id="phone-number"
                      name="phone-number"
                      type="tel"
                      placeholder="00000 00000"
                      autoComplete="tel-national"
                      inputMode="tel"
                      value={phoneInput}
                      onChange={(e) => setPhoneInput(e.target.value)}
                      disabled={isLoading}
                    />
                  </div>
                </label>
              </div>

              {error && (
                <p className="auth-error" role="alert">
                  {error}
                </p>
              )}

              <button className="create-account-button" type="submit" disabled={isLoading}>
                <span>{isLoading ? 'Sending code…' : 'Create Account'}</span>
                <span className="button-arrow">
                  {isLoading ? (
                    <Loader2 size={17} strokeWidth={1.8} className="spin-icon" />
                  ) : (
                    <ArrowRight size={17} strokeWidth={1.8} />
                  )}
                </span>
              </button>
              <p className="login-prompt">Already have an account? <Link href="/login">Log in <ArrowUpRight size={13} /></Link></p>
            </form>
          ) : (
            <OtpVerification
              phone={e164Phone || ''}
              variant="signup"
              isVerifying={isLoading}
              isResending={isResending}
              error={error}
              infoMessage={infoMessage}
              onVerify={handleVerifyOtp}
              onResend={handleResendOtp}
              onBack={() => {
                setStep('form')
                setError(null)
                setInfoMessage(null)
              }}
            />
          )}

          <div className="form-bottom-note"><span className="mini-spark">✳</span><span>Made for the ones who make things happen.</span></div>
        </section>
      </div>
      <footer className="page-footer"><span>© FINDYOURGIG 2025</span><span>GOOD WORK. GOOD PEOPLE.</span><a href="#privacy">PRIVACY &amp; TERMS</a></footer>
    </main>
  )
}
