import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'

const PROTECTED_ROUTES = ['/dashboard', '/profile', '/create-gig', '/my-gigs', '/browse', '/gigs', '/chat', '/users']
const AUTH_ROUTES = ['/login', '/signup']
const VERIFY_EMAIL_ROUTE = '/verify-email'
const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5001'

function isOAuthAccessToken(accessToken: string | undefined): boolean {
  if (!accessToken) return false
  try {
    const parts = accessToken.split('.')
    if (parts.length < 2 || !parts[1]) return false
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/')
    const payload = JSON.parse(atob(base64)) as {
      amr?: Array<{ method?: unknown }>
    }
    return (
      Array.isArray(payload.amr) &&
      payload.amr.some(
        (entry) =>
          typeof entry?.method === 'string' &&
          entry.method.toLowerCase() === 'oauth'
      )
    )
  } catch {
    return false
  }
}

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({
    request,
  })

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const supabasePublishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY

  // Allow pages to render if Supabase env vars are not yet filled in
  if (!supabaseUrl || !supabasePublishableKey) {
    return supabaseResponse
  }

  const supabase = createServerClient(supabaseUrl, supabasePublishableKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll()
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
        supabaseResponse = NextResponse.next({
          request,
        })
        cookiesToSet.forEach(({ name, value, options }) =>
          supabaseResponse.cookies.set(name, value, options)
        )
      },
    },
  })

  // Refresh session if expired - required for Server Components & route protection
  const {
    data: { user },
  } = await supabase.auth.getUser()

  const pathname = request.nextUrl.pathname

  const isProtectedRoute = PROTECTED_ROUTES.some(
    (route) => pathname === route || pathname.startsWith(`${route}/`)
  )
  const isAuthRoute = AUTH_ROUTES.some(
    (route) => pathname === route || pathname.startsWith(`${route}/`)
  )
  const isVerifyRoute = pathname === VERIFY_EMAIL_ROUTE

  if (!user) {
    if (isProtectedRoute || isVerifyRoute) {
      const loginUrl = request.nextUrl.clone()
      loginUrl.pathname = '/login'
      if (isProtectedRoute) {
        loginUrl.searchParams.set('redirectedFrom', pathname)
      }
      return NextResponse.redirect(loginUrl)
    }
    return supabaseResponse
  }

  // Enforce server-verified email OTP for OAuth (Google) sessions
  const {
    data: { session },
  } = await supabase.auth.getSession()

  if (isOAuthAccessToken(session?.access_token)) {
    let otpRequired = true
    try {
      const statusRes = await fetch(`${API_BASE_URL}/api/auth/google-otp/status`, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${session!.access_token}`,
        },
        cache: 'no-store',
      })
      const statusJson = await statusRes.json().catch(() => null)
      if (statusRes.ok && statusJson?.success) {
        otpRequired = Boolean(statusJson.data?.required)
      }
    } catch {
      otpRequired = true
    }

    if (otpRequired) {
      if (isVerifyRoute) {
        return supabaseResponse
      }
      if (isProtectedRoute || isAuthRoute) {
        const verifyUrl = request.nextUrl.clone()
        verifyUrl.pathname = VERIFY_EMAIL_ROUTE
        if (isProtectedRoute) {
          verifyUrl.searchParams.set('next', pathname)
        }
        return NextResponse.redirect(verifyUrl)
      }
      return supabaseResponse
    }
  }

  if (isVerifyRoute || isAuthRoute) {
    const browseUrl = request.nextUrl.clone()
    browseUrl.pathname = '/browse'
    return NextResponse.redirect(browseUrl)
  }

  return supabaseResponse
}
