import { expect, test, type Page } from '@playwright/test'

function attachErrorCollectors(page: Page) {
  const pageErrors: string[] = []
  const failedRequests: string[] = []

  page.on('pageerror', (err) => {
    pageErrors.push(err.message)
  })

  page.on('requestfailed', (req) => {
    const url = req.url()
    if (url.startsWith('http://localhost:3000')) {
      failedRequests.push(`${req.method()} ${url}: ${req.failure()?.errorText || 'failed'}`)
    }
  })

  page.on('response', (res) => {
    const url = res.url()
    if (url.startsWith('http://localhost:3000') && res.status() >= 500) {
      failedRequests.push(`${res.status()} ${res.request().method()} ${url}`)
    }
  })

  return { pageErrors, failedRequests }
}

const PROTECTED_PATHS = [
  '/create-gig',
  '/my-gigs',
  '/profile',
  '/dashboard',
  '/gigs/00000000-0000-0000-0000-000000000000',
  '/users/00000000-0000-0000-0000-000000000000',
]

test.describe('Protected Route Guards & Auth Validation (Read-Only)', () => {
  test('all remaining protected routes redirect unauthenticated users to login', async ({ page }) => {
    const { pageErrors, failedRequests } = attachErrorCollectors(page)

    for (const targetPath of PROTECTED_PATHS) {
      await page.goto(targetPath)
      const expectedParam = encodeURIComponent(targetPath)
      await expect(page).toHaveURL(new RegExp(`/login\\?redirectedFrom=${expectedParam}$`))
      await expect(page.getByRole('heading', { name: /Welcome back/i })).toBeVisible()
    }

    expect(pageErrors).toEqual([])
    expect(failedRequests).toEqual([])
  })

  test('login page validates phone and email client-side without sending OTP', async ({ page }) => {
    const { pageErrors, failedRequests } = attachErrorCollectors(page)

    await page.goto('/login')

    // Invalid phone validation
    await page.getByLabel('Phone number').fill('123')
    await page.getByRole('button', { name: /Continue$/i }).click()
    await expect(page.locator('p.auth-error[role="alert"]')).toContainText(/valid phone number/i)

    // Switch to Email tab and test invalid email validation
    await page.getByRole('tab', { name: 'Email' }).click()
    await page.getByLabel('Email address').fill('not-an-email')
    await page.getByRole('button', { name: /Continue$/i }).click()
    await expect(page.locator('p.auth-error[role="alert"]')).toContainText(/valid email address/i)

    expect(pageErrors).toEqual([])
    expect(failedRequests).toEqual([])
  })

  test('signup page validates full name, phone, and email client-side without sending OTP', async ({ page }) => {
    const { pageErrors, failedRequests } = attachErrorCollectors(page)

    await page.goto('/signup')

    // Too-short full name
    await page.getByLabel('Full name').fill('A')
    await page.getByRole('button', { name: /Create Account/i }).click()
    await expect(page.locator('p.auth-error[role="alert"]')).toContainText(/at least 2 characters/i)

    // Valid name, invalid phone
    await page.getByLabel('Full name').fill('Alex Morgan')
    await page.getByLabel('Phone number').fill('12')
    await page.getByRole('button', { name: /Create Account/i }).click()
    await expect(page.locator('p.auth-error[role="alert"]')).toContainText(/valid phone number/i)

    // Switch to Email tab and test invalid email
    await page.getByRole('tab', { name: 'Email' }).click()
    await page.getByLabel('Email address').fill('bad@')
    await page.getByRole('button', { name: /Create Account/i }).click()
    await expect(page.locator('p.auth-error[role="alert"]')).toContainText(/valid email address/i)

    expect(pageErrors).toEqual([])
    expect(failedRequests).toEqual([])
  })

  test('auth callback error redirects to login and renders error banner', async ({ page }) => {
    const { pageErrors, failedRequests } = attachErrorCollectors(page)

    await page.goto('/auth/callback?error=access_denied')
    await expect(page).toHaveURL(/\/login\?error=access_denied/)
    await expect(page.locator('p.auth-error[role="alert"]')).toContainText('access_denied')

    expect(pageErrors).toEqual([])
    expect(failedRequests).toEqual([])
  })

  test('mobile viewport renders public pages without horizontal overflow', async ({ page }) => {
    const { pageErrors, failedRequests } = attachErrorCollectors(page)
    await page.setViewportSize({ width: 390, height: 844 })

    for (const route of ['/', '/login', '/signup']) {
      await page.goto(route)
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth
      )
      expect(overflow, `Horizontal overflow detected on ${route}`).toBe(false)
    }

    expect(pageErrors).toEqual([])
    expect(failedRequests).toEqual([])
  })
})
