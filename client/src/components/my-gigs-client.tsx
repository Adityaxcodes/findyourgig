'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  ArrowLeft,
  Calendar,
  Check,
  Clock,
  Edit3,
  Eye,
  Lock,
  MapPin,
  Plus,
  RotateCcw,
  Trash2,
  Users,
} from 'lucide-react'
import {
  acceptGigApplicationOnBackend,
  closeGigOnBackend,
  confirmGigCompletionOnBackend,
  deleteGigOnBackend,
  DURATION_UNITS,
  fetchGigApplicationsFromBackend,
  fetchMyAssignedGigs,
  fetchMyGigs,
  GIG_CATEGORIES,
  GIG_CATEGORY_LABELS,
  markInProgressOnBackend,
  PAYMENT_TYPE_LABELS,
  PAYMENT_TYPES,
  reopenGigOnBackend,
  removeGigOnBackend,
  updateGigOnBackend,
  updateGigStatusOnBackend,
  type AssignedGigItem,
  type DurationUnit,
  type GigApplicationItem,
  type GigCategory,
  type GigRecord,
  type GigStatus,
  type PaymentType,
  GIG_STATUS_LABELS,
  ACTIVE_STATUSES,
} from '@/lib/gigs'
import { getSupabaseBrowserClient } from '@/lib/supabase/client'

type GigTab = 'ACTIVE' | 'CLOSED' | 'EXPIRED' | 'ARCHIVED' | 'WORK'

