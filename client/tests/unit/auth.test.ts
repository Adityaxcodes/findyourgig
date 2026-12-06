import { describe, expect, it } from 'vitest'
import { formatE164Phone, mapAuthError, normalizeEmail } from '@/lib/auth'

describe('formatE164Phone', () => {
  it('formats standard 10-digit Indian local numbers', () => {
    expect(formatE164Phone('+91', '9876543210')).toBe('+919876543210')
    expect(formatE164Phone('+91', '98765 43210')).toBe('+919876543210')
  })

  it('strips leading trunk 0 and deduplicates country code', () => {
    expect(formatE164Phone('+91', '09876543210')).toBe('+919876543210')
    expect(formatE164Phone('+91', '919876543210')).toBe('+919876543210')
  })

  it('preserves valid explicit E.164 input', () => {
    expect(formatE164Phone('+91', '+1 (555) 123-4567')).toBe('+15551234567')
  })

  it('rejects empty or invalid numbers', () => {
    expect(formatE164Phone('+91', '')).toBeNull()
    expect(formatE164Phone('+91', '123')).toBeNull()
    expect(formatE164Phone('+91', 'abc')).toBeNull()
  })
})

describe('normalizeEmail', () => {
  it('trims and lowercases valid email addresses', () => {
    expect(normalizeEmail('  Alex.Morgan@Example.COM  ')).toBe('alex.morgan@example.com')
  })

  it('rejects invalid or empty email addresses', () => {
    expect(normalizeEmail('')).toBeNull()
    expect(normalizeEmail('not-an-email')).toBeNull()
    expect(normalizeEmail('bad@')).toBeNull()
    expect(normalizeEmail(`${'a'.repeat(250)}@b.co`)).toBeNull()
  })
})

describe('mapAuthError', () => {
  it('maps unregistered login errors differently for phone vs email', () => {
    const phoneErr = mapAuthError(new Error('Signups not allowed for otp'), 'login', 'phone')
    expect(phoneErr.isUnregistered).toBe(true)
    expect(phoneErr.message).toMatch(/phone number/i)

    const emailErr = mapAuthError(new Error('Signups not allowed for otp'), 'login', 'email')
    expect(emailErr.isUnregistered).toBe(true)
    expect(emailErr.message).toMatch(/email address/i)
  })

  it('maps expired and invalid OTP errors cleanly', () => {
    expect(mapAuthError(new Error('Token has expired'), 'otp').message).toMatch(/expired/i)
    expect(mapAuthError(new Error('Invalid OTP token'), 'otp').message).toMatch(/Invalid verification code/i)
  })

  it('maps email rate limit and SMTP errors', () => {
    expect(
      mapAuthError(new Error('over_email_send_rate_limit'), 'signup', 'email').message
    ).toMatch(/Too many verification emails/i)
    expect(
      mapAuthError(new Error('Error sending confirmation email'), 'signup', 'email').message
    ).toMatch(/Unable to send verification email/i)
  })
})
