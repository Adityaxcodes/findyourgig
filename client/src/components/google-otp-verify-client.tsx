'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { BriefcaseBusiness, Loader2, ShieldCheck } from 'lucide-react'
import { BrandLogo } from '@/components/brand-logo'
import { OtpVerification } from '@/components/otp-verification'
import { API_BASE_URL, mapAuthError } from '@/lib/auth'
import { getSupabaseBrowserClient } from '@/lib/supabase/client'

export function GoogleOtpVerifyClient() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const nextParam = searchParams.get('next')
  const sendErrorParam = searchParams.get('sendError')
  const safeNextPath =
    nextParam && nextParam.startsWith('/') && !nextParam.startsWith('//')
      ? nextParam
      : '/browse'

  const [checking, setChecking] = useState(true)
  const [email, setEmail] = useState('')
  const [isVerifying, setIsVerifying] = useState(false)
  const [isResending, setIsResending] = useState(false)
  const [error, setError] = useState<string | null>(sendErrorParam)
  const [infoMessage, setInfoMessage] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    async function loadStatus() {
      try {
        const supabase = getSupabaseBrowserClient()
        const {
          data: { session },
        } = await supabase.auth.getSession()

        if (!session) {
          router.replace('/login')
          return
        }

        const res = await fetch(`${API_BASE_URL}/api/auth/google-otp/status`, {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${session.access_token}`,
          },
        })
        const json = await res.json().catch(() => null)
        if (!active) return

        if (!res.ok || !json?.success) {
          router.replace('/login')
          return
        }

        if (!json.data?.required) {
          router.replace(safeNextPath)
          return
        }

        setEmail(json.data?.email || session.user.email || '')
      } catch {
        if (active) {
          setError('Unable to check verification status. Please try again.')
        }
      } finally {
        if (active) {
          setChecking(false)
        }
      }
    }

    void loadStatus()
    return () => {
      active = false
    }
  }, [router, safeNextPath])

  const handleVerifyOtp = async (token: string) => {
    setError(null)
    setInfoMessage(null)
    setIsVerifying(true)

    try {
      const supabase = getSupabaseBrowserClient()
      const {
        data: { session },
      } = await supabase.auth.getSession()

      if (!session) {
        router.replace('/login')
        return
      }

      const res = await fetch(`${API_BASE_URL}/api/auth/google-otp/verify`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({ token }),
      })
      const json = await res.json().catch(() => null)

      if (!res.ok || !json?.success) {
        const mapped = mapAuthError(
          new Error(json?.error || 'Verification failed.'),
          'otp'
        )
        setError(mapped.message)
        return
      }

      const target =
        json.isNewUser || json.needsProfileSetup ? '/profile' : safeNextPath
      window.location.assign(target)
    } catch (err) {
      const mapped = mapAuthError(err, 'otp')
      setError(mapped.message)
    } finally {
      setIsVerifying(false)
    }
  }

  const handleResendOtp = async () => {
    setError(null)
    setInfoMessage(null)
    setIsResending(true)

    try {
      const supabase = getSupabaseBrowserClient()
      const {
        data: { session },
      } = await supabase.auth.getSession()

      if (!session) {
        router.replace('/login')
        return
      }

      const res = await fetch(`${API_BASE_URL}/api/auth/google-otp/send`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({}),
      })
      const json = await res.json().catch(() => null)

      if (!res.ok || !json?.success) {
        const mapped = mapAuthError(
          new Error(json?.error || 'Unable to resend verification code.'),
          'login'
        )
        setError(mapped.message)
        return
      }

      setInfoMessage('A new verification code has been sent to your Google email.')
    } catch (err) {
      const mapped = mapAuthError(err, 'login')
      setError(mapped.message)
    } finally {
      setIsResending(false)
    }
  }

  const handleCancelGoogleAuth = async () => {
    try {
      const supabase = getSupabaseBrowserClient()
      await supabase.auth.signOut()
    } finally {
      router.replace('/login')
      router.refresh()
    }
  }

  return (
    <main className="login-shell">
      <section className="story-panel" aria-label="Email verification step">
        <div className="story-inner">
          <Link className="brand" href="/" aria-label="FindYourGig home">
            <BrandLogo size={32} />
            <span className="brand-name">
              findyourgig<span>.</span>
            </span>
          </Link>
          <div className="story-copy">
            <p className="eyebrow">
              <span /> TWO-STEP SECURITY CHECK
            </p>
            <h1>
              Confirm your
              <br />
              Google
              <br />
              <em>email address.</em>
            </h1>
            <p className="story-description">
              Before entering FindYourGig, verify the 6-digit code sent to your
              Google email address.
            </p>
            <div className="opportunity-card" aria-hidden="true">
              <div className="opportunity-topline">
                <span className="opportunity-icon">
                  <BriefcaseBusiness size={17} strokeWidth={1.8} />
                </span>
                <span className="opportunity-status">
                  <span /> EXTRA PROTECTION
                </span>
              </div>
              <div className="opportunity-title">
                Verified access
                <br />
                for <em>every account.</em>
              </div>
              <div className="opportunity-bottom">
                <ShieldCheck size={16} />
                <span>Your Google identity stays linked to your profile.</span>
              </div>
            </div>
          </div>
          <p className="story-footer">A safer way to connect locally.</p>
        </div>
        <div className="story-orb story-orb-one" />
        <div className="story-orb story-orb-two" />
      </section>

      <section className="form-panel" aria-labelledby="otp-heading">
        <div className="mobile-brand">
          <Link className="brand" href="/" aria-label="FindYourGig home">
            <BrandLogo size={32} />
            <span className="brand-name">
              findyourgig<span>.</span>
            </span>
          </Link>
        </div>
        <div className="login-content">
          {checking ? (
            <div className="browse-state-box">
              <Loader2 size={24} className="spin-icon" />
              <p>Checking verification status…</p>
            </div>
          ) : (
            <OtpVerification
              target={email || 'your Google email'}
              variant="login"
              backLabel="Cancel & sign in another way"
              isVerifying={isVerifying}
              isResending={isResending}
              error={error}
              infoMessage={infoMessage}
              onVerify={handleVerifyOtp}
              onResend={handleResendOtp}
              onBack={() => void handleCancelGoogleAuth()}
            />
          )}
        </div>
      </section>
    </main>
  )
}
