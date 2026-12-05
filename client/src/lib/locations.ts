const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5001'

export interface LocationSuggestion {
  id: string
  label: string
  latitude: number
  longitude: number
}

export async function searchLocationSuggestions(
  accessToken: string,
  query: string
): Promise<LocationSuggestion[]> {
  const params = new URLSearchParams({ q: query.trim() })
  const res = await fetch(`${API_BASE_URL}/api/locations/search?${params.toString()}`, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  })
  const payload = await res.json().catch(() => null)
  if (!res.ok || !payload?.success || !Array.isArray(payload?.data)) {
    throw new Error(payload?.error || 'Could not search locations.')
  }
  return payload.data as LocationSuggestion[]
}

export async function reverseGeocodeLabel(
  accessToken: string,
  lat: number,
  lng: number
): Promise<string> {
  const params = new URLSearchParams({
    lat: String(lat),
    lng: String(lng),
  })
  const res = await fetch(`${API_BASE_URL}/api/locations/reverse?${params.toString()}`, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  })
  const payload = await res.json().catch(() => null)
  if (!res.ok || !payload?.success || !payload?.data?.label) {
    return 'Current Location'
  }
  return String(payload.data.label)
}
