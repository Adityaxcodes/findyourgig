import { test, expect } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

const PUBLIC_PAGES = ['/', '/login', '/signup']

test.describe('Phase 7: Accessibility (axe-core) & Local Performance Baselines', () => {
  for (const route of PUBLIC_PAGES) {
    test(`${route} has zero critical/serious axe-core violations and meets local load baseline`, async ({
      page,
    }) => {
      const startMs = Date.now()
      await page.goto(route, { waitUntil: 'load' })
      const loadMs = Date.now() - startMs

      // Local dev-server baseline: page load completes within 5000ms
      expect(loadMs).toBeLessThan(5000)

      const results = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
        .analyze()

      const seriousOrCritical = results.violations.filter(
        (v) => v.impact === 'critical' || v.impact === 'serious'
      )

      if (seriousOrCritical.length > 0) {
        const details = seriousOrCritical
          .map(
            (v) =>
              `[${v.impact}] ${v.id}: ${v.help}\n` +
              v.nodes
                .slice(0, 50)
                .map((n) => `  - ${n.target.join(' ')} :: ${n.failureSummary}`)
                .join('\n')
          )
          .join('\n')
        throw new Error(`Accessibility violations on ${route}:\n${details}`)
      }

      expect(seriousOrCritical).toEqual([])
    })
  }
})
