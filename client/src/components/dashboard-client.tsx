'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { LogOut, Phone, ShieldCheck, User } from 'lucide-react'
import { fetchProfileFromBackend, syncProfileWithBackend, type UserProfile } from '@/lib/auth'
import { getSupabaseBrowserClient } from '@/lib/supabase/client'

export function DashboardClient() {
  const router = useRouter()
  const [profile, setProfile] = useState<UserProfile | null>(null)
  const [fallbackPhone, setFallbackPhone] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [loggingOut, setLoggingOut] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let active = true

    async function loadSessionAndProfile() {
      try {
        const supabase = getSupabaseBrowserClient()
        const {
          data: { session },
          error: sessionError,
        } = await supabase.auth.getSession()

        if (sessionError || !session) {
          router.replace('/login')
          return
        }

        if (!active) return
        setFallbackPhone(session.user.phone ?? null)

        try {
          const existing = await fetchProfileFromBackend(session.access_token)
          if (!active) return

          if (existing) {
            setProfile(existing)
          } else {
            const synced = await syncProfileWithBackend(session.access_token)
            if (active) setProfile(synced)
          }
        } catch (apiErr) {
          if (active) {
            setError(
              apiErr instanceof Error
                ? apiErr.message
                : 'Could not load profile from API server.'
            )
          }
        }
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'Authentication error.')
        }
      } finally {
        if (active) setLoading(false)
      }
    }

    loadSessionAndProfile()
    return () => {
      active = false
    }
  }, [router])

  const handleLogout = async () => {
    setLoggingOut(true)
    try {
      const supabase = getSupabaseBrowserClient()
      await supabase.auth.signOut()
      router.push('/login')
      router.refresh()
    } catch {
      setLoggingOut(false)
    }
  }

  return (
    <main className="dashboard-shell">
      <header className="signup-header">
        <Link className="brand-lockup" href="/" aria-label="FindYourGig home">
          <span className="brand-mark" aria-hidden="true">
            <span />
            <span />
            <span />
          </span>
          <span className="brand-name">
            findyourgig<span>.</span>
          </span>
        </Link>

        <button
          type="button"
          className="logout-button"
          onClick={handleLogout}
          disabled={loggingOut}
        >
          <LogOut size={15} />
          <span>{loggingOut ? 'Logging out…' : 'Log out'}</span>
        </button>
      </header>

      <section className="dashboard-content">
        <div className="dashboard-card">
          <div className="form-kicker">AUTHENTICATED SESSION</div>
          <h1>
            Welcome{profile?.fullName ? `, ${profile.fullName}` : ''}
            <span>.</span>
          </h1>
          <p className="dashboard-subtitle">
            You are signed in with verified phone authentication.
          </p>

          {loading ? (
            <p className="dashboard-loading">Loading your profile…</p>
          ) : error ? (
            <p className="auth-error" role="alert">
              {error}
            </p>
          ) : (
            <div className="dashboard-meta">
              <div className="dashboard-meta-item">
                <User size={16} />
                <div>
                  <span className="meta-label">Full Name</span>
                  <strong>{profile?.fullName || 'Member'}</strong>
                </div>
              </div>
              <div className="dashboard-meta-item">
                <Phone size={16} />
                <div>
                  <span className="meta-label">Verified Phone</span>
                  <strong>{profile?.phone || fallbackPhone || 'Verified'}</strong>
                </div>
              </div>
              <div className="dashboard-meta-item">
                <ShieldCheck size={16} />
                <div>
                  <span className="meta-label">Account ID</span>
                  <strong className="meta-id">{profile?.id}</strong>
                </div>
              </div>
            </div>
          )}
        </div>
      </section>
    </main>
  )
}
