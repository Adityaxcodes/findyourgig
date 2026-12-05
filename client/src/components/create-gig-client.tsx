'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowLeft, CheckCircle2, Eye, ShieldAlert } from 'lucide-react'
import {
  LocationAutocomplete,
  type SelectedLocationValue,
} from '@/components/location-autocomplete'
import { reverseGeocodeLabel } from '@/lib/locations'
import {
  createGigOnBackend,
  DURATION_UNITS,
  GIG_CATEGORIES,
  GIG_CATEGORY_LABELS,
  PAYMENT_TYPE_LABELS,
  PAYMENT_TYPES,
  type DurationUnit,
  type GigCategory,
  type GigRecord,
  type PaymentType,
} from '@/lib/gigs'
import { getSupabaseBrowserClient } from '@/lib/supabase/client'

const COMMON_TIMEZONES = [
  'Asia/Kolkata',
  'Asia/Dubai',
  'Asia/Singapore',
  'Europe/London',
  'America/New_York',
  'UTC',
]

function getLocalTodayDate(): string {
  const now = new Date()
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function getDefaultTimezone(): string {
  if (typeof window === 'undefined') return 'Asia/Kolkata'
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata'
  } catch {
    return 'Asia/Kolkata'
  }
}

export function CreateGigClient() {
  const router = useRouter()

  const [checkingAuth, setCheckingAuth] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [createdGig, setCreatedGig] = useState<GigRecord | null>(null)
  const [showPreview, setShowPreview] = useState(false)

  // Section A — Basic Info
  const [title, setTitle] = useState('')
  const [category, setCategory] = useState<GigCategory>('DELIVERY_LOGISTICS')
  const [customCategory, setCustomCategory] = useState('')
  const [description, setDescription] = useState('')

  // Section B — Work Location
  const [selectedLocation, setSelectedLocation] = useState<SelectedLocationValue>({
    label: '',
    latitude: null,
    longitude: null,
  })
  const [locating, setLocating] = useState(false)

  // Section C — Schedule
  const [minDate, setMinDate] = useState('')
  const [workDate, setWorkDate] = useState('')
  const [startTime, setStartTime] = useState('09:00')
  const [duration, setDuration] = useState('4')
  const [durationUnit, setDurationUnit] = useState<DurationUnit>('HOURS')
  const [workTimezone, setWorkTimezone] = useState(getDefaultTimezone)

  // Section D — Payment
  const [paymentType, setPaymentType] = useState<PaymentType>('FIXED')
  const [paymentAmount, setPaymentAmount] = useState('')
  const [paymentTerms, setPaymentTerms] = useState('')

  // Section E — Requirements
  const [skillsText, setSkillsText] = useState('')
  const [experience, setExperience] = useState('')
  const [additionalInstructions, setAdditionalInstructions] = useState('')

  useEffect(() => {
    let active = true
    async function verifySession() {
      try {
        const supabase = getSupabaseBrowserClient()
        const {
          data: { session },
        } = await supabase.auth.getSession()
        if (!session && active) {
          router.replace('/login?redirectedFrom=/create-gig')
          return
        }
        if (active) {
          const today = getLocalTodayDate()
          setMinDate(today)
          setWorkDate((prev) => prev || today)
        }
      } finally {
        if (active) setCheckingAuth(false)
      }
    }
    verifySession()
    return () => {
      active = false
    }
  }, [router])

  const handleUseCurrentLocation = () => {
    if (!navigator.geolocation) {
      setError('Geolocation is not supported by your browser. Please search and select a location from the list.')
      return
    }
    setError(null)
    setLocating(true)
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6))
        const lng = Number(pos.coords.longitude.toFixed(6))
        let label = 'Current Location'
        try {
          const supabase = getSupabaseBrowserClient()
          const {
            data: { session },
          } = await supabase.auth.getSession()
          if (session) {
            label = await reverseGeocodeLabel(session.access_token, lat, lng)
          }
        } catch {
          // Keep 'Current Location' fallback
        }
        setSelectedLocation({
          label,
          latitude: lat,
          longitude: lng,
        })
        setLocating(false)
      },
      () => {
        setError('Could not access device location. Please search and select a valid place from the suggestions.')
        setLocating(false)
      },
      { enableHighAccuracy: false, timeout: 10000 }
    )
  }

  const parsedSkills = skillsText
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)

  const validateClient = (): string | null => {
    if (title.trim().length < 3 || title.trim().length > 150) {
      return 'Gig title must be between 3 and 150 characters.'
    }
    if (category === 'OTHER' && customCategory.trim().length < 2) {
      return 'Please specify a custom category when selecting Other.'
    }
    if (description.trim().length < 10) {
      return 'Description must be at least 10 characters.'
    }
    if (
      selectedLocation.label.trim().length < 2 ||
      selectedLocation.latitude === null ||
      selectedLocation.longitude === null
    ) {
      return 'Please select a valid work location from the suggestions or use your current location.'
    }
    if (!workDate) {
      return 'Please select a work date.'
    }
    if (!startTime) {
      return 'Please select a start time.'
    }
    const dur = Number(duration)
    if (!duration.trim() || Number.isNaN(dur) || dur <= 0) {
      return 'Duration must be greater than 0.'
    }
    if (paymentType !== 'NEGOTIABLE') {
      const amt = Number(paymentAmount)
      if (!paymentAmount.trim() || Number.isNaN(amt) || amt <= 0) {
        return 'Please enter a valid positive payment amount in INR (₹).'
      }
    }
    return null
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)

    const validationError = validateClient()
    if (validationError) {
      setError(validationError)
      return
    }

    setSubmitting(true)
    try {
      const supabase = getSupabaseBrowserClient()
      const {
        data: { session },
      } = await supabase.auth.getSession()

      if (!session) {
        router.replace('/login?redirectedFrom=/create-gig')
        return
      }

      const created = await createGigOnBackend(session.access_token, {
        title: title.trim(),
        description: description.trim(),
        category,
        customCategory: category === 'OTHER' ? customCategory.trim() : null,
        locationName: selectedLocation.label.trim(),
        latitude: selectedLocation.latitude!,
        longitude: selectedLocation.longitude!,
        workDate,
        startTime,
        duration: Number(duration),
        durationUnit,
        workTimezone: workTimezone.trim(),
        paymentType,
        paymentAmount: paymentType === 'NEGOTIABLE' ? null : Number(paymentAmount),
        paymentTerms: paymentTerms.trim() || null,
        requiredSkills: parsedSkills.length > 0 ? parsedSkills : null,
        experience: experience.trim() || null,
        additionalInstructions: additionalInstructions.trim() || null,
      })

      setCreatedGig(created)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to publish gig.')
    } finally {
      setSubmitting(false)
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
          <Link href="/my-gigs" className="profile-secondary-btn">
            <span>My Gigs</span>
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
        <div className="gig-form-card">
          <div className="form-kicker">PUBLISH OPPORTUNITY</div>
          <h1>
            Create a gig<span>.</span>
          </h1>
          <p className="dashboard-subtitle">
            Share clear work details, schedule, and compensation so local workers can reach out.
          </p>

          {checkingAuth ? (
            <p className="dashboard-loading">Checking session…</p>
          ) : createdGig ? (
            <div className="gig-success-box">
              <div className="gig-success-head">
                <CheckCircle2 size={22} />
                <h2>Gig published!</h2>
              </div>
              <p>
                <strong>{createdGig.title}</strong> is now <strong>{createdGig.status}</strong> and
                scheduled for <strong>{createdGig.workDate}</strong> at{' '}
                <strong>{createdGig.locationName}</strong>.
              </p>
              <div className="gig-success-actions">
                <button
                  type="button"
                  className="profile-save-btn"
                  onClick={() => {
                    setCreatedGig(null)
                    setTitle('')
                    setDescription('')
                    setPaymentAmount('')
                    setPaymentTerms('')
                    setSkillsText('')
                    setExperience('')
                    setAdditionalInstructions('')
                    setShowPreview(false)
                  }}
                >
                  Publish Another Gig
                </button>
                <Link href="/my-gigs" className="profile-secondary-btn">
                  View My Gigs
                </Link>
                <Link href="/browse" className="profile-secondary-btn">
                  Browse Gigs
                </Link>
              </div>
            </div>
          ) : (
            <>
              {error && (
                <p className="auth-error" role="alert">
                  {error}
                </p>
              )}

              {showPreview ? (
                <div className="gig-preview-box">
                  <div className="gig-preview-badge">
                    {category === 'OTHER'
                      ? customCategory || 'Other'
                      : GIG_CATEGORY_LABELS[category]}
                  </div>
                  <h2>{title || 'Untitled Gig'}</h2>
                  <p className="gig-preview-desc">{description || 'No description provided.'}</p>

                  <div className="gig-preview-grid">
                    <div>
                      <span className="meta-label">Location</span>
                      <strong>{selectedLocation.label || '—'}</strong>
                    </div>
                    <div>
                      <span className="meta-label">Schedule</span>
                      <strong>
                        {workDate} at {startTime} ({duration} {durationUnit.toLowerCase()})
                      </strong>
                    </div>
                    <div>
                      <span className="meta-label">Payment</span>
                      <strong>
                        {paymentType === 'NEGOTIABLE'
                          ? 'Negotiable'
                          : `₹${paymentAmount || '0'} (${PAYMENT_TYPE_LABELS[paymentType]})`}
                      </strong>
                    </div>
                    <div>
                      <span className="meta-label">Timezone</span>
                      <strong>{workTimezone}</strong>
                    </div>
                  </div>

                  {parsedSkills.length > 0 && (
                    <div className="gig-preview-extra">
                      <span className="meta-label">Required Skills</span>
                      <p>{parsedSkills.join(', ')}</p>
                    </div>
                  )}

                  <div className="gig-form-actions">
                    <button
                      type="button"
                      className="profile-secondary-btn"
                      onClick={() => setShowPreview(false)}
                    >
                      Back to Edit
                    </button>
                    <button
                      type="button"
                      className="profile-save-btn"
                      onClick={handleSubmit}
                      disabled={submitting}
                    >
                      {submitting ? 'Publishing…' : 'Publish Gig'}
                    </button>
                  </div>
                </div>
              ) : (
                <form className="gig-form" onSubmit={handleSubmit}>
                  {/* Section A: Basic Information */}
                  <div className="gig-section">
                    <h2 className="gig-section-title">A. Basic Information</h2>

                    <label className="profile-field">
                      <span className="meta-label">Gig Title *</span>
                      <div className="profile-input-wrap">
                        <input
                          type="text"
                          value={title}
                          onChange={(e) => setTitle(e.target.value)}
                          placeholder="e.g. Event Assistance Required"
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
                          value={category}
                          onChange={(e) => {
                            const next = e.target.value as GigCategory
                            setCategory(next)
                            if (next !== 'OTHER') setCustomCategory('')
                          }}
                        >
                          {GIG_CATEGORIES.map((cat) => (
                            <option key={cat} value={cat}>
                              {GIG_CATEGORY_LABELS[cat]}
                            </option>
                          ))}
                        </select>
                      </label>

                      {category === 'OTHER' && (
                        <label className="profile-field">
                          <span className="meta-label">Custom Category *</span>
                          <div className="profile-input-wrap">
                            <input
                              type="text"
                              value={customCategory}
                              onChange={(e) => setCustomCategory(e.target.value)}
                              placeholder="Describe category"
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
                        rows={4}
                        value={description}
                        onChange={(e) => setDescription(e.target.value)}
                        placeholder="Describe the work, expectations, and what the worker will do."
                        maxLength={5000}
                        required
                      />
                    </label>
                  </div>

                  {/* Section B: Work Location */}
                  <div className="gig-section">
                    <h2 className="gig-section-title">B. Work Location</h2>
                    <p className="profile-hint">
                      Search and select the locality where the work will be performed.
                    </p>

                    <div className="profile-field">
                      <span className="meta-label">Work Locality / Address *</span>
                      <LocationAutocomplete
                        value={selectedLocation}
                        onChange={setSelectedLocation}
                        placeholder="Search locality or city (e.g. Madhapur, Hyderabad)"
                        onUseDeviceLocation={handleUseCurrentLocation}
                        locating={locating}
                        disabled={submitting}
                      />
                    </div>
                  </div>

                  {/* Section C: Schedule */}
                  <div className="gig-section">
                    <h2 className="gig-section-title">C. Schedule</h2>

                    <div className="gig-two-col">
                      <label className="profile-field">
                        <span className="meta-label">Work Date *</span>
                        <div className="profile-input-wrap">
                          <input
                            type="date"
                            min={minDate || undefined}
                            value={workDate}
                            onChange={(e) => setWorkDate(e.target.value)}
                            required
                          />
                        </div>
                      </label>

                      <label className="profile-field">
                        <span className="meta-label">Start Time *</span>
                        <div className="profile-input-wrap">
                          <input
                            type="time"
                            value={startTime}
                            onChange={(e) => setStartTime(e.target.value)}
                            required
                          />
                        </div>
                      </label>
                    </div>

                    <div className="gig-three-col">
                      <label className="profile-field">
                        <span className="meta-label">Duration *</span>
                        <div className="profile-input-wrap">
                          <input
                            type="number"
                            step="0.5"
                            min="0.5"
                            value={duration}
                            onChange={(e) => setDuration(e.target.value)}
                            required
                          />
                        </div>
                      </label>

                      <label className="profile-field">
                        <span className="meta-label">Unit *</span>
                        <select
                          className="gig-select"
                          value={durationUnit}
                          onChange={(e) => setDurationUnit(e.target.value as DurationUnit)}
                        >
                          {DURATION_UNITS.map((unit) => (
                            <option key={unit} value={unit}>
                              {unit === 'HOURS' ? 'Hours' : 'Days'}
                            </option>
                          ))}
                        </select>
                      </label>

                      <label className="profile-field">
                        <span className="meta-label">Work Timezone *</span>
                        <select
                          className="gig-select"
                          value={
                            COMMON_TIMEZONES.includes(workTimezone)
                              ? workTimezone
                              : 'CUSTOM'
                          }
                          onChange={(e) => {
                            if (e.target.value !== 'CUSTOM') {
                              setWorkTimezone(e.target.value)
                            }
                          }}
                        >
                          {COMMON_TIMEZONES.map((tz) => (
                            <option key={tz} value={tz}>
                              {tz}
                            </option>
                          ))}
                          {!COMMON_TIMEZONES.includes(workTimezone) && (
                            <option value="CUSTOM">{workTimezone}</option>
                          )}
                        </select>
                      </label>
                    </div>
                  </div>

                  {/* Section D: Payment */}
                  <div className="gig-section">
                    <h2 className="gig-section-title">D. Payment (INR ₹)</h2>

                    <div className="gig-two-col">
                      <label className="profile-field">
                        <span className="meta-label">Payment Type *</span>
                        <select
                          className="gig-select"
                          value={paymentType}
                          onChange={(e) => {
                            const next = e.target.value as PaymentType
                            setPaymentType(next)
                            if (next === 'NEGOTIABLE') setPaymentAmount('')
                          }}
                        >
                          {PAYMENT_TYPES.map((type) => (
                            <option key={type} value={type}>
                              {PAYMENT_TYPE_LABELS[type]}
                            </option>
                          ))}
                        </select>
                      </label>

                      <label className="profile-field">
                        <span className="meta-label">
                          Payment Amount (₹) {paymentType === 'NEGOTIABLE' ? '(Not required)' : '*'}
                        </span>
                        <div className="profile-input-wrap">
                          <input
                            type="number"
                            step="1"
                            min="1"
                            value={paymentAmount}
                            onChange={(e) => setPaymentAmount(e.target.value)}
                            placeholder={
                              paymentType === 'NEGOTIABLE' ? 'Negotiable' : 'e.g. 800'
                            }
                            disabled={paymentType === 'NEGOTIABLE'}
                            required={paymentType !== 'NEGOTIABLE'}
                          />
                        </div>
                      </label>
                    </div>

                    <label className="profile-field">
                      <span className="meta-label">Payment Terms (Optional)</span>
                      <textarea
                        className="gig-textarea"
                        rows={2}
                        value={paymentTerms}
                        onChange={(e) => setPaymentTerms(e.target.value)}
                        placeholder="e.g. Paid via UPI immediately after completion"
                        maxLength={2000}
                      />
                    </label>
                  </div>

                  {/* Section E: Requirements */}
                  <div className="gig-section">
                    <h2 className="gig-section-title">E. Requirements (Optional)</h2>

                    <label className="profile-field">
                      <span className="meta-label">Required Skills (comma-separated)</span>
                      <div className="profile-input-wrap">
                        <input
                          type="text"
                          value={skillsText}
                          onChange={(e) => setSkillsText(e.target.value)}
                          placeholder="e.g. Communication, Driving, Basic English"
                        />
                      </div>
                    </label>

                    <label className="profile-field">
                      <span className="meta-label">Experience</span>
                      <div className="profile-input-wrap">
                        <input
                          type="text"
                          value={experience}
                          onChange={(e) => setExperience(e.target.value)}
                          placeholder="e.g. 6 months in event support"
                          maxLength={2000}
                        />
                      </div>
                    </label>

                    <label className="profile-field">
                      <span className="meta-label">Additional Instructions</span>
                      <textarea
                        className="gig-textarea"
                        rows={2}
                        value={additionalInstructions}
                        onChange={(e) => setAdditionalInstructions(e.target.value)}
                        placeholder="Anything else workers should know before calling"
                        maxLength={2000}
                      />
                    </label>
                  </div>

                  {/* Phone privacy disclosure */}
                  <div className="gig-privacy-notice">
                    <ShieldAlert size={16} />
                    <span>
                      <strong>Phone Privacy Notice:</strong> Your verified phone number will be
                      visible to authenticated FindYourGig users who open this gig&apos;s details
                      page so they can contact you directly.
                    </span>
                  </div>

                  {/* Section F: Submission */}
                  <div className="gig-form-actions">
                    <Link href="/browse" className="profile-secondary-btn">
                      Cancel
                    </Link>
                    <button
                      type="button"
                      className="profile-secondary-btn"
                      onClick={() => {
                        const err = validateClient()
                        if (err) {
                          setError(err)
                          return
                        }
                        setError(null)
                        setShowPreview(true)
                      }}
                    >
                      <Eye size={14} />
                      <span>Preview</span>
                    </button>
                    <button
                      type="submit"
                      className="profile-save-btn"
                      disabled={submitting}
                    >
                      {submitting ? 'Publishing…' : 'Publish Gig'}
                    </button>
                  </div>
                </form>
              )}
            </>
          )}
        </div>
      </section>
    </main>
  )
}
