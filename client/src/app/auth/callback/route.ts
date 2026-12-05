import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { NextResponse, type NextRequest } from 'next/server'

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5001'

function getSafeRedirectPath(raw: string | null): string {
  if (raw && raw.startsWith('/') && !raw.startsWith('//')) {
    return raw
  }
  return '/browse'
}

export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl
  const code = searchParams.get('code')
  const oauthError = searchParams.get('error_description') || searchParams.get('error')
  const nextPath = getSafeRedirectPath(
    searchParams.get('next') || searchParams.get('redirectedFrom')
  )

  if (oauthError) {
    const loginUrl = new URL('/login', origin)
    loginUrl.searchParams.set('error', oauthError)
    return NextResponse.redirect(loginUrl)
  }

  if (!code) {
    const loginUrl = new URL('/login', origin)
    loginUrl.searchParams.set('error', 'Missing authorization code from Google.')
    return NextResponse.redirect(loginUrl)
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const supabasePublishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY

  if (!supabaseUrl || !supabasePublishableKey) {
    const loginUrl = new URL('/login', origin)
    loginUrl.searchParams.set('error', 'Supabase is not configured.')
    return NextResponse.redirect(loginUrl)
  }

  const cookieStore = await cookies()
  const supabase = createServerClient(supabaseUrl, supabasePublishableKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll()
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value, options }) => {
          cookieStore.set(name, value, options)
        })
      },
    },
  })

  const { data, error } = await supabase.auth.exchangeCodeForSession(code)

  if (error || !data.session) {
    const loginUrl = new URL('/login', origin)
    loginUrl.searchParams.set(
      'error',
      error?.message || 'Unable to complete Google sign-in. Please try again.'
    )
    return NextResponse.redirect(loginUrl)
  }

  // Ensure the PostgreSQL user profile exists immediately after OAuth sign-in
  let isNewUser = false
  try {
    const profileRes = await fetch(`${API_BASE_URL}/api/auth/profile`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${data.session.access_token}`,
      },
      body: JSON.stringify({}),
    })
    const profilePayload = await profileRes.json().catch(() => null)
    if (profileRes.ok && profilePayload?.success && profilePayload?.isNewUser) {
      isNewUser = true
    }
  } catch {
    // Non-fatal: dashboard/profile also runs syncProfileWithBackend if needed
  }

  return NextResponse.redirect(new URL(isNewUser ? '/profile' : nextPath, origin))
}
