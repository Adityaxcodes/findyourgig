'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  Calendar,
  Clock,
  Compass,
  Filter,
  Loader2,
  MapPin,
  MessageSquare,
  Plus,
  RefreshCw,
  Search,
  User,
  X,
} from 'lucide-react'
import {
  LocationAutocomplete,
  type SelectedLocationValue,
} from '@/components/location-autocomplete'
import { reverseGeocodeLabel } from '@/lib/locations'
import {
  browseGigsFromBackend,
  GIG_CATEGORIES,
  GIG_CATEGORY_LABELS,
  PAYMENT_TYPE_LABELS,
  PAYMENT_TYPES,
  GIG_STATUS_LABELS,
  type BrowseGigItem,
  type GigCategory,
  type PaymentType,
  type GigStatus,
} from '@/lib/gigs'
import { getSupabaseBrowserClient } from '@/lib/supabase/client'

const SESSION_STORAGE_KEY = 'fyg_browse_search_loc'

const PRESET_LOCATIONS = [
  { label: 'Hyderabad', latitude: 17.385, longitude: 78.4867 },
  { label: 'Bengaluru', latitude: 12.9716, longitude: 77.5946 },
  { label: 'Mumbai', latitude: 19.076, longitude: 72.8777 },
  { label: 'Delhi', latitude: 28.6139, longitude: 77.209 },
  { label: 'Chennai', latitude: 13.0827, longitude: 80.2707 },
  { label: 'Pune', latitude: 18.5204, longitude: 73.8567 },
]

interface SearchLocation {
  label: string
  latitude: number
  longitude: number
}

