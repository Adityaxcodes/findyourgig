import { expect, test } from '@playwright/test'
import {
  createThreeUserFixture,
  type MultiUserFixture,
} from './fixtures/authFixture'

const MUTATION_ENABLED = process.env.ALLOW_TEST_DATA_MUTATION === 'true'

test.describe('Phase 2: Authenticated Marketplace Journeys (3 Isolated Contexts)', () => {
  test.describe.configure({ mode: 'serial' })
  test.skip(
    !MUTATION_ENABLED,
    'Skipped unless ALLOW_TEST_DATA_MUTATION=true and TEST_SUPABASE_PROJECT_REF are set.'
  )

  let fx: MultiUserFixture
  let createdGigId = ''
  let gigTitle = ''
  let conversationId = ''

  test.beforeAll(async ({ browser, baseURL }) => {
    fx = await createThreeUserFixture(browser, baseURL || 'http://localhost:3000')
    gigTitle = `QA Playwright Gig ${Date.now()}`
  })

  test.afterAll(async () => {
    if (fx) {
      await fx.cleanup()
    }
  })

  test('1. Session & Profile: Creator updates bio and verifies persistence on reload', async () => {
    const { page } = fx.creator

    await page.goto('/profile')
    await expect(page.getByRole('heading', { name: /Welcome,/i })).toBeVisible({
      timeout: 15000,
    })

    const bioText = 'Reliable QA creator testing profile persistence.'
    await page.getByLabel('Short Bio').fill(bioText)
    await page.getByRole('button', { name: /Save Profile/i }).click()

    // Saving profile redirects to /browse
    await expect(page).toHaveURL(/\/browse$/, { timeout: 15000 })

    // Revisit /profile and verify persisted bio
    await page.goto('/profile')
    await expect(page.getByLabel('Short Bio')).toHaveValue(bioText, {
      timeout: 10000,
    })
  })

  test('2. Browse & Location: Enforces suggestion selection, radius filtering, and zero coordinate leakage', async () => {
    const { page, context } = fx.worker

    // Grant geolocation permission and mock Hyderabad coordinates internally
    await context.grantPermissions(['geolocation'])
    await context.setGeolocation({ latitude: 17.385, longitude: 78.4867 })

    await page.goto('/browse')
    await expect(page.getByRole('heading', { name: /Browse gigs\./i })).toBeVisible({
      timeout: 15000,
    })

    // Open location selector
    await page.getByRole('button', { name: /Select Location|Hyderabad|Current Location/i }).click()

    // Typing arbitrary free-text without selecting a suggestion must keep Apply Location disabled
    const locInput = page.getByLabel('Search location')
    await locInput.fill('Random Unselected Place')
    await expect(page.getByRole('button', { name: 'Apply Location' })).toBeDisabled()

    // Quick City selection works and displays active location bar without raw coordinates
    await page.getByRole('button', { name: 'Hyderabad', exact: true }).click()
    const statusBar = page.locator('.browse-active-location-bar')
    await expect(statusBar).toContainText(/Within 10 km of Hyderabad/i)

    // Verify no raw coordinates appear anywhere in visible body text
    const bodyText = await page.locator('body').innerText()
    expect(bodyText).not.toMatch(/17\.385/)
    expect(bodyText).not.toMatch(/78\.4867/)
  })

  test('3. Create Gig: Creator publishes a gig using LocationAutocomplete', async () => {
    const { page, context } = fx.creator
    await context.grantPermissions(['geolocation'])
    await context.setGeolocation({ latitude: 17.4483, longitude: 78.3915 })

    await page.goto('/create-gig')
    await expect(page.getByRole('heading', { name: /Create a gig\./i })).toBeVisible({
      timeout: 15000,
    })

    await page.getByPlaceholder('e.g. Event Assistance Required').fill(gigTitle)
    await page
      .getByPlaceholder(/Describe the work, expectations/i)
      .fill('Automated Playwright E2E test gig for lifecycle verification.')

    // Use Current Location (reverse-geocoded on backend, never showing coordinates)
    await page.getByRole('button', { name: /Use Current Location/i }).click()
    await expect(page.getByLabel('Search location')).not.toHaveValue('', {
      timeout: 10000,
    })

    // Verify coordinate strings are NOT placed in the location input
    const locVal = await page.getByLabel('Search location').inputValue()
    expect(locVal).not.toMatch(/17\.4483/)
    expect(locVal).not.toMatch(/78\.3915/)

    // Fixed payment amount
    await page.getByPlaceholder('e.g. 800').fill('750')

    await page.getByRole('button', { name: /Publish Gig/i }).click()
    await expect(
      page.getByRole('heading', { name: /Gig published!/i })
    ).toBeVisible({
      timeout: 15000,
    })

    // Navigate to My Gigs and capture createdGigId via View Details link
    await page.goto('/my-gigs')
    await expect(page.getByText(gigTitle)).toBeVisible({ timeout: 10000 })

    // Fetch created gig ID from /api/gigs/mine using Creator's token for direct URL navigation in subsequent steps
    const mineRes = await page.evaluate(async (token) => {
      const r = await fetch('http://localhost:5001/api/gigs/mine', {
        headers: { Authorization: `Bearer ${token}` },
      })
      return r.json()
    }, fx.creator.accessToken)
    const found = (mineRes.data || []).find((g: { title: string }) => g.title === gigTitle)
    expect(found?.id).toBeTruthy()
    createdGigId = found.id
  })

  test('4. Chat & Realtime: Worker starts gig chat, exchanges live messages with Creator, ThirdParty is blocked', async () => {
    const workerPage = fx.worker.page
    const creatorPage = fx.creator.page
    const thirdPage = fx.thirdParty.page

    // Worker opens gig details and clicks Chat with Creator
    await workerPage.goto(`/gigs/${createdGigId}`)
    await expect(workerPage.getByRole('heading', { name: gigTitle })).toBeVisible({
      timeout: 15000,
    })
    await workerPage.getByRole('button', { name: /Chat with Creator/i }).click()
    await expect(workerPage).toHaveURL(/\/chat\?conversation=/, { timeout: 15000 })
    conversationId = new URL(workerPage.url()).searchParams.get('conversation') || ''
    expect(conversationId).toBeTruthy()

    // Verify gig context (title + payment) appears in chat header
    await expect(workerPage.locator('.chat-thread-header')).toContainText(gigTitle)
    await expect(workerPage.locator('.chat-thread-header')).toContainText('750')

    // Creator opens the same conversation in Creator's isolated browser context
    await creatorPage.goto(`/chat?conversation=${conversationId}`)
    await expect(creatorPage.locator('.chat-thread-header')).toContainText(gigTitle, {
      timeout: 15000,
    })

    // Worker sends a message -> Creator receives it in real time without reload
    const workerMsg = `Hello Creator from Playwright ${Date.now()}`
    await workerPage.getByLabel('Message input').fill(workerMsg)
    await workerPage.getByRole('button', { name: 'Send message' }).click()
    await expect(
      creatorPage.locator('p.chat-bubble-text', { hasText: workerMsg })
    ).toBeVisible({ timeout: 10000 })

    // Creator replies -> Worker receives it in real time without reload
    const creatorReply = `Hello Worker reply ${Date.now()}`
    await creatorPage.getByLabel('Message input').fill(creatorReply)
    await creatorPage.getByRole('button', { name: 'Send message' }).click()
    await expect(
      workerPage.locator('p.chat-bubble-text', { hasText: creatorReply })
    ).toBeVisible({ timeout: 10000 })

    // ThirdParty cannot view the conversation
    await thirdPage.goto(`/chat?conversation=${conversationId}`)
    await expect(
      thirdPage.getByText(/do not have access|not found/i)
    ).toBeVisible({ timeout: 10000 })
  })

  test('5. Applications & Two-Party Completion: Apply, Accept, Confirm by both parties', async () => {
    const workerPage = fx.worker.page
    const creatorPage = fx.creator.page

    // Worker applies on /gigs/[id]
    await workerPage.goto(`/gigs/${createdGigId}`)
    await workerPage.getByPlaceholder(/Optional short note/i).fill('Ready to work!')
    await workerPage.getByRole('button', { name: /Apply for Gig/i }).click()
    await expect(workerPage.getByText(/Application: PENDING/i)).toBeVisible({
      timeout: 10000,
    })

    // Creator views applicants in /my-gigs and accepts Worker
    await creatorPage.goto('/my-gigs')
    await expect(creatorPage.getByText(gigTitle)).toBeVisible({ timeout: 10000 })
    const gigCard = creatorPage.locator('article.my-gig-card', { hasText: gigTitle })
    await gigCard.getByRole('button', { name: 'Applicants' }).click()
    await gigCard.getByRole('button', { name: 'Accept Worker' }).click()
    await expect(gigCard.getByText(/In Progress/i).first()).toBeVisible({
      timeout: 10000,
    })

    // Creator confirms completion first -> still In Progress, waiting for worker
    await gigCard.getByRole('button', { name: 'Confirm Completion' }).click()
    await expect(
      gigCard.getByText(/You confirmed completion \(waiting for worker\)/i)
    ).toBeVisible({ timeout: 10000 })

    // Worker confirms completion -> gig becomes Completed
    await workerPage.goto(`/gigs/${createdGigId}`)
    await workerPage.getByRole('button', { name: 'Confirm Completion' }).click()
    await expect(
      workerPage.getByText(/This gig has been marked as completed/i)
    ).toBeVisible({ timeout: 10000 })
  })

  test('6. Public Profile, Mutual Rating, Report & Block/Unblock', async () => {
    const workerPage = fx.worker.page

    // Worker rates Creator on completed gig
    await workerPage.goto(`/gigs/${createdGigId}`)
    await workerPage.getByPlaceholder(/Optional short review/i).fill('Great Playwright E2E owner!')
    await workerPage.getByRole('button', { name: 'Submit Review' }).click()
    await expect(workerPage.getByText(/Your Review/i)).toBeVisible({ timeout: 10000 })

    // Visit Creator's public profile and verify review + completed/listed history
    await workerPage.goto(`/users/${fx.creator.id}`)
    await expect(workerPage.getByText('Great Playwright E2E owner!')).toBeVisible({
      timeout: 10000,
    })
    await expect(
      workerPage.getByRole('link', { name: gigTitle, exact: true })
    ).toBeVisible()

    // Report Creator
    await workerPage.getByRole('button', { name: 'Report' }).click()
    await workerPage.getByPlaceholder(/Optional details/i).fill('QA E2E report test')
    await workerPage.getByRole('button', { name: 'Submit Report' }).click()
    await expect(workerPage.getByText(/Report submitted/i)).toBeVisible({ timeout: 10000 })

    // Block Creator -> verify chat composer is blocked -> Unblock -> composer restored
    await workerPage.getByRole('button', { name: 'Block' }).click()
    await expect(workerPage.getByRole('button', { name: 'Unblock' })).toBeVisible({
      timeout: 10000,
    })

    await workerPage.goto(`/chat?conversation=${conversationId}`)
    await expect(workerPage.getByText(/You blocked this user/i)).toBeVisible({
      timeout: 10000,
    })

    await workerPage.getByRole('button', { name: 'Unblock' }).click()
    await expect(workerPage.getByLabel('Message input')).toBeVisible({ timeout: 10000 })
  })
})
