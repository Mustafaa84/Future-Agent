import { NextRequest, NextResponse } from 'next/server'
import { ADMIN_TOKEN_COOKIE } from '@/lib/admin-cookie'
import { ADMIN_USER_ID } from '@/lib/admin-access'
import { INTERNAL_COOKIE, requestIsInternal } from '@/lib/internal-visit'

// The admin area is closed on the server, before any admin markup is sent.
//
// The admin pages are client components, so the layout's redirect only runs
// after the browser has downloaded and hydrated the admin shell. Middleware
// runs first: a request without a valid owner session is answered with a
// redirect (pages) or a 401 (API) and never receives the admin HTML.
//
// The credential is the short-lived admin_access_token cookie the admin layout
// mirrors from the owner's Supabase session. It is verified against Supabase
// on every request, so a stale, forged or expired cookie is refused here just
// like no cookie at all. The client-side redirect in the layout stays as a
// fallback for the case where the session dies while a page is already open.

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL
const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

// Pages as well as the admin area, because the internal marker has to be turned
// into a cookie on the page response itself: the header our checks send is
// invisible to the browser, and GA4 can only see what the browser sends. Static
// assets are excluded so this never runs for an image.
export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|logos/|.*\\..*).*)'],
}

async function isOwnerSession(token: string): Promise<boolean> {
  if (!token || !SUPABASE_URL || !SUPABASE_ANON_KEY) return false
  try {
    const response = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
      headers: {
        apikey: SUPABASE_ANON_KEY,
        Authorization: `Bearer ${token}`,
      },
      cache: 'no-store',
    })
    if (!response.ok) return false
    const user = (await response.json()) as { id?: string }
    return Boolean(user?.id && user.id === ADMIN_USER_ID)
  } catch {
    return false
  }
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl

  // Our own traffic, marked once and remembered for the session. No network call:
  // this runs on every page, so it stays cheap, and the admin check below only
  // runs for admin paths.
  const markedInternal = requestIsInternal(request.headers, request.nextUrl.searchParams)
  const alreadyInternal = request.cookies.get(INTERNAL_COOKIE)?.value === '1'
  const withInternalCookie = (response: NextResponse) => {
    if (markedInternal && !alreadyInternal) {
      response.cookies.set(INTERNAL_COOKIE, '1', {
        path: '/',
        sameSite: 'lax',
        maxAge: 60 * 60 * 24 * 365,
      })
    }
    return response
  }

  const isAdminPath = pathname.startsWith('/admin') || pathname.startsWith('/api/admin')
  if (!isAdminPath) return withInternalCookie(NextResponse.next())

  const isApi = pathname.startsWith('/api/admin')
  const isLogin = pathname === '/admin/login'

  const token = request.cookies.get(ADMIN_TOKEN_COOKIE)?.value || ''
  const authorized = await isOwnerSession(token)

  if (isApi) {
    if (authorized) return withInternalCookie(NextResponse.next())
    return NextResponse.json(
      { error: 'Unauthorized: admin session required' },
      { status: 401, headers: { 'Cache-Control': 'no-store' } }
    )
  }

  if (authorized) {
    // Already signed in: the login form has nothing to offer.
    if (isLogin) return NextResponse.redirect(new URL('/admin/tools', request.url))
    return NextResponse.next()
  }

  if (isLogin) return withInternalCookie(NextResponse.next())
  return NextResponse.redirect(new URL('/admin/login', request.url))
}
