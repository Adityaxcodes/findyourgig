export interface UserProfile {
  id: string
  fullName: string
  phone: string
  createdAt: string
  updatedAt: string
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
 * Maps Supabase Auth errors to clear, user-friendly messages.
 */
export function mapAuthError(error: unknown, mode: 'signup' | 'login' | 'otp'): {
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
      message: 'No account found with this phone number. Please sign up first.',
      isUnregistered: true,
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
 * Syncs or creates the user's PostgreSQL profile via the Express backend.
 */
export async function syncProfileWithBackend(
  accessToken: string,
  fullName?: string
): Promise<UserProfile> {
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

  return data.user as UserProfile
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
