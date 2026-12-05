import { getSupabaseBrowserClient } from './supabase/client'

export interface UserProfile {
  id: string
  fullName: string
  bio?: string | null
  phone: string | null
  locationName?: string | null
  latitude?: number | null
  longitude?: number | null
  profilePhotoUrl?: string | null
  createdAt: string
  updatedAt: string
}

export interface UpdateUserProfilePayload {
  fullName?: string
  bio?: string | null
  locationName?: string | null
  latitude?: number | null
  longitude?: number | null
  profilePhotoUrl?: string | null
}

export interface PublicProfileGigItem {
  id: string
  title: string
  category: string
  customCategory: string | null
  locationName: string
  workDate: string
  paymentType: string
  paymentAmount: string | null
  status?: string
  completedAt?: string | null
  createdAt?: string
}

export interface PublicProfileReviewItem {
  id: string
  rating: number
  comment: string | null
  createdAt: string
  gig: {
    id: string
    title: string
  }
  reviewer: {
    id: string
    fullName: string
    profilePhotoUrl: string | null
  }
}

export interface PublicUserProfileResponse {
  profile: {
    id: string
    fullName: string
    bio: string | null
    locationName: string | null
    profilePhotoUrl: string | null
    memberSince: string
    isOwnProfile: boolean
  }
  stats: {
    workerCompletedCount: number
    ownerListedCount: number
    averageRating: number | null
    reviewCount: number
  }
  workerCompletedGigs: PublicProfileGigItem[]
  ownerListedGigs: PublicProfileGigItem[]
  reviews?: PublicProfileReviewItem[]
}

/**
 * Formats a country calling code and local phone number into strict E.164 format (+[country][national]).
 * Handles:
 * - Full numbers already including '+' (e.g. "+919876543210" or "+1 (555) 123-4567")
 * - Numbers with country code already typed without '+' (e.g. "919876543210")
 * - Numbers with trunk prefix 0 or 00 (e.g. "09876543210" or "0091...")
 * - Local numbers with formatting (spaces, hyphens, parentheses)
 * Returns null if invalid or not compliant with E.164 standards.
 */
export function formatE164Phone(countryCode: string, rawPhone: string): string | null {
  if (!rawPhone || typeof rawPhone !== 'string') return null

  const trimmed = rawPhone.trim()
  if (!trimmed) return null

  // If user entered a number starting with "+", treat as complete international number
  if (trimmed.startsWith('+')) {
    const digits = trimmed.slice(1).replace(/\D/g, '')
    if (digits.length >= 7 && digits.length <= 15 && /^\+[1-9]\d{6,14}$/.test(`+${digits}`)) {
      return `+${digits}`
    }
    return null
  }

  // Extract digits for country code and input
  const codeDigits = countryCode.replace(/\D/g, '')
  let phoneDigits = trimmed.replace(/\D/g, '')

  // Remove international dialing prefix "00" if present
  if (phoneDigits.startsWith('00')) {
    phoneDigits = phoneDigits.slice(2)
  } else if (phoneDigits.startsWith('0')) {
    // Remove local trunk prefix 0 (common in India, UK, Australia, etc.)
    phoneDigits = phoneDigits.replace(/^0+/, '')
  }

  // Deduplicate country code if user already typed it in the phone input
  // e.g. code is "91" and input is "919876543210" (12 digits, national is 10)
  if (phoneDigits.startsWith(codeDigits) && phoneDigits.length > codeDigits.length + 6) {
    phoneDigits = phoneDigits.slice(codeDigits.length)
  }

  const fullNumber = `+${codeDigits}${phoneDigits}`
  const totalDigits = codeDigits.length + phoneDigits.length

  if (totalDigits >= 7 && totalDigits <= 15 && /^\+[1-9]\d{6,14}$/.test(fullNumber)) {
    return fullNumber
  }

  return null
}

/**
 * Validates and normalizes an email address for passwordless Email OTP.
 * Returns null if invalid.
 */
export function normalizeEmail(rawEmail: string): string | null {
  if (!rawEmail || typeof rawEmail !== 'string') return null
  const trimmed = rawEmail.trim().toLowerCase()
  if (!trimmed || trimmed.length > 254) return null
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
  return emailRegex.test(trimmed) ? trimmed : null
}

/**
 * Maps Supabase Auth errors to clear, user-friendly messages.
 */
export function mapAuthError(
  error: unknown,
  mode: 'signup' | 'login' | 'otp',
  channel: 'phone' | 'email' = 'phone'
): {
  message: string
  isUnregistered?: boolean
} {
  const rawMessage =
    error instanceof Error
      ? error.message
      : typeof error === 'object' && error !== null && 'message' in error
        ? String((error as { message: unknown }).message)
        : 'Something went wrong. Please try again.'

  const lower = rawMessage.toLowerCase()

  if (mode === 'login' && (lower.includes('signups not allowed') || lower.includes('user not found'))) {
    return {
      message:
        channel === 'email'
          ? 'No account found with this email address. Please sign up first.'
          : 'No account found with this phone number. Please sign up first.',
      isUnregistered: true,
    }
  }

  if (lower.includes('unable to validate email') || lower.includes('invalid email')) {
    return {
      message: 'Please enter a valid email address.',
    }
  }

  if (lower.includes('email rate limit') || lower.includes('over_email_send_rate_limit')) {
    return {
      message: 'Too many verification emails sent. Please wait a minute and try again.',
    }
  }

  if (lower.includes('error sending') || lower.includes('smtp')) {
    return {
      message:
        'Unable to send verification email right now. Please check your Supabase Email/SMTP settings or try again shortly.',
    }
  }

  if (lower.includes('unsupported phone provider') || lower.includes('sms provider')) {
    return {
      message: 'Phone authentication is not enabled or SMS provider is not configured in Supabase. You can enable Phone auth and add a Test Phone Number in your Supabase Dashboard under Authentication -> Providers -> Phone.',
    }
  }

  if (lower.includes('unsupported phone number format') || lower.includes('invalid phone number')) {
    return {
      message: 'Invalid phone number format. Please enter a valid number (e.g. 10 digits for India).',
    }
  }

  if (lower.includes('expired') || lower.includes('otp_expired')) {
    return {
      message: 'This verification code has expired. Please request a new code.',
    }
  }

  if (lower.includes('invalid') && (lower.includes('token') || lower.includes('otp'))) {
    return {
      message: 'Invalid verification code. Please double-check and try again.',
    }
  }

  if (lower.includes('rate limit') || lower.includes('too many requests') || lower.includes('seconds')) {
    return {
      message: rawMessage,
    }
  }

  return { message: rawMessage }
}

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5001'

