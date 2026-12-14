import { describe, expect, it } from 'vitest'
import { mapAuthError, normalizeEmail } from '@/lib/auth'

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
  it('maps unregistered login errors for email auth', () => {
    const emailErr = mapAuthError(new Error('Signups not allowed for otp'), 'login')
    expect(emailErr.isUnregistered).toBe(true)
    expect(emailErr.message).toMatch(/email address/i)
  })

  it('maps expired and invalid OTP errors cleanly', () => {
    expect(mapAuthError(new Error('Token has expired'), 'otp').message).toMatch(/expired/i)
    expect(mapAuthError(new Error('Invalid OTP token'), 'otp').message).toMatch(/Invalid verification code/i)
  })

  it('maps email rate limit and SMTP errors', () => {
    expect(
      mapAuthError(new Error('over_email_send_rate_limit'), 'signup').message
    ).toMatch(/Too many verification emails/i)
    expect(
      mapAuthError(new Error('Error sending confirmation email'), 'signup').message
    ).toMatch(/Unable to send verification email/i)
  })
})
