import { createServerClient } from '@supabase/ssr'
import { createClient } from '@supabase/supabase-js'
import type { Browser, BrowserContext, Page } from '@playwright/test'
import dotenv from 'dotenv'
import path from 'node:path'

dotenv.config({ path: path.resolve(__dirname, '../../../../server/.env.test'), override: false })
dotenv.config({ path: path.resolve(__dirname, '../../../../server/.env'), override: false })
dotenv.config({ path: path.resolve(__dirname, '../../../.env.local'), override: false })

export interface SyntheticUserSession {
  id: string
  email: string
  fullName: string
  accessToken: string
  context: BrowserContext
  page: Page
}

export interface MultiUserFixture {
  creator: SyntheticUserSession
  worker: SyntheticUserSession
  thirdParty: SyntheticUserSession
  cleanup: () => Promise<void>
}

export function assertMutationEnvForBrowserTests() {
  if (process.env.ALLOW_TEST_DATA_MUTATION !== 'true') {
    throw new Error(
      'Safety stop: ALLOW_TEST_DATA_MUTATION=true is required to run mutating Playwright journeys.'
    )
  }

  const supabaseUrl = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  const publishableKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY
  const expectedRef = process.env.TEST_SUPABASE_PROJECT_REF

  if (!supabaseUrl || !serviceRoleKey || !publishableKey) {
    throw new Error('Missing Supabase URL, service-role key, or publishable key for E2E fixture.')
  }
  if (!expectedRef || !expectedRef.trim()) {
    throw new Error('Safety stop: TEST_SUPABASE_PROJECT_REF must be set.')
  }

  const actualRef = new URL(supabaseUrl).hostname.split('.')[0]
  if (actualRef !== expectedRef.trim()) {
    throw new Error(
      `Safety stop: Supabase project ref (${actualRef}) does not match TEST_SUPABASE_PROJECT_REF (${expectedRef}).`
    )
  }

  const denylist = (process.env.PROD_SUPABASE_PROJECT_REFS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
  if (denylist.includes(actualRef)) {
    throw new Error(`Safety stop: project ref (${actualRef}) is in PROD_SUPABASE_PROJECT_REFS.`)
  }

  return { supabaseUrl, serviceRoleKey, publishableKey }
}

async function createAuthenticatedContext(
  browser: Browser,
  baseURL: string,
  supabaseUrl: string,
  publishableKey: string,
  email: string,
  password: string
): Promise<{ context: BrowserContext; page: Page; accessToken: string }> {
  const cookiesToSet: Array<{
    name: string
    value: string
    domain: string
    path: string
    httpOnly?: boolean
    secure?: boolean
    sameSite?: 'Lax' | 'Strict' | 'None'
  }> = []

  const ssrClient = createServerClient(supabaseUrl, publishableKey, {
    cookies: {
      getAll() {
        return []
      },
      setAll(list) {
        for (const c of list) {
          cookiesToSet.push({
            name: c.name,
            value: c.value,
            domain: 'localhost',
            path: c.options?.path || '/',
            httpOnly: c.options?.httpOnly ?? false,
            secure: false,
            sameSite: 'Lax',
          })
        }
      },
    },
  })

  const { data, error } = await ssrClient.auth.signInWithPassword({ email, password })
  if (error || !data.session) {
    throw new Error(`Failed to sign in synthetic user ${email}: ${error?.message}`)
  }

  const context = await browser.newContext({ baseURL })
  if (cookiesToSet.length > 0) {
    await context.addCookies(cookiesToSet)
  }
  const page = await context.newPage()
  return { context, page, accessToken: data.session.access_token }
}

export async function createThreeUserFixture(
  browser: Browser,
  baseURL = 'http://localhost:3000'
): Promise<MultiUserFixture> {
  const { supabaseUrl, serviceRoleKey, publishableKey } = assertMutationEnvForBrowserTests()
  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  })

  const apiBase = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5001'
  const ts = Date.now()
  const createdIds: string[] = []
  const contexts: BrowserContext[] = []

  async function setupUser(role: string, idx: number): Promise<SyntheticUserSession> {
    const email = `pw-${role}-${ts}-${idx}@findyourgig.test`
    const phone = `+9198200${idx}${String(ts).slice(-4)}`
    const password = `PwTest!${ts}${idx}`
    const fullName = `QA ${role} ${ts}`

    const { data, error } = await admin.auth.admin.createUser({
      email,
      phone,
      password,
      email_confirm: true,
      phone_confirm: true,
      user_metadata: { full_name: fullName },
    })
    if (error || !data.user) {
      throw new Error(`Failed to create synthetic ${role}: ${error?.message}`)
    }
    createdIds.push(data.user.id)

    const { context, page, accessToken } = await createAuthenticatedContext(
      browser,
      baseURL,
      supabaseUrl,
      publishableKey,
      email,
      password
    )
    contexts.push(context)

    // Sync public.users profile via normal backend endpoint using the user's own JWT
    const syncRes = await fetch(`${apiBase}/api/auth/profile`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({ fullName }),
    })
    if (!syncRes.ok) {
      throw new Error(`Profile sync failed for ${role}: ${syncRes.status}`)
    }

    return {
      id: data.user.id,
      email,
      fullName,
      accessToken,
      context,
      page,
    }
  }

  const creator = await setupUser('Creator', 1)
  const worker = await setupUser('Worker', 2)
  const thirdParty = await setupUser('ThirdParty', 3)

  return {
    creator,
    worker,
    thirdParty,
    cleanup: async () => {
      for (const ctx of contexts) {
        await ctx.close().catch(() => {})
      }
      for (const id of createdIds) {
        await admin.auth.admin.deleteUser(id).catch(() => {})
      }
    },
  }
}
