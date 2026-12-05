'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Camera, Loader2, LogOut, MessageSquare, Phone, Plus, ShieldCheck, User } from 'lucide-react'
import {
  LocationAutocomplete,
  type SelectedLocationValue,
} from '@/components/location-autocomplete'
import { reverseGeocodeLabel } from '@/lib/locations'
import {
  fetchUserProfileFromBackend,
  syncProfileWithBackend,
  updateUserProfileOnBackend,
  uploadProfilePhoto,
  type UserProfile,
} from '@/lib/auth'
import { getSupabaseBrowserClient } from '@/lib/supabase/client'

export function DashboardClient() {
  const router = useRouter()
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  const [profile, setProfile] = useState<UserProfile | null>(null)
  const [fallbackPhone, setFallbackPhone] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [loggingOut, setLoggingOut] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Editable profile fields
  const [fullNameInput, setFullNameInput] = useState('')
  const [bioInput, setBioInput] = useState('')
  const [selectedLocation, setSelectedLocation] = useState<SelectedLocationValue>({
    label: '',
    latitude: null,
    longitude: null,
  })
  const [locating, setLocating] = useState(false)
  const [saving, setSaving] = useState(false)
  const [uploadingPhoto, setUploadingPhoto] = useState(false)
  const [statusMessage, setStatusMessage] = useState<string | null>(null)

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
          const existing = await fetchUserProfileFromBackend(session.access_token)
          if (!active) return

          const resolved =
            existing ?? (await syncProfileWithBackend(session.access_token))

          if (!active) return
          setProfile(resolved)
          setFullNameInput(resolved.fullName ?? '')
          setBioInput(resolved.bio ?? '')
          setSelectedLocation({
            label: resolved.locationName ?? '',
            latitude: resolved.latitude ?? null,
            longitude: resolved.longitude ?? null,
          })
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

  const handlePhotoChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file || !profile) return

    setError(null)
    setStatusMessage(null)
    setUploadingPhoto(true)

    try {
      const supabase = getSupabaseBrowserClient()
      const {
        data: { session },
      } = await supabase.auth.getSession()

      if (!session) {
        router.replace('/login')
        return
      }

      const publicUrl = await uploadProfilePhoto(session.user.id, file)
      const updated = await updateUserProfileOnBackend(session.access_token, {
        profilePhotoUrl: publicUrl,
      })

      setProfile(updated)
      setStatusMessage('Profile photo updated.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to upload profile photo.')
    } finally {
      setUploadingPhoto(false)
      if (fileInputRef.current) {
        fileInputRef.current.value = ''
      }
    }
  }

  const handleUseDeviceLocation = () => {
    if (!navigator.geolocation) {
      setError('Geolocation is not supported by your browser.')
      return
    }

    setError(null)
    setLocating(true)
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const lat = Number(position.coords.latitude.toFixed(6))
        const lng = Number(position.coords.longitude.toFixed(6))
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
        setStatusMessage('Location detected. Click Save Profile to apply.')
      },
      () => {
        setLocating(false)
        setError('Could not access your device location. Please search and select a place from the suggestions.')
      },
      { enableHighAccuracy: false, timeout: 10000 }
    )
  }

  const handleSaveProfile = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!profile) return

    const trimmedName = fullNameInput.trim()
    if (trimmedName.length < 2 || trimmedName.length > 100) {
      setError('Full name must be between 2 and 100 characters.')
      return
    }

    const trimmedLocation = selectedLocation.label.trim()
    if (
      trimmedLocation.length > 0 &&
      (selectedLocation.latitude === null || selectedLocation.longitude === null)
    ) {
      setError('Please select a valid location from the suggestions list or clear the location field.')
      return
    }

    setError(null)
    setStatusMessage(null)
    setSaving(true)

    try {
      const supabase = getSupabaseBrowserClient()
      const {
        data: { session },
      } = await supabase.auth.getSession()

      if (!session) {
        router.replace('/login')
        return
      }

      const updated = await updateUserProfileOnBackend(session.access_token, {
        fullName: trimmedName,
        bio: bioInput.trim() ? bioInput.trim() : null,
        locationName: trimmedLocation ? trimmedLocation : null,
        latitude: trimmedLocation ? selectedLocation.latitude : null,
        longitude: trimmedLocation ? selectedLocation.longitude : null,
      })

      setProfile(updated)
      setFullNameInput(updated.fullName ?? '')
      setBioInput(updated.bio ?? '')
      setSelectedLocation({
        label: updated.locationName ?? '',
        latitude: updated.latitude ?? null,
        longitude: updated.longitude ?? null,
      })
      setStatusMessage('Profile saved successfully.')
      router.push('/browse')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save profile.')
    } finally {
      setSaving(false)
    }
  }

  const initials = (profile?.fullName || 'M')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('')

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
          <Link href="/create-gig" className="profile-secondary-btn">
            <Plus size={14} />
            <span>Create Gig</span>
          </Link>
          <Link href="/chat" className="profile-secondary-btn">
            <MessageSquare size={14} />
            <span>Messages</span>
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
        </div>
      </header>

      <section className="dashboard-content">
        <div className="dashboard-card">
          <div className="form-kicker">AUTHENTICATED SESSION</div>
          <h1>
            Welcome{profile?.fullName ? `, ${profile.fullName}` : ''}
            <span>.</span>
          </h1>
          <p className="dashboard-subtitle">
            Manage your FindYourGig profile. Your verified phone number is managed by Supabase Auth.
          </p>

          {loading ? (
            <p className="dashboard-loading">Loading your profile…</p>
          ) : (
            <>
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

              {profile && (
                <div className="dashboard-profile-wrap">
                  <div className="profile-avatar-row">
                    <div className="profile-avatar-frame">
                      {profile.profilePhotoUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={profile.profilePhotoUrl}
                          alt={`${profile.fullName}'s profile photo`}
                          className="profile-avatar-img"
                        />
                      ) : (
                        <span className="profile-avatar-initials" aria-hidden="true">
                          {initials || 'U'}
                        </span>
                      )}
                    </div>

                    <div className="profile-avatar-actions">
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/jpeg,image/png,image/webp,image/gif"
                        onChange={handlePhotoChange}
                        className="sr-only"
                        id="profile-photo-upload"
                        disabled={uploadingPhoto}
                      />
                      <button
                        type="button"
                        className="profile-secondary-btn"
                        onClick={() => fileInputRef.current?.click()}
                        disabled={uploadingPhoto}
                      >
                        {uploadingPhoto ? (
                          <Loader2 size={14} className="spin-icon" />
                        ) : (
                          <Camera size={14} />
                        )}
                        <span>
                          {uploadingPhoto
                            ? 'Uploading…'
                            : profile.profilePhotoUrl
                              ? 'Change photo'
                              : 'Upload photo'}
                        </span>
                      </button>
                      <span className="profile-hint">JPEG, PNG, WebP or GIF up to 5 MB.</span>
                      <Link href={`/users/${profile.id}`} className="chat-gig-link">
                        View Public Profile &amp; Gig History
                      </Link>
                    </div>
                  </div>

                  <form className="profile-edit-form" onSubmit={handleSaveProfile}>
                    <label className="profile-field">
                      <span className="meta-label">Full Name</span>
                      <div className="profile-input-wrap">
                        <User size={15} />
                        <input
                          type="text"
                          value={fullNameInput}
                          onChange={(e) => setFullNameInput(e.target.value)}
                          placeholder="Your full name"
                          minLength={2}
                          maxLength={100}
                          required
                        />
                      </div>
                    </label>

                    <label className="profile-field">
                      <span className="meta-label">Short Bio</span>
                      <textarea
                        className="gig-textarea"
                        rows={3}
                        value={bioInput}
                        onChange={(e) => setBioInput(e.target.value)}
                        placeholder="Share a brief summary of your skills or work experience…"
                        maxLength={500}
                      />
                    </label>

                    <div className="profile-field">
                      <span className="meta-label">Location</span>
                      <LocationAutocomplete
                        value={selectedLocation}
                        onChange={setSelectedLocation}
                        placeholder="Search your city or locality…"
                        onUseDeviceLocation={handleUseDeviceLocation}
                        locating={locating}
                        disabled={saving}
                      />
                    </div>

                    <div className="dashboard-meta">
                      <div className="dashboard-meta-item">
                        <Phone size={16} />
                        <div>
                          <span className="meta-label">Verified Phone (Read-Only)</span>
                          <strong>{profile.phone || fallbackPhone || 'Verified'}</strong>
                        </div>
                      </div>
                      <div className="dashboard-meta-item">
                        <ShieldCheck size={16} />
                        <div>
                          <span className="meta-label">Account ID</span>
                          <strong className="meta-id">{profile.id}</strong>
                        </div>
                      </div>
                    </div>

                    <button
                      type="submit"
                      className="profile-save-btn"
                      disabled={saving}
                    >
                      {saving ? 'Saving changes…' : 'Save Profile'}
                    </button>
                  </form>
                </div>
              )}
            </>
          )}
        </div>
      </section>
    </main>
  )
}