/**
 * Initiates Supabase Google OAuth PKCE flow, preserving an optional safe post-login redirect path.
 */
export async function signInWithGoogle(redirectedFrom?: string | null): Promise<void> {
  const supabase = getSupabaseBrowserClient()
  const callbackUrl = new URL('/auth/callback', window.location.origin)
  if (redirectedFrom && redirectedFrom.startsWith('/') && !redirectedFrom.startsWith('//')) {
    callbackUrl.searchParams.set('next', redirectedFrom)
  }

  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: callbackUrl.toString(),
    },
  })

  if (error) {
    throw new Error(error.message || 'Unable to start Google sign-in.')
  }
}

/**
 * Syncs or creates the user's PostgreSQL profile via the Express backend
 * and reports whether this was a newly created user.
 */
export async function syncProfileWithStatus(
  accessToken: string,
  fullName?: string
): Promise<{ user: UserProfile; isNewUser: boolean }> {
  const res = await fetch(`${API_BASE_URL}/api/auth/profile`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify(fullName ? { fullName } : {}),
  })

  const data = await res.json().catch(() => null)
  if (!res.ok || !data?.success) {
    throw new Error(data?.error || 'Failed to sync your profile with the server.')
  }

  return {
    user: data.user as UserProfile,
    isNewUser: Boolean(data.isNewUser),
  }
}

/**
 * Syncs or creates the user's PostgreSQL profile via the Express backend.
 */
export async function syncProfileWithBackend(
  accessToken: string,
  fullName?: string
): Promise<UserProfile> {
  const { user } = await syncProfileWithStatus(accessToken, fullName)
  return user
}

/**
 * Fetches the authenticated user's profile from the Express backend.
 */
export async function fetchProfileFromBackend(accessToken: string): Promise<UserProfile | null> {
  const res = await fetch(`${API_BASE_URL}/api/auth/me`, {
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
    throw new Error(data?.error || 'Failed to load profile.')
  }

  return data.user as UserProfile
}

/**
 * Fetches the authenticated user's profile from GET /api/users/me.
 */
export async function fetchUserProfileFromBackend(accessToken: string): Promise<UserProfile | null> {
  const res = await fetch(`${API_BASE_URL}/api/users/me`, {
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
    throw new Error(data?.error || 'Failed to load user profile.')
  }

  return data.user as UserProfile
}

/**
 * Updates the authenticated user's profile via PATCH /api/users/me.
 */
export async function updateUserProfileOnBackend(
  accessToken: string,
  payload: UpdateUserProfilePayload
): Promise<UserProfile> {
  const res = await fetch(`${API_BASE_URL}/api/users/me`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify(payload),
  })

  const data = await res.json().catch(() => null)
  if (!res.ok || !data?.success) {
    throw new Error(data?.error || 'Failed to update your profile.')
  }

  return data.user as UserProfile
}

export async function fetchPublicUserProfile(
  accessToken: string,
  userId: string
): Promise<PublicUserProfileResponse | null> {
  const res = await fetch(`${API_BASE_URL}/api/users/${userId}`, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
    cache: 'no-store',
  })

  if (res.status === 404) return null
  const data = await res.json().catch(() => null)
  if (!res.ok || !data?.success || !data?.data) {
    throw new Error(data?.error || 'Failed to load user profile.')
  }
  return data.data as PublicUserProfileResponse
}

const ALLOWED_PHOTO_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
])
const MAX_PHOTO_BYTES = 5 * 1024 * 1024 // 5 MB

/**
 * Uploads a profile photo to Supabase Storage under `<userId>/<timestamp>.<ext>`
 * and returns its public URL.
 */
export async function uploadProfilePhoto(userId: string, file: File): Promise<string> {
  if (!ALLOWED_PHOTO_TYPES.has(file.type)) {
    throw new Error('Please upload a JPEG, PNG, WebP, or GIF image.')
  }

  if (file.size > MAX_PHOTO_BYTES) {
    throw new Error('Profile photo must be 5 MB or smaller.')
  }

  const ext = file.name.split('.').pop()?.toLowerCase() || 'jpg'
  const filePath = `${userId}/${Date.now()}.${ext}`
  const supabase = getSupabaseBrowserClient()

  const { error: uploadError } = await supabase.storage
    .from('profile-photos')
    .upload(filePath, file, {
      cacheControl: '3600',
      upsert: true,
    })

  if (uploadError) {
    throw new Error(uploadError.message || 'Failed to upload profile photo.')
  }

  const { data } = supabase.storage.from('profile-photos').getPublicUrl(filePath)
  if (!data?.publicUrl) {
    throw new Error('Could not retrieve uploaded photo URL.')
  }

  return data.publicUrl
}
