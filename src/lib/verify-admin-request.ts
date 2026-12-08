import { createServerClient } from '@/lib/supabase'
import { isAdminUser } from '@/lib/admin-access'

// Verifies that a route's caller is the owner's account.
//
// The token has to come from the caller: the browser keeps its Supabase session
// in local storage, so a server-side session read returns nothing and every
// cookie-based check in this app has been refusing everyone, the owner included.
// Callers pass the access token they already hold as a Bearer token.
export async function verifyAdminRequest(request: Request): Promise<boolean> {
  const header = request.headers.get('authorization') || ''
  const token = header.toLowerCase().startsWith('bearer ')
    ? header.slice(7).trim()
    : ''
  if (!token) return false

  const supabase = createServerClient()
  const { data, error } = await supabase.auth.getUser(token)
  if (error || !data?.user) return false

  return isAdminUser(data.user)
}
