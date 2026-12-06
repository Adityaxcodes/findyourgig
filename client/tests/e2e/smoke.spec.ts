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

test.describe('FindYourGig Phase 1 Smoke Tests (Read-Only)', () => {
  test('landing page loads and renders main navigation and hero content', async ({ page }) => {
    const { pageErrors, failedRequests } = attachErrorCollectors(page)

    const response = await page.goto('/')
    expect(response?.status()).toBeLessThan(400)

    const nav = page.getByRole('navigation', { name: 'Main navigation' })
    await expect(nav).toBeVisible()
    await expect(nav.getByRole('link', { name: 'Log in' })).toBeVisible()
    await expect(nav.getByRole('link', { name: /Sign up/i })).toBeVisible()

    await expect(
      page.getByRole('heading', { level: 1, name: /Everything you need\./i })
    ).toBeVisible()

    expect(pageErrors).toEqual([])
    expect(failedRequests).toEqual([])
  })

  test('main navigation routes to login and signup pages cleanly', async ({ page }) => {
    const { pageErrors, failedRequests } = attachErrorCollectors(page)

    await page.goto('/')
    const nav = page.getByRole('navigation', { name: 'Main navigation' })

    await nav.getByRole('link', { name: 'Log in' }).click()
    await expect(page).toHaveURL(/\/login$/)
    await expect(page.getByRole('heading', { name: /Welcome back/i })).toBeVisible()
    await expect(page.getByRole('tab', { name: 'Phone' })).toBeVisible()
    await expect(page.getByRole('tab', { name: 'Email' })).toBeVisible()
    await expect(page.getByRole('button', { name: /Continue with Google/i })).toBeVisible()

    await page.goto('/')
    await nav.getByRole('link', { name: /Sign up/i }).click()
    await expect(page).toHaveURL(/\/signup$/)
    await expect(
      page.getByRole('heading', { level: 2, name: /Find your people\./i })
    ).toBeVisible()
    await expect(page.getByLabel('Full name')).toBeVisible()
    await expect(page.getByRole('tab', { name: 'Phone' })).toBeVisible()
    await expect(page.getByRole('tab', { name: 'Email' })).toBeVisible()
    await expect(page.getByRole('button', { name: /Continue with Google/i })).toBeVisible()

    expect(pageErrors).toEqual([])
    expect(failedRequests).toEqual([])
  })

  test('protected routes redirect unauthenticated users to login', async ({ page }) => {
    const { pageErrors, failedRequests } = attachErrorCollectors(page)

    await page.goto('/browse')
    await expect(page).toHaveURL(/\/login\?redirectedFrom=%2Fbrowse/)
    await expect(page.getByRole('heading', { name: /Welcome back/i })).toBeVisible()

    await page.goto('/chat')
    await expect(page).toHaveURL(/\/login\?redirectedFrom=%2Fchat/)
    await expect(page.getByRole('heading', { name: /Welcome back/i })).toBeVisible()

    expect(pageErrors).toEqual([])
    expect(failedRequests).toEqual([])
  })
})
