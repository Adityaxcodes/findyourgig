'use client'

import { useEffect, useRef, useState } from 'react'
import { Compass, Loader2, MapPin, X } from 'lucide-react'
import {
  searchLocationSuggestions,
  type LocationSuggestion,
} from '@/lib/locations'
import { getSupabaseBrowserClient } from '@/lib/supabase/client'

export interface SelectedLocationValue {
  label: string
  latitude: number | null
  longitude: number | null
}

interface LocationAutocompleteProps {
  value: SelectedLocationValue
  onChange: (next: SelectedLocationValue) => void
  placeholder?: string
  showDeviceButton?: boolean
  onUseDeviceLocation?: () => void
  locating?: boolean
  disabled?: boolean
}

export function LocationAutocomplete({
  value,
  onChange,
  placeholder = 'Search city, neighbourhood, or locality…',
  showDeviceButton = true,
  onUseDeviceLocation,
  locating = false,
  disabled = false,
}: LocationAutocompleteProps) {
  const [suggestions, setSuggestions] = useState<LocationSuggestion[]>([])
  const [searching, setSearching] = useState(false)
  const [searchError, setSearchError] = useState<string | null>(null)
  const [open, setOpen] = useState(false)
  const wrapRef = useRef<HTMLDivElement | null>(null)

  const isConfirmed =
    Boolean(value.label.trim()) &&
    value.latitude !== null &&
    value.longitude !== null

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  useEffect(() => {
    const q = value.label.trim()
    if (isConfirmed || q.length < 2) {
      return
    }

    let active = true
    const timer = setTimeout(async () => {
      setSearching(true)
      setSearchError(null)
      try {
        const supabase = getSupabaseBrowserClient()
        const {
          data: { session },
        } = await supabase.auth.getSession()
        if (!session || !active) return

        const results = await searchLocationSuggestions(session.access_token, q)
        if (!active) return
        setSuggestions(results)
        setOpen(true)
      } catch (err) {
        if (active) {
          setSearchError(
            err instanceof Error ? err.message : 'Unable to search places.'
          )
          setSuggestions([])
          setOpen(true)
        }
      } finally {
        if (active) setSearching(false)
      }
    }, 300)

    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [value.label, isConfirmed])

  const handleInputChange = (text: string) => {
    // Typing clears confirmed coordinates so free-text cannot be submitted as a valid location
    onChange({
      label: text,
      latitude: null,
      longitude: null,
    })
    if (text.trim().length < 2) {
      setSuggestions([])
      setOpen(false)
    }
  }

  const handlePick = (item: LocationSuggestion) => {
    onChange({
      label: item.label,
      latitude: item.latitude,
      longitude: item.longitude,
    })
    setSuggestions([])
    setOpen(false)
    setSearchError(null)
  }

  const handleClear = () => {
    onChange({ label: '', latitude: null, longitude: null })
    setSuggestions([])
    setOpen(false)
    setSearchError(null)
  }

  return (
    <div className="location-ac-root" ref={wrapRef}>
      <div className="profile-location-row">
        <div
          className={`profile-input-wrap location-ac-input-wrap ${
            isConfirmed ? 'is-confirmed' : ''
          }`}
        >
          <MapPin size={15} />
          <input
            type="text"
            value={value.label}
            onChange={(e) => handleInputChange(e.target.value)}
            onFocus={() => {
              if (!isConfirmed && suggestions.length > 0) setOpen(true)
            }}
            placeholder={placeholder}
            maxLength={255}
            disabled={disabled || locating}
            autoComplete="off"
            aria-label="Search location"
          />
          {searching && <Loader2 size={14} className="spin-icon" />}
          {value.label && !searching && (
            <button
              type="button"
              className="location-ac-clear"
              onClick={handleClear}
              aria-label="Clear location"
              disabled={disabled || locating}
            >
              <X size={13} />
            </button>
          )}
        </div>

        {showDeviceButton && onUseDeviceLocation && (
          <button
            type="button"
            className="profile-secondary-btn"
            onClick={onUseDeviceLocation}
            disabled={disabled || locating}
          >
            {locating ? (
              <Loader2 size={14} className="spin-icon" />
            ) : (
              <Compass size={14} />
            )}
            <span>{locating ? 'Locating…' : 'Use Current Location'}</span>
          </button>
        )}
      </div>

      {value.label.trim().length > 0 && !isConfirmed && !searching && (
        <p className="profile-hint location-ac-hint">
          Select a matching place from the suggestions or use your current location.
        </p>
      )}

      {open && (
        <div className="location-ac-dropdown" role="listbox" aria-label="Location suggestions">
          {searchError ? (
            <div className="location-ac-empty">{searchError}</div>
          ) : suggestions.length === 0 ? (
            <div className="location-ac-empty">
              No matching places found. Try a nearby city or locality.
            </div>
          ) : (
            suggestions.map((item) => (
              <button
                key={item.id}
                type="button"
                role="option"
                aria-selected={false}
                className="location-ac-option"
                onClick={() => handlePick(item)}
              >
                <MapPin size={13} />
                <span>{item.label}</span>
              </button>
            ))
          )}
        </div>
      )}
    </div>
  )
}
