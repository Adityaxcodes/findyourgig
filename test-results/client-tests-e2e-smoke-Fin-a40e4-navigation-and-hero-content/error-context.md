# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: client/tests/e2e/smoke.spec.ts >> FindYourGig Phase 1 Smoke Tests (Read-Only) >> landing page loads and renders main navigation and hero content
- Location: client/tests/e2e/smoke.spec.ts:29:3

# Error details

```
Error: page.goto: Protocol error (Page.navigate): Cannot navigate to invalid URL
Call log:
  - navigating to "/", waiting until "load"

```

# Test source

```ts
  1  | import { expect, test, type Page } from '@playwright/test'
  2  | 
  3  | function attachErrorCollectors(page: Page) {
  4  |   const pageErrors: string[] = []
  5  |   const failedRequests: string[] = []
  6  | 
  7  |   page.on('pageerror', (err) => {
  8  |     pageErrors.push(err.message)
  9  |   })
  10 | 
  11 |   page.on('requestfailed', (req) => {
  12 |     const url = req.url()
  13 |     if (url.startsWith('http://localhost:3000')) {
  14 |       failedRequests.push(`${req.method()} ${url}: ${req.failure()?.errorText || 'failed'}`)
  15 |     }
  16 |   })
  17 | 
  18 |   page.on('response', (res) => {
  19 |     const url = res.url()
  20 |     if (url.startsWith('http://localhost:3000') && res.status() >= 500) {
  21 |       failedRequests.push(`${res.status()} ${res.request().method()} ${url}`)
  22 |     }
  23 |   })
  24 | 
  25 |   return { pageErrors, failedRequests }
  26 | }
  27 | 
  28 | test.describe('FindYourGig Phase 1 Smoke Tests (Read-Only)', () => {
  29 |   test('landing page loads and renders main navigation and hero content', async ({ page }) => {
  30 |     const { pageErrors, failedRequests } = attachErrorCollectors(page)
  31 | 
> 32 |     const response = await page.goto('/')
     |                                 ^ Error: page.goto: Protocol error (Page.navigate): Cannot navigate to invalid URL
  33 |     expect(response?.status()).toBeLessThan(400)
  34 | 
  35 |     const nav = page.getByRole('navigation', { name: 'Main navigation' })
  36 |     await expect(nav).toBeVisible()
  37 |     await expect(nav.getByRole('link', { name: 'Log in' })).toBeVisible()
  38 |     await expect(nav.getByRole('link', { name: /Sign up/i })).toBeVisible()
  39 | 
  40 |     await expect(
  41 |       page.getByRole('heading', { level: 1, name: /Everything you need\./i })
  42 |     ).toBeVisible()
  43 | 
  44 |     expect(pageErrors).toEqual([])
  45 |     expect(failedRequests).toEqual([])
  46 |   })
  47 | 
  48 |   test('main navigation routes to login and signup pages cleanly', async ({ page }) => {
  49 |     const { pageErrors, failedRequests } = attachErrorCollectors(page)
  50 | 
  51 |     await page.goto('/')
  52 |     const nav = page.getByRole('navigation', { name: 'Main navigation' })
  53 | 
  54 |     await nav.getByRole('link', { name: 'Log in' }).click()
  55 |     await expect(page).toHaveURL(/\/login$/)
  56 |     await expect(page.getByRole('heading', { name: /Welcome back/i })).toBeVisible()
  57 |     await expect(page.getByRole('tab', { name: 'Phone' })).toBeVisible()
  58 |     await expect(page.getByRole('tab', { name: 'Email' })).toBeVisible()
  59 |     await expect(page.getByRole('button', { name: /Continue with Google/i })).toBeVisible()
  60 | 
  61 |     await page.goto('/')
  62 |     await nav.getByRole('link', { name: /Sign up/i }).click()
  63 |     await expect(page).toHaveURL(/\/signup$/)
  64 |     await expect(
  65 |       page.getByRole('heading', { level: 2, name: /Find your people\./i })
  66 |     ).toBeVisible()
  67 |     await expect(page.getByLabel('Full name')).toBeVisible()
  68 |     await expect(page.getByRole('tab', { name: 'Phone' })).toBeVisible()
  69 |     await expect(page.getByRole('tab', { name: 'Email' })).toBeVisible()
  70 |     await expect(page.getByRole('button', { name: /Continue with Google/i })).toBeVisible()
  71 | 
  72 |     expect(pageErrors).toEqual([])
  73 |     expect(failedRequests).toEqual([])
  74 |   })
  75 | 
  76 |   test('protected routes redirect unauthenticated users to login', async ({ page }) => {
  77 |     const { pageErrors, failedRequests } = attachErrorCollectors(page)
  78 | 
  79 |     await page.goto('/browse')
  80 |     await expect(page).toHaveURL(/\/login\?redirectedFrom=%2Fbrowse/)
  81 |     await expect(page.getByRole('heading', { name: /Welcome back/i })).toBeVisible()
  82 | 
  83 |     await page.goto('/chat')
  84 |     await expect(page).toHaveURL(/\/login\?redirectedFrom=%2Fchat/)
  85 |     await expect(page.getByRole('heading', { name: /Welcome back/i })).toBeVisible()
  86 | 
  87 |     expect(pageErrors).toEqual([])
  88 |     expect(failedRequests).toEqual([])
  89 |   })
  90 | })
  91 | 
```