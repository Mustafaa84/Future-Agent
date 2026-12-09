import { cookies, headers } from 'next/headers'
import { createServerClient } from '@/lib/supabase'
import { isAdminUser } from '@/lib/admin-access'
import { ADMIN_TOKEN_COOKIE } from '@/lib/admin-cookie'

// One guard for every server action that touches the database with the
// service-role client.
//
// Server actions are public POST endpoints: without a check, anyone who reads
// the admin page's JavaScript can call them. The owner's Supabase session lives
// in the browser's local storage, so the token arrives either as a Bearer header
// (API routes) or in the short-lived admin_access_token cookie the admin layout
// keeps in sync (server actions). The check is the same owner-only rule the rest
// of the admin area uses: a valid session for the owner's user id.
export class AdminActionError extends Error {
  constructor(message = 'Unauthorized: admin session required') {
    super(message)
    this.name = 'AdminActionError'
  }
}

export async function requireAdmin(): Promise<void> {
  const headerStore = await headers()
  const authorization = headerStore.get('authorization') || ''
  let token = authorization.toLowerCase().startsWith('bearer ')
    ? authorization.slice(7).trim()
    : ''

  if (!token) {
    const cookieStore = await cookies()
    token = cookieStore.get(ADMIN_TOKEN_COOKIE)?.value || ''
  }

  if (!token) throw new AdminActionError()

  const supabase = createServerClient()
  const { data, error } = await supabase.auth.getUser(token)
  if (error || !data?.user || !isAdminUser(data.user)) {
    throw new AdminActionError()
  }
}