export function BrowseClient() {
  const router = useRouter()

  const [authReady, setAuthReady] = useState(false)
  const [searchLocation, setSearchLocation] = useState<SearchLocation | null>(null)
  const [radius, setRadius] = useState<number>(10)
  const [maxRadiusKm, setMaxRadiusKm] = useState<number>(50)
  const [locating, setLocating] = useState(false)
  const [locationError, setLocationError] = useState<string | null>(null)
  const [showManualModal, setShowManualModal] = useState(false)
  const [pendingLocation, setPendingLocation] = useState<SelectedLocationValue>({
    label: '',
    latitude: null,
    longitude: null,
  })

  // Search & filters
  const [searchText, setSearchText] = useState('')
  const [category, setCategory] = useState<GigCategory | ''>('')
  const [paymentType, setPaymentType] = useState<PaymentType | ''>('')
  const [minAmount, setMinAmount] = useState('')
  const [maxAmount, setMaxAmount] = useState('')
  const [workDateFrom, setWorkDateFrom] = useState('')
  const [workDateTo, setWorkDateTo] = useState('')
  const [showFilters, setShowFilters] = useState(false)

  // Results & pagination
  const [items, setItems] = useState<BrowseGigItem[]>([])
  const [page, setPage] = useState(1)
  const [total, setTotal] = useState(0)
  const [totalPages, setTotalPages] = useState(1)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const persistSessionSearch = (loc: SearchLocation, rad: number) => {
    try {
      sessionStorage.setItem(
        SESSION_STORAGE_KEY,
        JSON.stringify({ location: loc, radius: rad })
      )
    } catch {
      // Ignore storage errors
    }
  }

  const requestDeviceLocation = useCallback(() => {
    if (!navigator.geolocation) {
      setLocationError(
        'Device geolocation is not available. Please search for a place or choose a city below.'
      )
      setShowManualModal(true)
      return
    }

    setLocationError(null)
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
        const loc: SearchLocation = {
          label,
          latitude: lat,
          longitude: lng,
        }
        setSearchLocation(loc)
        persistSessionSearch(loc, radius)
        setShowManualModal(false)
        setPage(1)
        setLocating(false)
      },
      () => {
        setLocationError(
          'Location permission denied or unavailable. Please search for a place or choose a city below.'
        )
        setShowManualModal(true)
        setLocating(false)
      },
      { enableHighAccuracy: false, timeout: 10000 }
    )
  }, [radius])

  useEffect(() => {
    let active = true

    async function init() {
      const supabase = getSupabaseBrowserClient()
      const {
        data: { session },
      } = await supabase.auth.getSession()

      if (!session) {
        router.replace('/login?redirectedFrom=/browse')
        return
      }

      if (!active) return

      let restored = false
      try {
        const raw = sessionStorage.getItem(SESSION_STORAGE_KEY)
        if (raw) {
          const parsed = JSON.parse(raw) as {
            location?: SearchLocation
            radius?: number
          }
          if (
            parsed.location &&
            typeof parsed.location.latitude === 'number' &&
            typeof parsed.location.longitude === 'number'
          ) {
            setSearchLocation(parsed.location)
            if (
              typeof parsed.radius === 'number' &&
              Number.isFinite(parsed.radius) &&
              parsed.radius >= 0 &&
              parsed.radius <= 20050
            ) {
              setRadius(Math.round(parsed.radius))
            }
            restored = true
          }
        }
      } catch {
        // Ignore corrupt storage
      }

      setAuthReady(true)

      if (!restored && navigator.geolocation) {
        requestDeviceLocation()
      }
    }

    void init()
    return () => {
      active = false
    }
  }, [router, requestDeviceLocation])

  const loadGigs = useCallback(async () => {
    if (!authReady || !searchLocation) return

    try {
      const supabase = getSupabaseBrowserClient()
      const {
        data: { session },
      } = await supabase.auth.getSession()

      if (!session) {
        router.replace('/login?redirectedFrom=/browse')
        return
      }

      setLoading(true)
      setError(null)

      const data = await browseGigsFromBackend(session.access_token, {
        latitude: searchLocation.latitude,
        longitude: searchLocation.longitude,
        radius,
        search: searchText,
        category,
        paymentType,
        minAmount,
        maxAmount,
        workDateFrom,
        workDateTo,
        page,
        limit: 12,
      })

      setItems(data.items)
      if (typeof data.maxRadiusKm === 'number' && data.maxRadiusKm >= 1) {
        setMaxRadiusKm(data.maxRadiusKm)
      }
      setTotal(data.pagination.total)
      setTotalPages(data.pagination.totalPages)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load gigs.')
    } finally {
      setLoading(false)
    }
  }, [
    authReady,
    searchLocation,
    radius,
    searchText,
    category,
    paymentType,
    minAmount,
    maxAmount,
    workDateFrom,
    workDateTo,
    page,
    router,
  ])

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadGigs()
    }, 0)
    return () => clearTimeout(timer)
  }, [loadGigs])

  const selectPresetLocation = (preset: SearchLocation) => {
    setLocationError(null)
    setSearchLocation(preset)
    persistSessionSearch(preset, radius)
    setShowManualModal(false)
    setPage(1)
  }

  const handleApplySelectedLocation = (e: React.FormEvent) => {
    e.preventDefault()
    if (
      !pendingLocation.label.trim() ||
      pendingLocation.latitude === null ||
      pendingLocation.longitude === null
    ) {
      setLocationError('Please select a valid place from the suggestions list.')
      return
    }
    const loc: SearchLocation = {
      label: pendingLocation.label.trim(),
      latitude: pendingLocation.latitude,
      longitude: pendingLocation.longitude,
    }
    setLocationError(null)
    setSearchLocation(loc)
    persistSessionSearch(loc, radius)
    setShowManualModal(false)
    setPage(1)
  }

  const clearSelectedLocation = () => {
    setSearchLocation(null)
    setItems([])
    setTotal(0)
    setTotalPages(1)
    setError(null)
    try {
      sessionStorage.removeItem(SESSION_STORAGE_KEY)
    } catch {
      // ignore
    }
    setShowManualModal(true)
  }

  const hasActiveFilters = Boolean(
    searchText.trim() ||
      category ||
      paymentType ||
      minAmount.trim() ||
      maxAmount.trim() ||
      workDateFrom ||
      workDateTo
  )

  const clearFilters = () => {
    setSearchText('')
    setCategory('')
    setPaymentType('')
    setMinAmount('')
    setMaxAmount('')
    setWorkDateFrom('')
    setWorkDateTo('')
    setPage(1)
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
          <Link href="/browse" className="profile-secondary-btn is-nav-active">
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
        <div className="browse-wrap">
          <div className="browse-hero-row">
            <div>
              <div className="form-kicker">HYPERLOCAL DISCOVERY</div>
              <h1>
                Browse gigs<span>.</span>
              </h1>
              <p className="dashboard-subtitle">
                Find temporary work opportunities near your selected search location.
              </p>
            </div>

            <div className="browse-loc-controls">
              <button
                type="button"
                className="profile-secondary-btn"
                onClick={requestDeviceLocation}
                disabled={locating}
              >
                {locating ? <Loader2 size={14} className="spin-icon" /> : <Compass size={14} />}
                <span>{locating ? 'Locating…' : 'Use Device Location'}</span>
              </button>
              <button
                type="button"
                className="profile-secondary-btn"
                onClick={() => setShowManualModal((v) => !v)}
              >
                <MapPin size={14} />
                <span>
                  {searchLocation ? searchLocation.label : 'Select Location'}
                </span>
              </button>
            </div>
          </div>

          {locationError && (
            <p className="auth-info" role="status">
              {locationError}
            </p>
          )}

          {showManualModal && (
            <div className="browse-location-panel">
              <div className="browse-presets">
                <span className="meta-label">Quick Cities</span>
                <div className="browse-preset-row">
                  {PRESET_LOCATIONS.map((city) => (
                    <button
                      key={city.label}
                      type="button"
                      className="profile-secondary-btn"
                      onClick={() => selectPresetLocation(city)}
                    >
                      {city.label}
                    </button>
                  ))}
                </div>
              </div>

              <form className="browse-manual-form" onSubmit={handleApplySelectedLocation}>
                <span className="meta-label">Or search for a locality or city</span>
                <LocationAutocomplete
                  value={pendingLocation}
                  onChange={setPendingLocation}
                  placeholder="Type a city or neighbourhood and pick a suggestion…"
                  showDeviceButton={false}
                />
                <div className="my-gig-actions">
                  <button
                    type="submit"
                    className="profile-save-btn"
                    disabled={
                      pendingLocation.latitude === null ||
                      pendingLocation.longitude === null
                    }
                  >
                    Apply Location
                  </button>
                  <button
                    type="button"
                    className="profile-secondary-btn"
                    onClick={() => setShowManualModal(false)}
                  >
                    Close
                  </button>
                </div>
              </form>
            </div>
          )}

          {searchLocation && (
            <div className="browse-active-location-bar" role="status">
              <div className="browse-active-location-info">
                <MapPin size={14} />
                <span>
                  Showing gigs within <strong>{radius} km</strong> of{' '}
                  <strong>{searchLocation.label}</strong>
                </span>
              </div>
              <div className="browse-active-location-actions">
                <button
                  type="button"
                  className="otp-text-btn"
                  onClick={() => setShowManualModal((v) => !v)}
                >
                  Change
                </button>
                <button
                  type="button"
                  className="otp-text-btn"
                  onClick={clearSelectedLocation}
                >
                  <X size={12} /> Clear
                </button>
              </div>
            </div>
          )}

          {/* Search, Radius & Filter Bar */}
          <div className="browse-toolbar">
            <div className="browse-search-row">
              <div className="profile-input-wrap browse-search-input">
                <Search size={15} />
                <input
                  type="text"
                  value={searchText}
                  onChange={(e) => {
                    setSearchText(e.target.value)
                    setPage(1)
                  }}
                  placeholder="Search gig title or description…"
                />
              </div>

              <div className="browse-radius-control">
                <div className="browse-radius-header">
                  <span className="browse-radius-label">Radius</span>
                  <strong className="browse-radius-value">
                    {radius.toLocaleString()} km
                  </strong>
                </div>
                <input
                  type="range"
                  className="browse-radius-range"
                  aria-label="Search radius"
                  min={0}
                  max={maxRadiusKm}
                  step={1}
                  value={Math.min(radius, maxRadiusKm)}
                  onChange={(e) => {
                    const nextRad = Number(e.target.value)
                    setRadius(nextRad)
                    if (searchLocation) {
                      persistSessionSearch(searchLocation, nextRad)
                    }
                    setPage(1)
                  }}
                />
                <div className="browse-radius-endpoints">
                  <span>0 km</span>
                  <span>{maxRadiusKm.toLocaleString()} km</span>
                </div>
              </div>

              <button
                type="button"
                className="profile-secondary-btn"
                onClick={() => setShowFilters((v) => !v)}
              >
                <Filter size={14} />
                <span>{showFilters ? 'Hide Filters' : 'Filters'}</span>
              </button>
            </div>

            {showFilters && (
              <div className="browse-filters-grid">
                <label className="profile-field">
                  <span className="meta-label">Category</span>
                  <select
                    className="gig-select"
                    value={category}
                    onChange={(e) => {
                      setCategory(e.target.value as GigCategory | '')
                      setPage(1)
                    }}
                  >
                    <option value="">All Categories</option>
                    {GIG_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {GIG_CATEGORY_LABELS[cat]}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="profile-field">
                  <span className="meta-label">Payment Type</span>
                  <select
                    className="gig-select"
                    value={paymentType}
                    onChange={(e) => {
                      setPaymentType(e.target.value as PaymentType | '')
                      setPage(1)
                    }}
                  >
                    <option value="">All Payment Types</option>
                    {PAYMENT_TYPES.map((pt) => (
                      <option key={pt} value={pt}>
                        {PAYMENT_TYPE_LABELS[pt]}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="profile-field">
                  <span className="meta-label">Min Amount (₹)</span>
                  <div className="profile-input-wrap">
                    <input
                      type="number"
                      min="0"
                      value={minAmount}
                      onChange={(e) => {
                        setMinAmount(e.target.value)
                        setPage(1)
                      }}
                      placeholder="0"
                    />
                  </div>
                </label>

                <label className="profile-field">
                  <span className="meta-label">Max Amount (₹)</span>
                  <div className="profile-input-wrap">
                    <input
                      type="number"
                      min="0"
                      value={maxAmount}
                      onChange={(e) => {
                        setMaxAmount(e.target.value)
                        setPage(1)
                      }}
                      placeholder="Any"
                    />
                  </div>
                </label>

                <label className="profile-field">
                  <span className="meta-label">Work Date From</span>
                  <div className="profile-input-wrap">
                    <input
                      type="date"
                      value={workDateFrom}
                      onChange={(e) => {
                        setWorkDateFrom(e.target.value)
                        setPage(1)
                      }}
                    />
                  </div>
                </label>

                <label className="profile-field">
                  <span className="meta-label">Work Date To</span>
                  <div className="profile-input-wrap">
                    <input
                      type="date"
                      value={workDateTo}
                      onChange={(e) => {
                        setWorkDateTo(e.target.value)
                        setPage(1)
                      }}
                    />
                  </div>
                </label>

                {hasActiveFilters && (
                  <div className="browse-clear-wrap">
                    <button
                      type="button"
                      className="profile-secondary-btn"
                      onClick={clearFilters}
                    >
                      Clear Filters
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Results Area */}
          {!searchLocation ? (
            <div className="my-gigs-empty">
              <p>Select a search location or allow device location to discover nearby gigs.</p>
              <div className="my-gig-actions">
                <button
                  type="button"
                  className="profile-save-btn"
                  onClick={requestDeviceLocation}
                  disabled={locating}
                >
                  Use Device Location
                </button>
                <button
                  type="button"
                  className="profile-secondary-btn"
                  onClick={() => setShowManualModal(true)}
                >
                  Choose City Manually
                </button>
              </div>
            </div>
          ) : error ? (
            <div className="my-gigs-empty">
              <p className="auth-error">{error}</p>
              <button
                type="button"
                className="profile-secondary-btn"
                onClick={() => void loadGigs()}
              >
                <RefreshCw size={14} />
                <span>Retry</span>
              </button>
            </div>
          ) : loading ? (
            <p className="dashboard-loading">Finding gigs near {searchLocation.label}…</p>
          ) : items.length === 0 ? (
            <div className="my-gigs-empty">
              <p>
                {hasActiveFilters
                  ? 'No gigs match your active filters within this radius.'
                  : `No open gigs found within ${radius} km of ${searchLocation.label}.`}
              </p>
              <div className="my-gig-actions">
                {hasActiveFilters && (
                  <button
                    type="button"
                    className="profile-secondary-btn"
                    onClick={clearFilters}
                  >
                    Clear Filters
                  </button>
                )}
                {radius < maxRadiusKm && (
                  <button
                    type="button"
                    className="profile-secondary-btn"
                    onClick={() => {
                      const nextRad = radius < 50 ? Math.min(50, maxRadiusKm) : maxRadiusKm
                      setRadius(nextRad)
                      persistSessionSearch(searchLocation, nextRad)
                      setPage(1)
                    }}
                  >
                    Expand to {(radius < 50 ? Math.min(50, maxRadiusKm) : maxRadiusKm).toLocaleString()} km
                  </button>
                )}
              </div>
            </div>
          ) : (
            <>
              <div className="browse-count-bar">
                <span>
                  Showing <strong>{items.length}</strong> of <strong>{total}</strong> gig
                  {total === 1 ? '' : 's'} within <strong>{radius} km</strong> of{' '}
                  <strong>{searchLocation.label}</strong>
                </span>
              </div>

              <div className="browse-grid">
                {items.map((gig) => {
                  const categoryLabel =
                    gig.category === 'OTHER'
                      ? gig.customCategory || 'Other'
                      : GIG_CATEGORY_LABELS[gig.category]

                  return (
                    <Link
                      key={gig.id}
                      href={`/gigs/${gig.id}`}
                      className="browse-card"
                    >
                      <div className="browse-card-top">
                        <span className="gig-preview-badge">{categoryLabel}</span>
                        <span className={`gig-status-badge gig-status-${(gig.status as GigStatus).toLowerCase().replace('_', '-')}`}>
                          {GIG_STATUS_LABELS[gig.status as GigStatus]}
                        </span>
                        {gig.isOwnGig && (
                          <span className="browse-own-badge">Your listing</span>
                        )}
                      </div>

                      <div className="browse-card-creator">
                        <div className="browse-card-avatar">
                          {gig.creatorPhotoUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={gig.creatorPhotoUrl}
                              alt={gig.creatorName}
                            />
                          ) : (
                            gig.creatorName.charAt(0).toUpperCase()
                          )}
                        </div>
                        <span className="browse-card-creator-name">{gig.creatorName}</span>
                      </div>

                      <h3>{gig.title}</h3>
                      <p className="browse-card-desc">{gig.description}</p>

                      <div className="browse-card-pay">
                        <strong>
                          {gig.paymentType === 'NEGOTIABLE'
                            ? 'Negotiable'
                            : `₹${Number(gig.paymentAmount || 0).toLocaleString('en-IN')}`}
                        </strong>
                        <span>{PAYMENT_TYPE_LABELS[gig.paymentType]}</span>
                      </div>

                      <div className="browse-card-meta">
                        <span>
                          <MapPin size={12} /> {gig.locationName} ({gig.distanceKm.toFixed(1)} km)
                        </span>
                        <span>
                          <Calendar size={12} /> {gig.workDate}
                        </span>
                        <span>
                          <Clock size={12} /> {Number(gig.duration)}{' '}
                          {gig.durationUnit.toLowerCase()}
                        </span>
                      </div>
                    </Link>
                  )
                })}
              </div>

              {totalPages > 1 && (
                <div className="browse-pagination">
                  <button
                    type="button"
                    className="profile-secondary-btn"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                  >
                    Previous
                  </button>
                  <span>
                    Page {page} of {totalPages}
                  </span>
                  <button
                    type="button"
                    className="profile-secondary-btn"
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  >
                    Next
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </section>
    </main>
  )
}
