export const GIG_CATEGORIES = [
  'DELIVERY_LOGISTICS',
  'EVENT_ASSISTANCE',
  'HOUSEHOLD_WORK',
  'CLEANING',
  'CONSTRUCTION_LABOUR',
  'RETAIL_SALES',
  'FOOD_HOSPITALITY',
  'TECHNICAL_IT',
  'EDUCATION_TUTORING',
  'OFFICE_ADMINISTRATIVE',
  'PHOTOGRAPHY_MEDIA',
  'OTHER',
] as const

export type GigCategory = (typeof GIG_CATEGORIES)[number]

export const GIG_CATEGORY_LABELS: Record<GigCategory, string> = {
  DELIVERY_LOGISTICS: 'Delivery & Logistics',
  EVENT_ASSISTANCE: 'Event Assistance',
  HOUSEHOLD_WORK: 'Household Work',
  CLEANING: 'Cleaning',
  CONSTRUCTION_LABOUR: 'Construction & Labour',
  RETAIL_SALES: 'Retail & Sales',
  FOOD_HOSPITALITY: 'Food & Hospitality',
  TECHNICAL_IT: 'Technical & IT',
  EDUCATION_TUTORING: 'Education & Tutoring',
  OFFICE_ADMINISTRATIVE: 'Office & Administrative',
  PHOTOGRAPHY_MEDIA: 'Photography & Media',
  OTHER: 'Other',
}

export const DURATION_UNITS = ['HOURS', 'DAYS'] as const
export type DurationUnit = (typeof DURATION_UNITS)[number]

export const PAYMENT_TYPES = ['FIXED', 'HOURLY', 'DAILY', 'NEGOTIABLE'] as const
export type PaymentType = (typeof PAYMENT_TYPES)[number]

export const PAYMENT_TYPE_LABELS: Record<PaymentType, string> = {
  FIXED: 'Fixed (₹)',
  HOURLY: 'Hourly (₹/hr)',
  DAILY: 'Daily (₹/day)',
  NEGOTIABLE: 'Negotiable',
}

export const GIG_STATUSES = ['OPEN', 'CLOSED', 'EXPIRED', 'DELETED', 'IN_PROGRESS', 'REMOVED', 'COMPLETED'] as const
export type GigStatus = (typeof GIG_STATUSES)[number]

export const GIG_STATUS_LABELS: Record<GigStatus, string> = {
  OPEN: 'Open',
  CLOSED: 'Closed',
  EXPIRED: 'Expired',
  DELETED: 'Deleted',
  IN_PROGRESS: 'In Progress',
  REMOVED: 'Removed',
  COMPLETED: 'Completed',
}

export const ACTIVE_STATUSES: GigStatus[] = ['OPEN', 'IN_PROGRESS']

export interface CreateGigPayload {
  title: string
  description: string
  category: GigCategory
  customCategory?: string | null
  locationName: string
  latitude: number
  longitude: number
  workDate: string
  startTime: string
  duration: number
  durationUnit: DurationUnit
  workTimezone: string
  paymentType: PaymentType
  paymentAmount?: number | null
  paymentTerms?: string | null
  requiredSkills?: string[] | null
  experience?: string | null
  additionalInstructions?: string | null
}

export interface GigRecord {
  id: string
  creatorId: string
  title: string
  description: string
  category: GigCategory
  customCategory: string | null
  locationName: string
  latitude?: number
  longitude?: number
  workDate: string
  startTime: string
  duration: string
  durationUnit: DurationUnit
  paymentType: PaymentType
  paymentAmount: string | null
  paymentTerms: string | null
  requiredSkills: string[] | null
  experience: string | null
  additionalInstructions: string | null
  workTimezone: string
  expiresAt: string
  status: GigStatus
  isListed?: boolean
  workerId?: string | null
  ownerConfirmedAt?: string | null
  workerConfirmedAt?: string | null
  completionRequestedBy?: string | null
  completedAt?: string | null
  createdAt: string
  updatedAt: string
}

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5001'

