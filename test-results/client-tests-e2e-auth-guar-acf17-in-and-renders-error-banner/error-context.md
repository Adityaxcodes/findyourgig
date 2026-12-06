# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: client/tests/e2e/auth-guards.spec.ts >> Protected Route Guards & Auth Validation (Read-Only) >> auth callback error redirects to login and renders error banner
- Location: client/tests/e2e/auth-guards.spec.ts:98:3

# Error details

```
Error: page.goto: Protocol error (Page.navigate): Cannot navigate to invalid URL
Call log:
  - navigating to "/auth/callback?error=access_denied", waiting until "load"

```

# Test source

```ts
  1   | import { expect, test, type Page } from '@playwright/test'
  2   | 
  3   | function attachErrorCollectors(page: Page) {
  4   |   const pageErrors: string[] = []
  5   |   const failedRequests: string[] = []
  6   | 
  7   |   page.on('pageerror', (err) => {
  8   |     pageErrors.push(err.message)
  9   |   })
  10  | 
  11  |   page.on('requestfailed', (req) => {
  12  |     const url = req.url()
  13  |     if (url.startsWith('http://localhost:3000')) {
  14  |       failedRequests.push(`${req.method()} ${url}: ${req.failure()?.errorText || 'failed'}`)
  15  |     }
  16  |   })
  17  | 
  18  |   page.on('response', (res) => {
  19  |     const url = res.url()
  20  |     if (url.startsWith('http://localhost:3000') && res.status() >= 500) {
  21  |       failedRequests.push(`${res.status()} ${res.request().method()} ${url}`)
  22  |     }
  23  |   })
  24  | 
  25  |   return { pageErrors, failedRequests }
  26  | }
  27  | 
  28  | const PROTECTED_PATHS = [
  29  |   '/create-gig',
  30  |   '/my-gigs',
  31  |   '/profile',
  32  |   '/dashboard',
  33  |   '/gigs/00000000-0000-0000-0000-000000000000',
  34  |   '/users/00000000-0000-0000-0000-000000000000',
  35  | ]
  36  | 
  37  | test.describe('Protected Route Guards & Auth Validation (Read-Only)', () => {
  38  |   test('all remaining protected routes redirect unauthenticated users to login', async ({ page }) => {
  39  |     const { pageErrors, failedRequests } = attachErrorCollectors(page)
  40  | 
  41  |     for (const targetPath of PROTECTED_PATHS) {
  42  |       await page.goto(targetPath)
  43  |       const expectedParam = encodeURIComponent(targetPath)
  44  |       await expect(page).toHaveURL(new RegExp(`/login\\?redirectedFrom=${expectedParam}$`))
  45  |       await expect(page.getByRole('heading', { name: /Welcome back/i })).toBeVisible()
  46  |     }
  47  | 
  48  |     expect(pageErrors).toEqual([])
  49  |     expect(failedRequests).toEqual([])
  50  |   })
  51  | 
  52  |   test('login page validates phone and email client-side without sending OTP', async ({ page }) => {
  53  |     const { pageErrors, failedRequests } = attachErrorCollectors(page)
  54  | 
  55  |     await page.goto('/login')
  56  | 
  57  |     // Invalid phone validation
  58  |     await page.getByLabel('Phone number').fill('123')
  59  |     await page.getByRole('button', { name: /Continue$/i }).click()
  60  |     await expect(page.locator('p.auth-error[role="alert"]')).toContainText(/valid phone number/i)
  61  | 
  62  |     // Switch to Email tab and test invalid email validation
  63  |     await page.getByRole('tab', { name: 'Email' }).click()
  64  |     await page.getByLabel('Email address').fill('not-an-email')
  65  |     await page.getByRole('button', { name: /Continue$/i }).click()
  66  |     await expect(page.locator('p.auth-error[role="alert"]')).toContainText(/valid email address/i)
  67  | 
  68  |     expect(pageErrors).toEqual([])
  69  |     expect(failedRequests).toEqual([])
  70  |   })
  71  | 
  72  |   test('signup page validates full name, phone, and email client-side without sending OTP', async ({ page }) => {
  73  |     const { pageErrors, failedRequests } = attachErrorCollectors(page)
  74  | 
  75  |     await page.goto('/signup')
  76  | 
  77  |     // Too-short full name
  78  |     await page.getByLabel('Full name').fill('A')
  79  |     await page.getByRole('button', { name: /Create Account/i }).click()
  80  |     await expect(page.locator('p.auth-error[role="alert"]')).toContainText(/at least 2 characters/i)
  81  | 
  82  |     // Valid name, invalid phone
  83  |     await page.getByLabel('Full name').fill('Alex Morgan')
  84  |     await page.getByLabel('Phone number').fill('12')
  85  |     await page.getByRole('button', { name: /Create Account/i }).click()
  86  |     await expect(page.locator('p.auth-error[role="alert"]')).toContainText(/valid phone number/i)
  87  | 
  88  |     // Switch to Email tab and test invalid email
  89  |     await page.getByRole('tab', { name: 'Email' }).click()
  90  |     await page.getByLabel('Email address').fill('bad@')
  91  |     await page.getByRole('button', { name: /Create Account/i }).click()
  92  |     await expect(page.locator('p.auth-error[role="alert"]')).toContainText(/valid email address/i)
  93  | 
  94  |     expect(pageErrors).toEqual([])
  95  |     expect(failedRequests).toEqual([])
  96  |   })
  97  | 
  98  |   test('auth callback error redirects to login and renders error banner', async ({ page }) => {
  99  |     const { pageErrors, failedRequests } = attachErrorCollectors(page)
  100 | 
> 101 |     await page.goto('/auth/callback?error=access_denied')
      |                ^ Error: page.goto: Protocol error (Page.navigate): Cannot navigate to invalid URL
  102 |     await expect(page).toHaveURL(/\/login\?error=access_denied/)
  103 |     await expect(page.locator('p.auth-error[role="alert"]')).toContainText('access_denied')
  104 | 
  105 |     expect(pageErrors).toEqual([])
  106 |     expect(failedRequests).toEqual([])
  107 |   })
  108 | 
  109 |   test('mobile viewport renders public pages without horizontal overflow', async ({ page }) => {
  110 |     const { pageErrors, failedRequests } = attachErrorCollectors(page)
  111 |     await page.setViewportSize({ width: 390, height: 844 })
  112 | 
  113 |     for (const route of ['/', '/login', '/signup']) {
  114 |       await page.goto(route)
  115 |       const overflow = await page.evaluate(
  116 |         () => document.documentElement.scrollWidth > window.innerWidth
  117 |       )
  118 |       expect(overflow, `Horizontal overflow detected on ${route}`).toBe(false)
  119 |     }
  120 | 
  121 |     expect(pageErrors).toEqual([])
  122 |     expect(failedRequests).toEqual([])
  123 |   })
  124 | })
  125 | 
```