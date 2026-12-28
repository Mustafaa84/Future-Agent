'use client'

import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { useRouter, usePathname } from 'next/navigation'
import Link from 'next/link'
import type { User } from '@supabase/supabase-js'
import { isAdminUser } from '@/lib/admin-access'
import { ADMIN_TOKEN_COOKIE } from '@/lib/admin-cookie'

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const router = useRouter()
  const pathname = usePathname()
  const [loading, setLoading] = useState(true)
  const [user, setUser] = useState<User | null>(null)

  useEffect(() => {
    // Server actions cannot read local storage, so the owner's access token is
    // mirrored into a short-lived cookie. The action guard verifies it server
    // side; it is the same token the browser already holds.
    const syncTokenCookie = (accessToken: string | undefined) => {
      if (accessToken) {
        document.cookie = `${ADMIN_TOKEN_COOKIE}=${accessToken}; path=/; max-age=3600; SameSite=Lax; Secure`
      } else {
        document.cookie = `${ADMIN_TOKEN_COOKIE}=; path=/; max-age=0; SameSite=Lax; Secure`
      }
    }

    // Check if user is logged in
    const checkAuth = async () => {
      const {
        data: { session },
      } = await supabase.auth.getSession()

      if (pathname === '/admin/login') {
        setLoading(false)
        return
      }

      if (!session) {
        router.replace('/admin/login')
      } else if (!isAdminUser(session.user)) {
        // Signed in, but not the owner's account. Leave for the public site
        // with no message: nothing here may confirm this area exists.
        router.replace('/')
      } else {
        setUser(session.user)
        syncTokenCookie(session.access_token)
      }
      setLoading(false)
    }

    void checkAuth()

    // Listen for auth changes
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session && isAdminUser(session.user) ? session.user : null)
      syncTokenCookie(session && isAdminUser(session.user) ? session.access_token : undefined)
      if (!session && pathname !== '/admin/login') {
        router.replace('/admin/login')
      } else if (session && !isAdminUser(session.user) && pathname !== '/admin/login') {
        router.replace('/')
      }
    })

    return () => {
      subscription.unsubscribe()
    }
  }, [pathname, router])

  const handleLogout = async () => {
    document.cookie = `${ADMIN_TOKEN_COOKIE}=; path=/; max-age=0; SameSite=Lax; Secure`
    await supabase.auth.signOut()
    router.push('/admin/login')
  }

  // Don't show header/nav on login page
  if (pathname === '/admin/login') {
    return <>{children}</>
  }

  // Show loading state
  if (loading) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center">
        <div className="text-white text-lg">Loading...</div>
      </div>
    )
  }

  // A session that is not the owner's renders nothing while it is redirected.
  if (!isAdminUser(user)) {
    return null
  }

  return (
    <div className="min-h-screen bg-slate-950">
      {/* Admin Header */}
      <header className="bg-slate-900 border-b border-slate-800">
        <div className="max-w-7xl mx-auto px-4 py-4">
          {/* At 768 the five tabs plus the email and Logout ran past the right edge
              and the header scrolled sideways. Wrapping keeps every control on
              screen at tablet width, and at 390 the tabs fold onto their own lines
              instead of disappearing under the edge. */}
          <div className="flex flex-wrap items-center justify-between gap-y-3">
            <div className="flex flex-wrap items-center gap-x-8 gap-y-2">
              <Link href="/admin" className="text-xl font-bold text-white">
                Admin Panel
              </Link>
              <nav className="flex flex-wrap items-center gap-x-4 gap-y-1">
                <Link
                  href="/admin/tools"
                  className="text-slate-300 hover:text-white transition-colors"
                >
                  Tools
                </Link>
                <Link
                  href="/admin/categories"
                  className="text-slate-300 hover:text-white transition-colors"
                >
                  Categories
                </Link>
                <Link
                  href="/admin/blog"
                  className="text-slate-300 hover:text-white transition-colors"
                >
                  Blog Posts
                </Link>
                <Link
                  href="/admin/comments"
                  className="text-slate-300 hover:text-white transition-colors"
                >
                  Comments
                </Link>
                <Link
                  href="/admin/affiliate-links"
                  className="text-slate-300 hover:text-white transition-colors"
                >
                  Affiliate Links
                </Link>
              </nav>
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              {user && (
                <span className="text-sm text-slate-400">{user.email}</span>
              )}
              <button
                onClick={handleLogout}
                className="text-sm px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg transition-colors"
              >
                Logout
              </button>
              <Link
                href="/"
                className="text-sm text-slate-400 hover:text-cyan-400 transition-colors"
              >
                ← Back to Site
              </Link>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 py-8">{children}</main>
    </div>
  )
}