export async function createGigOnBackend(
  accessToken: string,
  payload: CreateGigPayload
): Promise<GigRecord> {
  const res = await fetch(`${API_BASE_URL}/api/gigs`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify(payload),
  })

  const data = await res.json().catch(() => null)
  if (!res.ok || !data?.success) {
    const message =
      data?.error?.message ||
      (typeof data?.error === 'string' ? data.error : null) ||
      'Failed to publish gig.'
    throw new Error(message)
  }

  return data.data as GigRecord
}

export async function fetchMyGigs(accessToken: string): Promise<GigRecord[]> {
  const res = await fetch(`${API_BASE_URL}/api/gigs/mine`, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  })

  const data = await res.json().catch(() => null)
  if (!res.ok || !data?.success) {
    throw new Error(data?.error?.message || 'Failed to load your gigs.')
  }

  return (data.data ?? []) as GigRecord[]
}

export async function updateGigOnBackend(
  accessToken: string,
  gigId: string,
  payload: Partial<CreateGigPayload>
): Promise<GigRecord> {
  const res = await fetch(`${API_BASE_URL}/api/gigs/${gigId}`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify(payload),
  })

  const data = await res.json().catch(() => null)
  if (!res.ok || !data?.success) {
    throw new Error(data?.error?.message || 'Failed to update gig.')
  }

  return data.data as GigRecord
}

export async function closeGigOnBackend(
  accessToken: string,
  gigId: string
): Promise<GigRecord> {
  const res = await fetch(`${API_BASE_URL}/api/gigs/${gigId}/close`, {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  })

  const data = await res.json().catch(() => null)
  if (!res.ok || !data?.success) {
    throw new Error(data?.error?.message || 'Failed to close gig.')
  }

  return data.data as GigRecord
}

export async function reopenGigOnBackend(
  accessToken: string,
  gigId: string,
  schedule?: { workDate?: string; startTime?: string; workTimezone?: string }
): Promise<GigRecord> {
  const res = await fetch(`${API_BASE_URL}/api/gigs/${gigId}/reopen`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify(schedule ?? {}),
  })

  const data = await res.json().catch(() => null)
  if (!res.ok || !data?.success) {
    throw new Error(data?.error?.message || 'Failed to reopen gig.')
  }

  return data.data as GigRecord
}

export async function markInProgressOnBackend(
  accessToken: string,
  gigId: string
): Promise<GigRecord> {
  const res = await fetch(`${API_BASE_URL}/api/gigs/${gigId}/in-progress`, {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  })

  const data = await res.json().catch(() => null)
  if (!res.ok || !data?.success) {
    throw new Error(data?.error?.message || 'Failed to mark gig as in progress.')
  }

  return data.data as GigRecord
}

export async function removeGigOnBackend(
  accessToken: string,
  gigId: string
): Promise<GigRecord> {
  const res = await fetch(`${API_BASE_URL}/api/gigs/${gigId}/remove`, {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  })

  const data = await res.json().catch(() => null)
  if (!res.ok || !data?.success) {
    throw new Error(data?.error?.message || 'Failed to remove gig from discovery.')
  }

  return data.data as GigRecord
}

export async function completeGigOnBackend(
  accessToken: string,
  gigId: string
): Promise<GigRecord> {
  const res = await fetch(`${API_BASE_URL}/api/gigs/${gigId}/complete`, {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  })

  const data = await res.json().catch(() => null)
  if (!res.ok || !data?.success) {
    throw new Error(data?.error?.message || 'Failed to complete gig.')
  }

  return data.data as GigRecord
}

export async function updateGigStatusOnBackend(
  accessToken: string,
  gigId: string,
  status: 'OPEN' | 'IN_PROGRESS'
): Promise<GigRecord> {
  const res = await fetch(`${API_BASE_URL}/api/gigs/${gigId}`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({ status }),
  })

  const data = await res.json().catch(() => null)
  if (!res.ok || !data?.success) {
    throw new Error(data?.error?.message || 'Failed to update gig status.')
  }

  return data.data as GigRecord
}

