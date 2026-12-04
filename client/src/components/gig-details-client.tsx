'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useParams, useRouter } from 'next/navigation'
import {
  ArrowLeft,
  Calendar,
  Check,
  Clock,
  Copy,
  Loader2,
  MapPin,
  MessageSquare,
  Phone,
  Plus,
  User,
} from 'lucide-react'
import {
  fetchGigDetailsFromBackend,
  GIG_CATEGORY_LABELS,
  GIG_STATUS_LABELS,
  PAYMENT_TYPE_LABELS,
  type GigDetailsRecord,
  type GigStatus,
} from '@/lib/gigs'
import { createOrGetConversation } from '@/lib/chat'
import { getSupabaseBrowserClient } from '@/lib/supabase/client'

export function GigDetailsClient() {
  const router = useRouter()
  const params = useParams<{ id: string }>()
  const gigId = params?.id

  const [gig, setGig] = useState<GigDetailsRecord | null>(null)
  const [notFound, setNotFound] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [startingChat, setStartingChat] = useState(false)
  const [chatError, setChatError] = useState<string | null>(null)

  useEffect(() => {
    let active = true

    async function load() {
      if (!gigId) return

      try {
        const supabase = getSupabaseBrowserClient()
        const {
          data: { session },
        } = await supabase.auth.getSession()

        if (!session) {
          router.replace(`/login?redirectedFrom=/gigs/${gigId}`)
          return
        }

        const result = await fetchGigDetailsFromBackend(session.access_token, gigId)
        if (!active) return

        if (!result) {
          setNotFound(true)
        } else {
          setGig(result)
        }
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'Failed to load gig details.')
        }
      } finally {
        if (active) setLoading(false)
      }
    }

    void load()
    return () => {
      active = false
    }
  }, [gigId, router])

  const handleCopyPhone = async (phone: string) => {
    try {
      await navigator.clipboard.writeText(phone)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      // Fallback ignored if clipboard permission denied
    }
  }

  const handleStartChat = async () => {
    if (!gig || startingChat) return
    setStartingChat(true)
    setChatError(null)

    try {
      const supabase = getSupabaseBrowserClient()
      const {
        data: { session },
      } = await supabase.auth.getSession()

      if (!session) {
        router.replace(`/login?redirectedFrom=/gigs/${gig.id}`)
        return
      }

      const conv = await createOrGetConversation(session.access_token, gig.id)
      router.push(`/chat?conversation=${conv.id}`)
    } catch (err) {
      setChatError(
        err instanceof Error ? err.message : 'Unable to start conversation.'
      )
      setStartingChat(false)
    }
  }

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
              <p className="dashboard-loading">Loading gig details…</p>
            </div>
          ) : notFound ? (
            <div className="gig-form-card my-gigs-empty">
              <h2>Gig unavailable</h2>
              <p>This gig has been deleted or does not exist.</p>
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
          ) : gig ? (
            <article className="gig-details-card">
              {/* Status Banner */}
              {gig.status === 'CLOSED' && (
                <div className="gig-status-banner is-closed" role="status">
                  This gig has been closed by the creator and is no longer accepting inquiries.
                </div>
              )}
              {gig.status === 'EXPIRED' && (
                <div className="gig-status-banner is-expired" role="status">
                  This gig has expired (scheduled work date has passed).
                </div>
              )}
              {gig.status === 'IN_PROGRESS' && (
                <div className="gig-status-banner is-in-progress" role="status">
                  This gig is currently in progress.
                </div>
              )}
              {gig.status === 'REMOVED' && (
                <div className="gig-status-banner is-removed" role="status">
                  This gig has been removed from discovery by the creator.
                </div>
              )}
              {gig.status === 'COMPLETED' && (
                <div className="gig-status-banner is-completed" role="status">
                  This gig has been marked as completed.
                </div>
              )}

              {/* 1. Overview */}
              <div className="gig-details-header">
                <div className="gig-details-badges">
                  <span className="gig-preview-badge">
                    {gig.category === 'OTHER'
                      ? gig.customCategory || 'Other'
                      : GIG_CATEGORY_LABELS[gig.category]}
                  </span>
                  <span className={`gig-status-pill is-${(gig.status as GigStatus).toLowerCase().replace('_', '-')}`}>
                    {GIG_STATUS_LABELS[gig.status as GigStatus]}
                  </span>
                  {gig.isOwnGig && (
                    <span className="browse-own-badge">Your listing</span>
                  )}
                </div>

                <h1>{gig.title}</h1>
                <p className="gig-details-desc">{gig.description}</p>
              </div>

              {/* 2. Work Details & 3. Payment */}
              <div className="gig-details-grid">
                <div className="gig-details-panel">
                  <span className="meta-label">Work Details</span>
                  <ul className="gig-details-list">
                    <li>
                      <MapPin size={14} />
                      <span>{gig.locationName}</span>
                    </li>
                    <li>
                      <Calendar size={14} />
                      <span>
                        {gig.workDate} at {gig.startTime.slice(0, 5)} ({gig.workTimezone})
                      </span>
                    </li>
                    <li>
                      <Clock size={14} />
                      <span>
                        {Number(gig.duration)} {gig.durationUnit.toLowerCase()}
                      </span>
                    </li>
                  </ul>
                </div>

                <div className="gig-details-panel">
                  <span className="meta-label">Payment</span>
                  <div className="gig-details-pay">
                    <strong>
                      {gig.paymentType === 'NEGOTIABLE'
                        ? 'Negotiable'
                        : `₹${Number(gig.paymentAmount || 0).toLocaleString('en-IN')}`}
                    </strong>
                    <span>{PAYMENT_TYPE_LABELS[gig.paymentType]}</span>
                  </div>
                  {gig.paymentTerms && (
                    <p className="gig-details-terms">{gig.paymentTerms}</p>
                  )}
                </div>
              </div>

              {/* 4. Requirements */}
              {(gig.requiredSkills?.length ||
                gig.experience ||
                gig.additionalInstructions) && (
                <div className="gig-details-panel">
                  <span className="meta-label">Requirements & Instructions</span>
                  <div className="gig-details-reqs">
                    {gig.requiredSkills && gig.requiredSkills.length > 0 && (
                      <div>
                        <strong>Required Skills:</strong>{' '}
                        {gig.requiredSkills.join(', ')}
                      </div>
                    )}
                    {gig.experience && (
                      <div>
                        <strong>Experience:</strong> {gig.experience}
                      </div>
                    )}
                    {gig.additionalInstructions && (
                      <div>
                        <strong>Additional Instructions:</strong>{' '}
                        {gig.additionalInstructions}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* 5. Creator & Contact */}
              <div className="gig-details-creator">
                <div className="gig-creator-info">
                  <div className="gig-creator-avatar">
                    {gig.creator.profilePhotoUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={gig.creator.profilePhotoUrl}
                        alt={gig.creator.name}
                      />
                    ) : (
                      <span>{gig.creator.name.charAt(0).toUpperCase()}</span>
                    )}
                  </div>
                  <div>
                    <span className="meta-label">Posted by</span>
                    <strong>{gig.creator.name}</strong>
                  </div>
                </div>

                {gig.isOwnGig ? (
                  <div className="gig-own-actions">
                    <span className="profile-hint">This is your gig listing.</span>
                    <Link href="/my-gigs" className="profile-secondary-btn">
                      Manage in My Gigs
                    </Link>
                  </div>
                ) : gig.status === 'OPEN' || gig.status === 'IN_PROGRESS' ? (
                  <div className="gig-contact-actions-wrap">
                    <div className="gig-contact-actions">
                      <button
                        type="button"
                        className="profile-save-btn gig-chat-btn"
                        onClick={() => void handleStartChat()}
                        disabled={startingChat}
                      >
                        {startingChat ? (
                          <Loader2 size={14} className="spin-icon" />
                        ) : (
                          <MessageSquare size={14} />
                        )}
                        <span>{startingChat ? 'Opening Chat…' : 'Chat with Creator'}</span>
                      </button>
                      {gig.creator.phone && (
                        <>
                          <div className="gig-phone-display">
                            <Phone size={15} />
                            <strong>{gig.creator.phone}</strong>
                          </div>
                          <a
                            href={`tel:${gig.creator.phone}`}
                            className="profile-secondary-btn"
                          >
                            <Phone size={14} />
                            <span>Call Creator</span>
                          </a>
                          <button
                            type="button"
                            className="profile-secondary-btn"
                            onClick={() => void handleCopyPhone(gig.creator.phone!)}
                          >
                            {copied ? <Check size={14} /> : <Copy size={14} />}
                            <span>{copied ? 'Copied!' : 'Copy Number'}</span>
                          </button>
                        </>
                      )}
                    </div>
                    {chatError && (
                      <p className="auth-error" style={{ marginTop: 10 }}>
                        {chatError}
                      </p>
                    )}
                  </div>
                ) : (
                  <span className="profile-hint">
                    Chat and contact are unavailable because this gig is {gig.status.toLowerCase().replace('_', ' ')}.
                  </span>
                )}
              </div>
            </article>
          ) : null}
        </div>
      </section>
    </main>
  )
}
