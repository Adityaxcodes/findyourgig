import { test, expect } from '@playwright/test'

const VIEWPORTS = [
  { name: 'mobile-375', width: 375, height: 812 },
  { name: 'mobile-390', width: 390, height: 844 },
  { name: 'tablet-768', width: 768, height: 1024 },
  { name: 'laptop-1024', width: 1024, height: 768 },
  { name: 'desktop-1440', width: 1440, height: 900 },
]

const PUBLIC_ROUTES = ['/', '/login', '/signup']

test.describe('Phase 6: Responsive Layout & Zero Horizontal Overflow', () => {
  for (const vp of VIEWPORTS) {
    for (const route of PUBLIC_ROUTES) {
      test(`${route} renders without horizontal overflow at ${vp.width}px (${vp.name})`, async ({
        page,
      }) => {
        await page.setViewportSize({ width: vp.width, height: vp.height })
        await page.goto(route, { waitUntil: 'networkidle' })

        const overflow = await page.evaluate(() => {
          return {
            scrollWidth: document.documentElement.scrollWidth,
            innerWidth: window.innerWidth,
          }
        })

        expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.innerWidth + 1)

        if (route === '/') {
          await expect(
            page.getByRole('heading', { level: 1 })
          ).toBeVisible()
        } else {
          await expect(
            page.getByRole('button', { name: /Continue|Send|Sign|Log/i }).first()
          ).toBeVisible()
        }
      })
    }
  }
})