export async function deleteGigOnBackend(
  accessToken: string,
  gigId: string
): Promise<void> {
  const res = await fetch(`${API_BASE_URL}/api/gigs/${gigId}`, {
    method: 'DELETE',
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  })

  const data = await res.json().catch(() => null)
  if (!res.ok || !data?.success) {
    throw new Error(data?.error?.message || 'Failed to delete gig.')
  }
}

export interface BrowseGigItem {
  id: string
  title: string
  description: string
  category: GigCategory
  customCategory: string | null
  locationName: string
  workDate: string
  startTime: string
  duration: string
  durationUnit: DurationUnit
  paymentType: PaymentType
  paymentAmount: string | null
  workTimezone: string
  expiresAt: string
  status: GigStatus
  isListed: boolean
  completedAt: string | null
  createdAt: string
  creatorName: string
  creatorPhotoUrl?: string | null
  distanceKm: number
  isOwnGig: boolean
}

export interface BrowseGigsParams {
  latitude: number
  longitude: number
  radius?: number
  search?: string
  category?: GigCategory | ''
  paymentType?: PaymentType | ''
  minAmount?: string
  maxAmount?: string
  workDateFrom?: string
  workDateTo?: string
  page?: number
  limit?: number
}

export interface BrowseGigsResponse {
  items: BrowseGigItem[]
  maxRadiusKm?: number
  pagination: {
    page: number
    limit: number
    total: number
    totalPages: number
    hasNextPage: boolean
    hasPrevPage: boolean
  }
}

export async function browseGigsFromBackend(
  accessToken: string,
  params: BrowseGigsParams
): Promise<BrowseGigsResponse> {
  const qs = new URLSearchParams()
  qs.set('latitude', String(params.latitude))
  qs.set('longitude', String(params.longitude))
  if (params.radius !== undefined) qs.set('radius', String(params.radius))
  if (params.search?.trim()) qs.set('search', params.search.trim())
  if (params.category) qs.set('category', params.category)
  if (params.paymentType) qs.set('paymentType', params.paymentType)
  if (params.minAmount?.trim()) qs.set('minAmount', params.minAmount.trim())
  if (params.maxAmount?.trim()) qs.set('maxAmount', params.maxAmount.trim())
  if (params.workDateFrom) qs.set('workDateFrom', params.workDateFrom)
  if (params.workDateTo) qs.set('workDateTo', params.workDateTo)
  if (params.page) qs.set('page', String(params.page))
  if (params.limit) qs.set('limit', String(params.limit))

  const res = await fetch(`${API_BASE_URL}/api/gigs?${qs.toString()}`, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  })

  const data = await res.json().catch(() => null)
  if (!res.ok || !data?.success) {
    throw new Error(data?.error?.message || 'Failed to load gigs.')
  }

  return data.data as BrowseGigsResponse
}

export interface GigDetailsRecord {
  id: string
  title: string
  description: string
  category: GigCategory
  customCategory: string | null
  locationName: string
  workDate: string
  startTime: string
  duration: string
  durationUnit: DurationUnit
  paymentType: PaymentType
  paymentAmount: string | null
  paymentTerms: string | null
  requiredSkills: string[] | null
  experience: string | null
  additionalInstructions: string | null
  workTimezone: string
  expiresAt: string
  status: GigStatus
  isListed: boolean
  completedAt: string | null
  createdAt: string
  updatedAt: string
  isOwnGig: boolean
  isAssignedWorker?: boolean
  workerId?: string | null
  ownerConfirmedAt?: string | null
  workerConfirmedAt?: string | null
  completionRequestedBy?: string | null
  myApplication?: {
    id: string
    status: string
    createdAt: string
  } | null
  creator: {
    id?: string
    name: string
    profilePhotoUrl: string | null
    phone: string | null
  }
}

