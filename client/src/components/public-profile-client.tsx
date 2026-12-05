'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useParams, useRouter } from 'next/navigation'
import {
  ArrowLeft,
  Briefcase,
  Calendar,
  CheckCircle2,
  MapPin,
  MessageSquare,
  Plus,
  Star,
  User,
} from 'lucide-react'
import {
  fetchPublicUserProfile,
  type PublicUserProfileResponse,
} from '@/lib/auth'
import { SafetyActions } from '@/components/safety-actions'
import {
  GIG_CATEGORY_LABELS,
  GIG_STATUS_LABELS,
  PAYMENT_TYPE_LABELS,
  type GigCategory,
  type GigStatus,
  type PaymentType,
} from '@/lib/gigs'
import { getSupabaseBrowserClient } from '@/lib/supabase/client'

export function PublicProfileClient() {
  const router = useRouter()
  const params = useParams<{ id: string }>()
  const userId = params?.id

  const [data, setData] = useState<PublicUserProfileResponse | null>(null)
  const [notFound, setNotFound] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let active = true

    async function load() {
      if (!userId) return
      try {
        const supabase = getSupabaseBrowserClient()
        const {
          data: { session },
        } = await supabase.auth.getSession()

        if (!session) {
          router.replace(`/login?redirectedFrom=/users/${userId}`)
          return
        }

        const result = await fetchPublicUserProfile(session.access_token, userId)
        if (!active) return

        if (!result) {
          setNotFound(true)
        } else {
          setData(result)
        }
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'Failed to load profile.')
        }
      } finally {
        if (active) setLoading(false)
      }
    }

    void load()
    return () => {
      active = false
    }
  }, [userId, router])

  return (
    <main className="dashboard-shell">
      <header className="signup-header">
        <Link className="brand-lockup" href="/browse" aria-label="FindYourGig browse">
          <span className="brand-mark" aria-hidden="true">
            <span />
            <span />
            <span />
          </span>
          <span className="brand-name">
            findyourgig<span>.</span>
          </span>
        </Link>

        <nav className="dashboard-header-actions" aria-label="Primary navigation">
          <Link href="/browse" className="profile-secondary-btn">
            <ArrowLeft size={14} />
            <span>Browse Gigs</span>
          </Link>
          <Link href="/create-gig" className="profile-secondary-btn">
            <Plus size={14} />
            <span>Create Gig</span>
          </Link>
          <Link href="/my-gigs" className="profile-secondary-btn">
            <span>My Gigs</span>
          </Link>
          <Link href="/chat" className="profile-secondary-btn">
            <MessageSquare size={14} />
            <span>Messages</span>
          </Link>
          <Link href="/profile" className="logout-button">
            <User size={14} />
            <span>Profile</span>
          </Link>
        </nav>
      </header>

      <section className="gig-form-section">
        <div className="gig-details-wrap">
          {loading ? (
            <div className="gig-form-card">
              <p className="dashboard-loading">Loading profile…</p>
            </div>
          ) : notFound ? (
            <div className="gig-form-card my-gigs-empty">
              <h2>Profile not found</h2>
              <p>This user profile does not exist.</p>
              <Link href="/browse" className="profile-secondary-btn">
                Back to Browse Gigs
              </Link>
            </div>
          ) : error ? (
            <div className="gig-form-card my-gigs-empty">
              <p className="auth-error">{error}</p>
              <Link href="/browse" className="profile-secondary-btn">
                Back to Browse Gigs
              </Link>
            </div>
          ) : data ? (
            <div className="public-profile-stack">
              <article className="gig-details-card">
                <div className="public-profile-head">
                  <div className="public-profile-identity">
                    <div className="profile-avatar-frame">
                      {data.profile.profilePhotoUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={data.profile.profilePhotoUrl}
                          alt={data.profile.fullName}
                          className="profile-avatar-img"
                        />
                      ) : (
                        <span className="profile-avatar-initials">
                          {data.profile.fullName.charAt(0).toUpperCase()}
                        </span>
                      )}
                    </div>
                    <div>
                      <div className="form-kicker">MARKETPLACE PROFILE</div>
                      <h1>{data.profile.fullName}</h1>
                      <div className="public-profile-submeta">
                        {data.profile.locationName && (
                          <span>
                            <MapPin size={13} /> {data.profile.locationName}
                          </span>
                        )}
                        <span>
                          <Calendar size={13} /> Member since{' '}
                          {new Date(data.profile.memberSince).toLocaleDateString([], {
                            month: 'short',
                            year: 'numeric',
                          })}
                        </span>
                      </div>
                    </div>
                  </div>

                  {data.profile.isOwnProfile ? (
                    <Link href="/profile" className="profile-secondary-btn">
                      Edit Profile
                    </Link>
                  ) : (
                    <SafetyActions targetUserId={data.profile.id} />
                  )}
                </div>

                {data.profile.bio ? (
                  <p className="gig-details-desc">{data.profile.bio}</p>
                ) : (
                  <p className="profile-hint">No bio added yet.</p>
                )}

                <div className="public-profile-stats">
                  <div className="gig-details-panel">
                    <span className="meta-label">Rating</span>
                    <div className="public-profile-stat-val">
                      <Star size={16} />
                      <strong>
                        {data.stats.averageRating !== null
                          ? `${data.stats.averageRating.toFixed(1)} (${data.stats.reviewCount})`
                          : 'No reviews yet'}
                      </strong>
                    </div>
                  </div>

                  <div className="gig-details-panel">
                    <span className="meta-label">Completed as Worker</span>
                    <div className="public-profile-stat-val">
                      <CheckCircle2 size={16} />
                      <strong>{data.stats.workerCompletedCount}</strong>
                    </div>
                  </div>

                  <div className="gig-details-panel">
                    <span className="meta-label">Listed as Owner</span>
                    <div className="public-profile-stat-val">
                      <Briefcase size={16} />
                      <strong>{data.stats.ownerListedCount}</strong>
                    </div>
                  </div>
                </div>
              </article>

              {/* Gigs Completed as a Worker */}
              <article className="gig-details-card">
                <div className="form-kicker">WORKER HISTORY</div>
                <h2 className="public-profile-section-title">
                  Gigs completed as a worker
                </h2>
                {data.workerCompletedGigs.length === 0 ? (
                  <p className="profile-hint">
                    No completed worker gigs yet.
                  </p>
                ) : (
                  <div className="public-profile-history-list">
                    {data.workerCompletedGigs.map((g) => (
                      <Link
                        key={g.id}
                        href={`/gigs/${g.id}`}
                        className="public-profile-history-item"
                      >
                        <div>
                          <span className="gig-preview-badge">
                            {g.category === 'OTHER'
                              ? g.customCategory || 'Other'
                              : GIG_CATEGORY_LABELS[g.category as GigCategory] || g.category}
                          </span>
                          <strong>{g.title}</strong>
                          <span className="profile-hint">
                            {g.locationName} • Completed{' '}
                            {g.completedAt
                              ? new Date(g.completedAt).toLocaleDateString()
                              : g.workDate}
                          </span>
                        </div>
                        <span className="public-profile-pay">
                          {g.paymentType === 'NEGOTIABLE'
                            ? 'Negotiable'
                            : `₹${Number(g.paymentAmount || 0).toLocaleString('en-IN')}`}
                        </span>
                      </Link>
                    ))}
                  </div>
                )}
              </article>

              {/* Gigs Listed as an Owner */}
              <article className="gig-details-card">
                <div className="form-kicker">OWNER HISTORY</div>
                <h2 className="public-profile-section-title">
                  Gigs listed as an owner
                </h2>
                {data.ownerListedGigs.length === 0 ? (
                  <p className="profile-hint">
                    No gigs listed yet.
                  </p>
                ) : (
                  <div className="public-profile-history-list">
                    {data.ownerListedGigs.map((g) => (
                      <Link
                        key={g.id}
                        href={`/gigs/${g.id}`}
                        className="public-profile-history-item"
                      >
                        <div>
                          <div className="gig-details-badges">
                            <span className="gig-preview-badge">
                              {g.category === 'OTHER'
                                ? g.customCategory || 'Other'
                                : GIG_CATEGORY_LABELS[g.category as GigCategory] || g.category}
                            </span>
                            {g.status && (
                              <span
                                className={`gig-status-pill is-${g.status.toLowerCase().replace('_', '-')}`}
                              >
                                {GIG_STATUS_LABELS[g.status as GigStatus] || g.status}
                              </span>
                            )}
                          </div>
                          <strong>{g.title}</strong>
                          <span className="profile-hint">
                            {g.locationName} • {g.workDate}
                          </span>
                        </div>
                        <span className="public-profile-pay">
                          {g.paymentType === 'NEGOTIABLE'
                            ? 'Negotiable'
                            : `₹${Number(g.paymentAmount || 0).toLocaleString('en-IN')}`}{' '}
                          <small>
                            {PAYMENT_TYPE_LABELS[g.paymentType as PaymentType] || ''}
                          </small>
                        </span>
                      </Link>
                    ))}
                  </div>
                )}
              </article>

              {/* Received Reviews */}
              <article className="gig-details-card">
                <div className="form-kicker">REPUTATION</div>
                <h2 className="public-profile-section-title">
                  Reviews ({data.stats.reviewCount})
                </h2>
                {!data.reviews || data.reviews.length === 0 ? (
                  <p className="profile-hint">
                    No reviews received yet.
                  </p>
                ) : (
                  <div className="public-profile-history-list">
                    {data.reviews.map((rev) => (
                      <div key={rev.id} className="review-card">
                        <div className="review-card-top">
                          <Link
                            href={`/users/${rev.reviewer.id}`}
                            className="chat-gig-link"
                          >
                            <strong>{rev.reviewer.fullName}</strong>
                          </Link>
                          <div className="rating-stars-display">
                            {[1, 2, 3, 4, 5].map((n) => (
                              <Star
                                key={n}
                                size={13}
                                fill={n <= rev.rating ? '#35402c' : 'none'}
                                stroke="#35402c"
                              />
                            ))}
                          </div>
                        </div>
                        <span className="profile-hint">
                          Gig:{' '}
                          <Link href={`/gigs/${rev.gig.id}`} className="chat-gig-link">
                            {rev.gig.title}
                          </Link>{' '}
                          • {new Date(rev.createdAt).toLocaleDateString()}
                        </span>
                        {rev.comment && (
                          <p className="gig-details-terms">{rev.comment}</p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </article>
            </div>
          ) : null}
        </div>
      </section>
    </main>
  )
}