function getLocalTodayDate(): string {
  const now = new Date()
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function MyGigsClient() {
  const router = useRouter()

  const [gigs, setGigs] = useState<GigRecord[]>([])
  const [assignedGigs, setAssignedGigs] = useState<AssignedGigItem[]>([])
  const [activeTab, setActiveTab] = useState<GigTab>('ACTIVE')
  const [loading, setLoading] = useState(true)
  const [applicationsByGig, setApplicationsByGig] = useState<Record<string, GigApplicationItem[]>>({})
  const [openAppsGigId, setOpenAppsGigId] = useState<string | null>(null)
  const [loadingAppsGigId, setLoadingAppsGigId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [statusMessage, setStatusMessage] = useState<string | null>(null)
  const [minDate, setMinDate] = useState('')
  const [nowIso, setNowIso] = useState('')
  const [busyId, setBusyId] = useState<string | null>(null)

  // View / Delete / Reopen / Edit inline states
  const [viewingId, setViewingId] = useState<string | null>(null)
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)
  const [reopeningId, setReopeningId] = useState<string | null>(null)
  const [reopenDate, setReopenDate] = useState('')
  const [reopenTime, setReopenTime] = useState('09:00')

  const [editingGig, setEditingGig] = useState<GigRecord | null>(null)
  const [editTitle, setEditTitle] = useState('')
  const [editCategory, setEditCategory] = useState<GigCategory>('DELIVERY_LOGISTICS')
  const [editCustomCategory, setEditCustomCategory] = useState('')
  const [editDescription, setEditDescription] = useState('')
  const [editLocationName, setEditLocationName] = useState('')
  const [editWorkDate, setEditWorkDate] = useState('')
  const [editStartTime, setEditStartTime] = useState('09:00')
  const [editDuration, setEditDuration] = useState('4')
  const [editDurationUnit, setEditDurationUnit] = useState<DurationUnit>('HOURS')
  const [editPaymentType, setEditPaymentType] = useState<PaymentType>('FIXED')
  const [editPaymentAmount, setEditPaymentAmount] = useState('')
  const [editPaymentTerms, setEditPaymentTerms] = useState('')
  const [editSkills, setEditSkills] = useState('')
  const [editExperience, setEditExperience] = useState('')
  const [editInstructions, setEditInstructions] = useState('')

  useEffect(() => {
    let active = true

    async function load() {
      try {
        const supabase = getSupabaseBrowserClient()
        const {
          data: { session },
          error: sessionError,
        } = await supabase.auth.getSession()

        if (sessionError || !session) {
          router.replace('/login?redirectedFrom=/my-gigs')
          return
        }

        const [list, assigned] = await Promise.all([
          fetchMyGigs(session.access_token),
          fetchMyAssignedGigs(session.access_token).catch(() => [] as AssignedGigItem[]),
        ])
        if (!active) return
        setGigs(list)
        setAssignedGigs(assigned)
        setMinDate(getLocalTodayDate())
        setNowIso(new Date().toISOString())
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'Failed to load your gigs.')
        }
      } finally {
        if (active) setLoading(false)
      }
    }

    load()
    return () => {
      active = false
    }
  }, [router])

  const getToken = async (): Promise<string | null> => {
    const supabase = getSupabaseBrowserClient()
    const {
      data: { session },
    } = await supabase.auth.getSession()
    if (!session) {
      router.replace('/login?redirectedFrom=/my-gigs')
      return null
    }
    return session.access_token
  }

  // Counts for tabs
  const activeCount = gigs.filter((g) => ACTIVE_STATUSES.includes(g.status as GigStatus)).length
  const closedCount = gigs.filter((g) => g.status === 'CLOSED').length
  const expiredCount = gigs.filter((g) => g.status === 'EXPIRED').length
  const archivedCount = gigs.filter((g) => g.status === 'REMOVED' || g.status === 'COMPLETED').length

  // Filter gigs by active tab
  const filteredGigs = gigs.filter((g) => {
    switch (activeTab) {
      case 'ACTIVE':
        return ACTIVE_STATUSES.includes(g.status as GigStatus)
      case 'CLOSED':
        return g.status === 'CLOSED'
      case 'EXPIRED':
        return g.status === 'EXPIRED'
      case 'ARCHIVED':
        return g.status === 'REMOVED' || g.status === 'COMPLETED'
      default:
        return false
    }
  })

  const handleClose = async (gig: GigRecord) => {
    setError(null)
    setStatusMessage(null)
    setBusyId(gig.id)
    try {
      const token = await getToken()
      if (!token) return
      const updated = await closeGigOnBackend(token, gig.id)
      setGigs((prev) => prev.map((g) => (g.id === updated.id ? updated : g)))
      setStatusMessage(`Closed "${updated.title}".`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to close gig.')
    } finally {
      setBusyId(null)
    }
  }

  const startReopen = (gig: GigRecord) => {
    setError(null)
    setStatusMessage(null)
    const isPastExpiry = gig.status === 'EXPIRED' || (nowIso ? gig.expiresAt <= nowIso : false)
    if (isPastExpiry) {
      setReopeningId(gig.id)
      setReopenDate(minDate || getLocalTodayDate())
      setReopenTime(gig.startTime.slice(0, 5))
      return
    }
    void submitReopen(gig.id)
  }

  const submitReopen = async (
    gigId: string,
    schedule?: { workDate: string; startTime: string; workTimezone: string }
  ) => {
    setError(null)
    setStatusMessage(null)
    setBusyId(gigId)
    try {
      const token = await getToken()
      if (!token) return
      const updated = await reopenGigOnBackend(token, gigId, schedule)
      setGigs((prev) => prev.map((g) => (g.id === updated.id ? updated : g)))
      setReopeningId(null)
      setStatusMessage(`Reopened "${updated.title}".`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to reopen gig.')
    } finally {
      setBusyId(null)
    }
  }

  const handleMarkInProgress = async (gig: GigRecord) => {
    setError(null)
    setStatusMessage(null)
    setBusyId(gig.id)
    try {
      const token = await getToken()
      if (!token) return
      const updated = await markInProgressOnBackend(token, gig.id)
      setGigs((prev) => prev.map((g) => (g.id === updated.id ? updated : g)))
      setStatusMessage(`Marked "${updated.title}" as In Progress.`) 
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to mark gig as in progress.')
    } finally {
      setBusyId(null)
    }
  }

  const handleRemove = async (gig: GigRecord) => {
    setError(null)
    setStatusMessage(null)
    setBusyId(gig.id)
    try {
      const token = await getToken()
      if (!token) return
      const updated = await removeGigOnBackend(token, gig.id)
      setGigs((prev) => prev.map((g) => (g.id === updated.id ? updated : g)))
      setStatusMessage(`Removed "${updated.title}" from discovery.`) 
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to remove gig.')
    } finally {
      setBusyId(null)
    }
  }

  const handleComplete = async (gig: GigRecord) => {
    setError(null)
    setStatusMessage(null)
    setBusyId(gig.id)
    try {
      const token = await getToken()
      if (!token) return
      const { gig: updated, message } = await confirmGigCompletionOnBackend(token, gig.id)
      setGigs((prev) => prev.map((g) => (g.id === updated.id ? updated : g)))
      setStatusMessage(message)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to confirm completion.')
    } finally {
      setBusyId(null)
    }
  }

  const handleToggleApplicants = async (gigId: string) => {
    if (openAppsGigId === gigId) {
      setOpenAppsGigId(null)
      return
    }
    setOpenAppsGigId(gigId)
    setLoadingAppsGigId(gigId)
    try {
      const token = await getToken()
      if (!token) return
      const apps = await fetchGigApplicationsFromBackend(token, gigId)
      setApplicationsByGig((prev) => ({ ...prev, [gigId]: apps }))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load applicants.')
    } finally {
      setLoadingAppsGigId(null)
    }
  }

  const handleAcceptApplicant = async (gigId: string, applicationId: string) => {
    setError(null)
    setStatusMessage(null)
    setBusyId(gigId)
    try {
      const token = await getToken()
      if (!token) return
      const updatedGig = await acceptGigApplicationOnBackend(token, gigId, applicationId)
      setGigs((prev) => prev.map((g) => (g.id === updatedGig.id ? updatedGig : g)))
      setApplicationsByGig((prev) => ({
        ...prev,
        [gigId]: (prev[gigId] ?? []).map((a) =>
          a.id === applicationId
            ? { ...a, status: 'ACCEPTED' }
            : a.status === 'PENDING'
              ? { ...a, status: 'DECLINED' }
              : a
        ),
      }))
      setStatusMessage(`Worker accepted! "${updatedGig.title}" is now In Progress.`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to accept applicant.')
    } finally {
      setBusyId(null)
    }
  }

  const handleWorkerConfirmCompletion = async (gigId: string) => {
    setError(null)
    setStatusMessage(null)
    setBusyId(gigId)
    try {
      const token = await getToken()
      if (!token) return
      const { gig: updated, message } = await confirmGigCompletionOnBackend(token, gigId)
      setAssignedGigs((prev) =>
        prev.map((item) =>
          item.gig.id === gigId
            ? {
                ...item,
                gig: {
                  ...item.gig,
                  status: updated.status,
                  ownerConfirmedAt: updated.ownerConfirmedAt ?? null,
                  workerConfirmedAt: updated.workerConfirmedAt ?? null,
                  completedAt: updated.completedAt ?? null,
                },
              }
            : item
        )
      )
      setStatusMessage(message)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to confirm completion.')
    } finally {
      setBusyId(null)
    }
  }

  const handleReopenToOpen = async (gig: GigRecord) => {
    setError(null)
    setStatusMessage(null)
    setBusyId(gig.id)
    try {
      const token = await getToken()
      if (!token) return
      const updated = await updateGigStatusOnBackend(token, gig.id, 'OPEN')
      setGigs((prev) => prev.map((g) => (g.id === updated.id ? updated : g)))
      setStatusMessage(`Reopened "${updated.title}" as Open.`) 
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to reopen gig.')
    } finally {
      setBusyId(null)
    }
  }

  const handleDelete = async (gig: GigRecord) => {
    setError(null)
    setStatusMessage(null)
    setBusyId(gig.id)
    try {
      const token = await getToken()
      if (!token) return
      await deleteGigOnBackend(token, gig.id)
      setGigs((prev) => prev.filter((g) => g.id !== gig.id))
      setConfirmDeleteId(null)
      setStatusMessage(`Deleted "${gig.title}".`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete gig.')
    } finally {
      setBusyId(null)
    }
  }

  const startEdit = (gig: GigRecord) => {
    setError(null)
    setStatusMessage(null)
    setEditingGig(gig)
    setEditTitle(gig.title)
    setEditCategory(gig.category)
    setEditCustomCategory(gig.customCategory ?? '')
    setEditDescription(gig.description)
    setEditLocationName(gig.locationName)
    setEditWorkDate(gig.workDate)
    setEditStartTime(gig.startTime.slice(0, 5))
    setEditDuration(String(Number(gig.duration)))
    setEditDurationUnit(gig.durationUnit)
    setEditPaymentType(gig.paymentType)
    setEditPaymentAmount(gig.paymentAmount ? String(Number(gig.paymentAmount)) : '')
    setEditPaymentTerms(gig.paymentTerms ?? '')
    setEditSkills((gig.requiredSkills ?? []).join(', '))
    setEditExperience(gig.experience ?? '')
    setEditInstructions(gig.additionalInstructions ?? '')
  }

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editingGig) return

    setError(null)
    setStatusMessage(null)
    setBusyId(editingGig.id)

    try {
      const token = await getToken()
      if (!token) return

      const skillsArray = editSkills
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)

      const updated = await updateGigOnBackend(token, editingGig.id, {
        title: editTitle.trim(),
        description: editDescription.trim(),
        category: editCategory,
        customCategory: editCategory === 'OTHER' ? editCustomCategory.trim() : null,
        locationName: editLocationName.trim(),
        workDate: editWorkDate,
        startTime: editStartTime,
        duration: Number(editDuration),
        durationUnit: editDurationUnit,
        paymentType: editPaymentType,
        paymentAmount:
          editPaymentType === 'NEGOTIABLE' ? null : Number(editPaymentAmount),
        paymentTerms: editPaymentTerms.trim() || null,
        requiredSkills: skillsArray.length > 0 ? skillsArray : null,
        experience: editExperience.trim() || null,
        additionalInstructions: editInstructions.trim() || null,
      })

      setGigs((prev) => prev.map((g) => (g.id === updated.id ? updated : g)))
      setEditingGig(null)
      setStatusMessage(`Updated "${updated.title}".`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update gig.')
    } finally {
      setBusyId(null)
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

        <div className="dashboard-header-actions">
          <Link href="/browse" className="profile-secondary-btn">
            <span>Browse Gigs</span>
          </Link>
          <Link href="/create-gig" className="profile-secondary-btn">
            <Plus size={14} />
            <span>Create Gig</span>
          </Link>
          <Link href="/chat" className="profile-secondary-btn">
            <span>Messages</span>
          </Link>
          <Link href="/profile" className="logout-button">
            <ArrowLeft size={15} />
            <span>Profile</span>
          </Link>
        </div>
      </header>

      <section className="gig-form-section">
        <div className="my-gigs-wrap">
          <div className="my-gigs-head">
            <div>
              <div className="form-kicker">CREATOR WORKSPACE</div>
              <h1>
                My Gigs<span>.</span>
              </h1>
              <p className="dashboard-subtitle">
                Manage your open, manually closed, and expired listings.
              </p>
            </div>

            <div className="my-gigs-tabs" role="tablist" aria-label="Gig status tabs">
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'ACTIVE'}
                className={`my-gigs-tab ${activeTab === 'ACTIVE' ? 'is-active' : ''}`}
                onClick={() => setActiveTab('ACTIVE')}
              >
                Active ({activeCount})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'CLOSED'}
                className={`my-gigs-tab ${activeTab === 'CLOSED' ? 'is-active' : ''}`}
                onClick={() => setActiveTab('CLOSED')}
              >
                Closed ({closedCount})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'EXPIRED'}
                className={`my-gigs-tab ${activeTab === 'EXPIRED' ? 'is-active' : ''}`}
                onClick={() => setActiveTab('EXPIRED')}
              >
                Expired ({expiredCount})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'ARCHIVED'}
                className={`my-gigs-tab ${activeTab === 'ARCHIVED' ? 'is-active' : ''}`}
                onClick={() => setActiveTab('ARCHIVED')}
              >
                Archived ({archivedCount})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'WORK'}
                className={`my-gigs-tab ${activeTab === 'WORK' ? 'is-active' : ''}`}
                onClick={() => setActiveTab('WORK')}
              >
                My Work ({assignedGigs.length})
              </button>
            </div>
          </div>

          {error && (
            <p className="auth-error" role="alert">
              {error}
            </p>
          )}
          {statusMessage && (
            <p className="auth-info" role="status">
              {statusMessage}
            </p>
          )}

          {editingGig && (
            <div className="gig-form-card my-gigs-edit-panel">
              <div className="my-gigs-edit-head">
                <h2>Edit Gig: {editingGig.title}</h2>
                <button
                  type="button"
                  className="profile-secondary-btn"
                  onClick={() => setEditingGig(null)}
                >
                  Cancel
                </button>
              </div>
              <form className="gig-form" onSubmit={handleSaveEdit}>
                <label className="profile-field">
                  <span className="meta-label">Title *</span>
                  <div className="profile-input-wrap">
                    <input
                      type="text"
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                      maxLength={150}
                      required
                    />
                  </div>
                </label>

                <div className="gig-two-col">
                  <label className="profile-field">
                    <span className="meta-label">Category *</span>
                    <select
                      className="gig-select"
                      value={editCategory}
                      onChange={(e) => {
                        const next = e.target.value as GigCategory
                        setEditCategory(next)
                        if (next !== 'OTHER') setEditCustomCategory('')
                      }}
                    >
                      {GIG_CATEGORIES.map((cat) => (
                        <option key={cat} value={cat}>
                          {GIG_CATEGORY_LABELS[cat]}
                        </option>
                      ))}
                    </select>
                  </label>
                  {editCategory === 'OTHER' && (
                    <label className="profile-field">
                      <span className="meta-label">Custom Category *</span>
                      <div className="profile-input-wrap">
                        <input
                          type="text"
                          value={editCustomCategory}
                          onChange={(e) => setEditCustomCategory(e.target.value)}
                          maxLength={100}
                          required
                        />
                      </div>
                    </label>
                  )}
                </div>

                <label className="profile-field">
                  <span className="meta-label">Description *</span>
                  <textarea
                    className="gig-textarea"
                    rows={3}
                    value={editDescription}
                    onChange={(e) => setEditDescription(e.target.value)}
                    required
                  />
                </label>

                <label className="profile-field">
                  <span className="meta-label">Work Location *</span>
                  <div className="profile-input-wrap">
                    <input
                      type="text"
                      value={editLocationName}
                      onChange={(e) => setEditLocationName(e.target.value)}
                      maxLength={255}
                      required
                    />
                  </div>
                </label>

                <div className="gig-three-col">
                  <label className="profile-field">
                    <span className="meta-label">Work Date *</span>
                    <div className="profile-input-wrap">
                      <input
                        type="date"
                        min={minDate || undefined}
                        value={editWorkDate}
                        onChange={(e) => setEditWorkDate(e.target.value)}
                        required
                      />
                    </div>
                  </label>
                  <label className="profile-field">
                    <span className="meta-label">Start Time *</span>
                    <div className="profile-input-wrap">
                      <input
                        type="time"
                        value={editStartTime}
                        onChange={(e) => setEditStartTime(e.target.value)}
                        required
                      />
                    </div>
                  </label>
                  <label className="profile-field">
                    <span className="meta-label">Duration *</span>
                    <div className="profile-location-row">
                      <div className="profile-input-wrap">
                        <input
                          type="number"
                          step="0.5"
                          min="0.5"
                          value={editDuration}
                          onChange={(e) => setEditDuration(e.target.value)}
                          required
                        />
                      </div>
                      <select
                        className="gig-select"
                        value={editDurationUnit}
                        onChange={(e) =>
                          setEditDurationUnit(e.target.value as DurationUnit)
                        }
                      >
                        {DURATION_UNITS.map((u) => (
                          <option key={u} value={u}>
                            {u === 'HOURS' ? 'Hrs' : 'Days'}
                          </option>
                        ))}
                      </select>
                    </div>
                  </label>
                </div>

                <div className="gig-two-col">
                  <label className="profile-field">
                    <span className="meta-label">Payment Type *</span>
                    <select
                      className="gig-select"
                      value={editPaymentType}
                      onChange={(e) => {
                        const next = e.target.value as PaymentType
                        setEditPaymentType(next)
                        if (next === 'NEGOTIABLE') setEditPaymentAmount('')
                      }}
                    >
                      {PAYMENT_TYPES.map((t) => (
                        <option key={t} value={t}>
                          {PAYMENT_TYPE_LABELS[t]}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="profile-field">
                    <span className="meta-label">Payment Amount (₹)</span>
                    <div className="profile-input-wrap">
                      <input
                        type="number"
                        min="1"
                        step="1"
                        value={editPaymentAmount}
                        onChange={(e) => setEditPaymentAmount(e.target.value)}
                        disabled={editPaymentType === 'NEGOTIABLE'}
                        required={editPaymentType !== 'NEGOTIABLE'}
                      />
                    </div>
                  </label>
                </div>

                <label className="profile-field">
                  <span className="meta-label">Payment Terms</span>
                  <div className="profile-input-wrap">
                    <input
                      type="text"
                      value={editPaymentTerms}
                      onChange={(e) => setEditPaymentTerms(e.target.value)}
                    />
                  </div>
                </label>

                <div className="gig-two-col">
                  <label className="profile-field">
                    <span className="meta-label">Required Skills (comma-separated)</span>
                    <div className="profile-input-wrap">
                      <input
                        type="text"
                        value={editSkills}
                        onChange={(e) => setEditSkills(e.target.value)}
                      />
                    </div>
                  </label>
                  <label className="profile-field">
                    <span className="meta-label">Experience</span>
                    <div className="profile-input-wrap">
                      <input
                        type="text"
                        value={editExperience}
                        onChange={(e) => setEditExperience(e.target.value)}
                      />
                    </div>
                  </label>
                </div>

                <label className="profile-field">
                  <span className="meta-label">Additional Instructions</span>
                  <textarea
                    className="gig-textarea"
                    rows={2}
                    value={editInstructions}
                    onChange={(e) => setEditInstructions(e.target.value)}
                  />
                </label>

                <div className="gig-form-actions">
                  <button
                    type="submit"
                    className="profile-save-btn"
                    disabled={busyId === editingGig.id}
                  >
                    {busyId === editingGig.id ? 'Saving…' : 'Save Changes'}
                  </button>
                </div>
              </form>
            </div>
          )}

          {loading ? (
            <p className="dashboard-loading">Loading your gigs…</p>
          ) : activeTab === 'WORK' ? (
            assignedGigs.length === 0 ? (
              <div className="my-gigs-empty">
                <p>You have not applied to or been assigned any gigs yet.</p>
                <Link href="/browse" className="profile-secondary-btn">
                  <span>Browse Gigs</span>
                </Link>
              </div>
            ) : (
              <div className="my-gigs-list">
                {assignedGigs.map((item) => {
                  const g = item.gig
                  const isBusy = busyId === g.id
                  const canConfirm =
                    g.status === 'IN_PROGRESS' && !g.workerConfirmedAt
                  return (
                    <article key={item.applicationId} className="my-gig-card">
                      <div className="my-gig-top">
                        <div>
                          <span className="gig-preview-badge">
                            Application: {item.applicationStatus}
                          </span>
                          <span
                            className={`gig-status-badge gig-status-${g.status.toLowerCase().replace('_', '-')}`}
                          >
                            {GIG_STATUS_LABELS[g.status as GigStatus]}
                          </span>
                          <h3>{g.title}</h3>
                        </div>
                        <div className="my-gig-pay">
                          {g.paymentType === 'NEGOTIABLE'
                            ? 'Negotiable'
                            : `₹${Number(g.paymentAmount || 0).toLocaleString('en-IN')}`}
                          <span>{PAYMENT_TYPE_LABELS[g.paymentType]}</span>
                        </div>
                      </div>

                      <div className="my-gig-meta">
                        <span>
                          <MapPin size={13} /> {g.locationName}
                        </span>
                        <span>
                          <Calendar size={13} /> {g.workDate} at {g.startTime.slice(0, 5)}
                        </span>
                        <span>
                          Owner:{' '}
                          <Link href={`/users/${g.owner.id}`} className="chat-gig-link">
                            {g.owner.fullName}
                          </Link>
                        </span>
                      </div>

                      {g.status === 'IN_PROGRESS' && g.workerConfirmedAt && (
                        <p className="profile-hint">
                          You confirmed completion. Waiting for owner confirmation.
                        </p>
                      )}
                      {g.status === 'COMPLETED' && (
                        <p className="profile-hint">
                          Completed and confirmed by both parties.
                        </p>
                      )}

                      <div className="my-gig-actions">
                        <Link href={`/gigs/${g.id}`} className="profile-secondary-btn">
                          <Eye size={13} />
                          <span>View Gig</span>
                        </Link>
                        {canConfirm && (
                          <button
                            type="button"
                            className="profile-save-btn gig-chat-btn"
                            onClick={() => void handleWorkerConfirmCompletion(g.id)}
                            disabled={isBusy}
                          >
                            <Check size={13} />
                            <span>{isBusy ? 'Confirming…' : 'Confirm Completion'}</span>
                          </button>
                        )}
                      </div>
                    </article>
                  )
                })}
              </div>
            )
          ) : filteredGigs.length === 0 ? (
            <div className="my-gigs-empty">
              <p>No {activeTab.toLowerCase()} gigs found.</p>
              {activeTab === 'ACTIVE' && (
                <Link href="/create-gig" className="profile-secondary-btn">
                  <Plus size={14} />
                  <span>Publish your first gig</span>
                </Link>
              )}
            </div>
          ) : (
            <div className="my-gigs-list">
              {filteredGigs.map((gig) => {
                const isBusy = busyId === gig.id
                const isViewing = viewingId === gig.id
                const isConfirmDelete = confirmDeleteId === gig.id
                const isReopening = reopeningId === gig.id
                const categoryLabel =
                  gig.category === 'OTHER'
                    ? gig.customCategory || 'Other'
                    : GIG_CATEGORY_LABELS[gig.category]

                return (
                  <article key={gig.id} className="my-gig-card">
                    <div className="my-gig-top">
                      <div>
                        <span className="gig-preview-badge">{categoryLabel}</span>
                        <span className={`gig-status-badge gig-status-${gig.status.toLowerCase().replace('_', '-')}`}>
                          {GIG_STATUS_LABELS[gig.status as GigStatus]}
                        </span>
                        <h3>{gig.title}</h3>
                      </div>
                      <div className="my-gig-pay">
                        {gig.paymentType === 'NEGOTIABLE'
                          ? 'Negotiable'
                          : `₹${Number(gig.paymentAmount || 0).toLocaleString('en-IN')}`}
                        <span>{PAYMENT_TYPE_LABELS[gig.paymentType]}</span>
                      </div>
                    </div>

                    <div className="my-gig-meta">
                      <span>
                        <MapPin size={13} /> {gig.locationName}
                      </span>
                      <span>
                        <Calendar size={13} /> {gig.workDate} at {gig.startTime.slice(0, 5)}
                      </span>
                      <span>
                        <Clock size={13} /> {Number(gig.duration)}{' '}
                        {gig.durationUnit.toLowerCase()}
                      </span>
                    </div>

                    {isViewing && (
                      <div className="my-gig-details">
                        <p>{gig.description}</p>
                        {gig.paymentTerms && (
                          <p>
                            <strong>Payment Terms:</strong> {gig.paymentTerms}
                          </p>
                        )}
                        {gig.requiredSkills && gig.requiredSkills.length > 0 && (
                          <p>
                            <strong>Skills:</strong> {gig.requiredSkills.join(', ')}
                          </p>
                        )}
                        {gig.experience && (
                          <p>
                            <strong>Experience:</strong> {gig.experience}
                          </p>
                        )}
                        {gig.additionalInstructions && (
                          <p>
                            <strong>Instructions:</strong> {gig.additionalInstructions}
                          </p>
                        )}
                      </div>
                    )}

                    {isReopening && (
                      <div className="my-gig-inline-box">
                        <p className="profile-hint">
                          Select a new future work date and start time to reopen this gig:
                        </p>
                        <div className="gig-two-col">
                          <label className="profile-field">
                            <span className="meta-label">New Work Date *</span>
                            <div className="profile-input-wrap">
                              <input
                                type="date"
                                min={minDate || undefined}
                                value={reopenDate}
                                onChange={(e) => setReopenDate(e.target.value)}
                              />
                            </div>
                          </label>
                          <label className="profile-field">
                            <span className="meta-label">Start Time *</span>
                            <div className="profile-input-wrap">
                              <input
                                type="time"
                                value={reopenTime}
                                onChange={(e) => setReopenTime(e.target.value)}
                              />
                            </div>
                          </label>
                        </div>
                        {openAppsGigId === gig.id && (
                      <div className="my-gig-inline-box">
                        <span className="meta-label">Applicants</span>
                        {loadingAppsGigId === gig.id ? (
                          <p className="profile-hint">Loading applicants…</p>
                        ) : (applicationsByGig[gig.id] ?? []).length === 0 ? (
                          <p className="profile-hint">No workers have applied to this gig yet.</p>
                        ) : (
                          <div className="my-gig-applicants-list">
                            {(applicationsByGig[gig.id] ?? []).map((app) => (
                              <div key={app.id} className="my-gig-applicant-row">
                                <div>
                                  <Link
                                    href={`/users/${app.worker.id}`}
                                    className="chat-gig-link"
                                  >
                                    <strong>{app.worker.fullName}</strong>
                                  </Link>
                                  {app.note && (
                                    <p className="profile-hint">{app.note}</p>
                                  )}
                                </div>
                                <div className="my-gig-actions">
                                  <span className="gig-preview-badge">{app.status}</span>
                                  {app.status === 'PENDING' && gig.status === 'OPEN' && (
                                    <button
                                      type="button"
                                      className="profile-save-btn gig-chat-btn"
                                      disabled={isBusy}
                                      onClick={() =>
                                        void handleAcceptApplicant(gig.id, app.id)
                                      }
                                    >
                                      Accept Worker
                                    </button>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    <div className="my-gig-actions">
                          <button
                            type="button"
                            className="profile-secondary-btn"
                            onClick={() => setReopeningId(null)}
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            className="profile-save-btn"
                            disabled={isBusy || !reopenDate}
                            onClick={() =>
                              submitReopen(gig.id, {
                                workDate: reopenDate,
                                startTime: reopenTime,
                                workTimezone: gig.workTimezone,
                              })
                            }
                          >
                            {isBusy ? 'Reopening…' : 'Confirm Reopen'}
                          </button>
                        </div>
                      </div>
                    )}

                    {isConfirmDelete && (
                      <div className="my-gig-inline-box">
                        <p className="profile-hint">
                          Are you sure you want to delete this gig? Deleted gigs cannot be reopened.
                        </p>
                        {openAppsGigId === gig.id && (
                      <div className="my-gig-inline-box">
                        <span className="meta-label">Applicants</span>
                        {loadingAppsGigId === gig.id ? (
                          <p className="profile-hint">Loading applicants…</p>
                        ) : (applicationsByGig[gig.id] ?? []).length === 0 ? (
                          <p className="profile-hint">No workers have applied to this gig yet.</p>
                        ) : (
                          <div className="my-gig-applicants-list">
                            {(applicationsByGig[gig.id] ?? []).map((app) => (
                              <div key={app.id} className="my-gig-applicant-row">
                                <div>
                                  <Link
                                    href={`/users/${app.worker.id}`}
                                    className="chat-gig-link"
                                  >
                                    <strong>{app.worker.fullName}</strong>
                                  </Link>
                                  {app.note && (
                                    <p className="profile-hint">{app.note}</p>
                                  )}
                                </div>
                                <div className="my-gig-actions">
                                  <span className="gig-preview-badge">{app.status}</span>
                                  {app.status === 'PENDING' && gig.status === 'OPEN' && (
                                    <button
                                      type="button"
                                      className="profile-save-btn gig-chat-btn"
                                      disabled={isBusy}
                                      onClick={() =>
                                        void handleAcceptApplicant(gig.id, app.id)
                                      }
                                    >
                                      Accept Worker
                                    </button>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    <div className="my-gig-actions">
                          <button
                            type="button"
                            className="profile-secondary-btn"
                            onClick={() => setConfirmDeleteId(null)}
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            className="my-gig-danger-btn"
                            disabled={isBusy}
                            onClick={() => handleDelete(gig)}
                          >
                            {isBusy ? 'Deleting…' : 'Confirm Delete'}
                          </button>
                        </div>
                      </div>
                    )}

                    {openAppsGigId === gig.id && (
                      <div className="my-gig-inline-box">
                        <span className="meta-label">Applicants</span>
                        {loadingAppsGigId === gig.id ? (
                          <p className="profile-hint">Loading applicants…</p>
                        ) : (applicationsByGig[gig.id] ?? []).length === 0 ? (
                          <p className="profile-hint">No workers have applied to this gig yet.</p>
                        ) : (
                          <div className="my-gig-applicants-list">
                            {(applicationsByGig[gig.id] ?? []).map((app) => (
                              <div key={app.id} className="my-gig-applicant-row">
                                <div>
                                  <Link
                                    href={`/users/${app.worker.id}`}
                                    className="chat-gig-link"
                                  >
                                    <strong>{app.worker.fullName}</strong>
                                  </Link>
                                  {app.note && (
                                    <p className="profile-hint">{app.note}</p>
                                  )}
                                </div>
                                <div className="my-gig-actions">
                                  <span className="gig-preview-badge">{app.status}</span>
                                  {app.status === 'PENDING' && gig.status === 'OPEN' && (
                                    <button
                                      type="button"
                                      className="profile-save-btn gig-chat-btn"
                                      disabled={isBusy}
                                      onClick={() =>
                                        void handleAcceptApplicant(gig.id, app.id)
                                      }
                                    >
                                      Accept Worker
                                    </button>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    <div className="my-gig-actions">
                      <button
                        type="button"
                        className="profile-secondary-btn"
                        onClick={() => setViewingId(isViewing ? null : gig.id)}
                      >
                        <Eye size={13} />
                        <span>{isViewing ? 'Hide' : 'View'}</span>
                      </button>

                      <button
                        type="button"
                        className="profile-secondary-btn"
                        onClick={() => startEdit(gig)}
                        disabled={isBusy}
                      >
                        <Edit3 size={13} />
                        <span>Edit</span>
                      </button>

                      {/* Status-specific actions */}
                      {gig.status === 'OPEN' && (
                        <>
                          <button
                            type="button"
                            className="profile-secondary-btn"
                            onClick={() => void handleToggleApplicants(gig.id)}
                            disabled={isBusy}
                          >
                            <Users size={13} />
                            <span>
                              {openAppsGigId === gig.id ? 'Hide Applicants' : 'Applicants'}
                            </span>
                          </button>
                          <button
                            type="button"
                            className="profile-secondary-btn"
                            onClick={() => handleMarkInProgress(gig)}
                            disabled={isBusy}
                          >
                            <Lock size={13} />
                            <span>Start Work</span>
                          </button>
                          <button
                            type="button"
                            className="profile-secondary-btn"
                            onClick={() => handleClose(gig)}
                            disabled={isBusy}
                          >
                            <Lock size={13} />
                            <span>Close</span>
                          </button>
                          <button
                            type="button"
                            className="profile-secondary-btn"
                            onClick={() => handleRemove(gig)}
                            disabled={isBusy}
                          >
                            <Eye size={13} />
                            <span>Hide</span>
                          </button>
                        </>
                      )}

                      {gig.status === 'IN_PROGRESS' && (
                        <>
                          {gig.workerId ? (
                            gig.ownerConfirmedAt ? (
                              <span className="profile-hint">
                                You confirmed completion (waiting for worker).
                              </span>
                            ) : (
                              <button
                                type="button"
                                className="profile-save-btn gig-chat-btn"
                                onClick={() => handleComplete(gig)}
                                disabled={isBusy}
                              >
                                <Check size={13} />
                                <span>Confirm Completion</span>
                              </button>
                            )
                          ) : (
                            <span className="profile-hint">
                              Accept an applicant before completing.
                            </span>
                          )}
                          <button
                            type="button"
                            className="profile-secondary-btn"
                            onClick={() => handleReopenToOpen(gig)}
                            disabled={isBusy}
                          >
                            <Lock size={13} />
                            <span>Reopen as Open</span>
                          </button>
                          <button
                            type="button"
                            className="profile-secondary-btn"
                            onClick={() => handleRemove(gig)}
                            disabled={isBusy}
                          >
                            <Eye size={13} />
                            <span>Hide</span>
                          </button>
                        </>
                      )}

                      {gig.status === 'CLOSED' && (
                        <>
                          <button
                            type="button"
                            className="profile-secondary-btn"
                            onClick={() => startReopen(gig)}
                            disabled={isBusy}
                          >
                            <RotateCcw size={13} />
                            <span>Reopen</span>
                          </button>
                        </>
                      )}

                      {(gig.status === 'EXPIRED' || gig.status === 'REMOVED') && (
                        <>
                          <button
                            type="button"
                            className="profile-secondary-btn"
                            onClick={() => startReopen(gig)}
                            disabled={isBusy}
                          >
                            <RotateCcw size={13} />
                            <span>Reopen</span>
                          </button>
                        </>
                      )}

                      {/* No actions for COMPLETED */}

                      <button
                        type="button"
                        className="my-gig-danger-btn"
                        onClick={() => setConfirmDeleteId(gig.id)}
                        disabled={isBusy}
                      >
                        <Trash2 size={13} />
                        <span>Delete</span>
                      </button>
                    </div>
                  </article>
                )
              })}
            </div>
          )}
        </div>
      </section>
    </main>
  )
}