export interface GigApplicationItem {
  id: string
  gigId: string
  workerId: string
  note: string | null
  status: 'PENDING' | 'ACCEPTED' | 'DECLINED' | 'WITHDRAWN'
  createdAt: string
  updatedAt: string
  worker: {
    id: string
    fullName: string
    profilePhotoUrl: string | null
  }
}

export interface AssignedGigItem {
  applicationId: string
  applicationStatus: string
  note: string | null
  appliedAt: string
  gig: {
    id: string
    title: string
    category: GigCategory
    customCategory: string | null
    locationName: string
    workDate: string
    startTime: string
    duration: string
    durationUnit: DurationUnit
    paymentType: PaymentType
    paymentAmount: string | null
    status: GigStatus
    creatorId: string
    workerId: string | null
    ownerConfirmedAt: string | null
    workerConfirmedAt: string | null
    completedAt: string | null
    owner: {
      id: string
      fullName: string
      profilePhotoUrl: string | null
    }
  }
}

export async function applyToGigOnBackend(
  accessToken: string,
  gigId: string,
  note?: string
): Promise<{ id: string; status: string; createdAt: string }> {
  const res = await fetch(`${API_BASE_URL}/api/gigs/${gigId}/apply`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify(note?.trim() ? { note: note.trim() } : {}),
  })
  const data = await res.json().catch(() => null)
  if (!res.ok || !data?.success) {
    throw new Error(data?.error?.message || 'Failed to apply to gig.')
  }
  return data.data
}

export async function fetchGigApplicationsFromBackend(
  accessToken: string,
  gigId: string
): Promise<GigApplicationItem[]> {
  const res = await fetch(`${API_BASE_URL}/api/gigs/${gigId}/applications`, {
    method: 'GET',
    headers: { Authorization: `Bearer ${accessToken}` },
  })
  const data = await res.json().catch(() => null)
  if (!res.ok || !data?.success) {
    throw new Error(data?.error?.message || 'Failed to load applicants.')
  }
  return (data.data ?? []) as GigApplicationItem[]
}

export async function acceptGigApplicationOnBackend(
  accessToken: string,
  gigId: string,
  applicationId: string
): Promise<GigRecord> {
  const res = await fetch(
    `${API_BASE_URL}/api/gigs/${gigId}/applications/${applicationId}/accept`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  )
  const data = await res.json().catch(() => null)
  if (!res.ok || !data?.success) {
    throw new Error(data?.error?.message || 'Failed to accept applicant.')
  }
  return data.data.gig as GigRecord
}

export async function confirmGigCompletionOnBackend(
  accessToken: string,
  gigId: string
): Promise<{ gig: GigRecord; message: string }> {
  const res = await fetch(`${API_BASE_URL}/api/gigs/${gigId}/confirm-completion`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${accessToken}` },
  })
  const data = await res.json().catch(() => null)
  if (!res.ok || !data?.success) {
    throw new Error(data?.error?.message || 'Failed to confirm completion.')
  }
  return {
    gig: data.data as GigRecord,
    message: data.message || 'Completion confirmation recorded.',
  }
}

export async function fetchMyAssignedGigs(
  accessToken: string
): Promise<AssignedGigItem[]> {
  const res = await fetch(`${API_BASE_URL}/api/gigs/assigned/mine`, {
    method: 'GET',
    headers: { Authorization: `Bearer ${accessToken}` },
  })
  const data = await res.json().catch(() => null)
  if (!res.ok || !data?.success) {
    throw new Error(data?.error?.message || 'Failed to load your assigned gigs.')
  }
  return (data.data ?? []) as AssignedGigItem[]
}

export async function fetchGigDetailsFromBackend(
  accessToken: string,
  gigId: string
): Promise<GigDetailsRecord | null> {
  const res = await fetch(`${API_BASE_URL}/api/gigs/${gigId}`, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  })

  if (res.status === 404) {
    return null
  }

  const data = await res.json().catch(() => null)
  if (!res.ok || !data?.success) {
    throw new Error(data?.error?.message || 'Failed to load gig details.')
  }

  return data.data as GigDetailsRecord
}
