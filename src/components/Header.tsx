'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'

export type NavCategory = { name: string; slug: string }

export default function Header({ categories = [] }: { categories?: NavCategory[] }) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const pathname = usePathname()

  // A tap that only closes the menu leaves the reader staring at the same page,
  // which reads as a dead link. Close on the route change itself as well, so the
  // menu is gone only once the new page is actually there.
  useEffect(() => {
    setMobileMenuOpen(false)
  }, [pathname])

  return (
    <header className="sticky top-0 z-50 bg-slate-950/95 backdrop-blur-sm border-b border-slate-900">
      <nav className="mx-auto max-w-7xl px-4 py-4">
        <div className="flex items-center justify-between">

          {/* Logo - CONCEPT 3: Robot */}
          <Link href="/" className="flex items-center gap-3 group">
            <svg
              width="44"
              height="44"
              viewBox="0 0 44 44"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              className="flex-shrink-0"
            >
              <defs>
                <linearGradient id="robot-gradient" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#06B6D4" />
                  <stop offset="50%" stopColor="#3B82F6" />
                  <stop offset="100%" stopColor="#C084FC" />
                </linearGradient>
              </defs>

              {/* Robot antenna */}
              <line x1="22" y1="6" x2="22" y2="12" stroke="url(#robot-gradient)" strokeWidth="2.5" strokeLinecap="round" />
              <circle cx="22" cy="5" r="2" fill="#06B6D4">
                <animate attributeName="fill" values="#06B6D4;#C084FC;#06B6D4" dur="2s" repeatCount="indefinite" />
              </circle>

              {/* Robot head outline */}
              <rect
                x="10"
                y="12"
                width="24"
                height="20"
                rx="3"
                stroke="url(#robot-gradient)"
                strokeWidth="2.5"
                fill="none"
                className="group-hover:fill-cyan-500/10 transition-all"
              />

              {/* Robot eyes */}
              <circle cx="17" cy="20" r="2.5" fill="url(#robot-gradient)">
                <animate attributeName="opacity" values="1;0.3;1" dur="3s" repeatCount="indefinite" />
              </circle>
              <circle cx="27" cy="20" r="2.5" fill="url(#robot-gradient)">
                <animate attributeName="opacity" values="1;0.3;1" dur="3s" repeatCount="indefinite" />
              </circle>

              {/* Robot mouth/display */}
              <rect x="15" y="26" width="14" height="3" rx="1.5" fill="url(#robot-gradient)" opacity="0.7" />

              {/* Side panels */}
              <rect x="8" y="18" width="2" height="6" rx="1" fill="url(#robot-gradient)" opacity="0.5" />
              <rect x="34" y="18" width="2" height="6" rx="1" fill="url(#robot-gradient)" opacity="0.5" />

              {/* Robot body connector */}
              <line x1="22" y1="32" x2="22" y2="38" stroke="url(#robot-gradient)" strokeWidth="2.5" strokeLinecap="round" />

              {/* Circuit lines on head */}
              <line x1="13" y1="15" x2="19" y2="15" stroke="url(#robot-gradient)" strokeWidth="1" opacity="0.4" />
              <line x1="25" y1="15" x2="31" y2="15" stroke="url(#robot-gradient)" strokeWidth="1" opacity="0.4" />
            </svg>

            <div className="flex flex-col leading-none">
              <span className="text-xl font-extrabold bg-gradient-to-r from-cyan-400 via-blue-400 to-fuchsia-400 bg-clip-text text-transparent group-hover:from-cyan-300 group-hover:via-blue-300 group-hover:to-fuchsia-300 transition">
                Future Agent
              </span>
              <span className="text-[10px] text-slate-500 font-semibold tracking-wider uppercase hidden sm:block">
                Your AI Guide
              </span>
            </div>
          </Link>

          {/* Desktop Menu */}
          <div className="hidden md:flex items-center gap-8">
            <Link href="/" className="text-sm text-slate-300 hover:text-cyan-400 transition font-medium">
              Home
            </Link>
            <div className="relative group">
              <Link
                href="/tools"
                className="flex items-center gap-1 text-sm text-slate-300 hover:text-cyan-400 transition font-medium"
                aria-haspopup="true"
              >
                Directory
                <svg className="h-3 w-3 opacity-60" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 9l6 6 6-6" />
                </svg>
              </Link>
              {categories.length > 0 && (
                <div className="invisible absolute left-1/2 top-full z-50 -translate-x-1/2 pt-3 opacity-0 transition-opacity group-hover:visible group-hover:opacity-100 group-focus-within:visible group-focus-within:opacity-100">
                  <div className="w-56 rounded-xl border border-slate-800 bg-slate-950/98 p-2 shadow-2xl shadow-black/40">
                    {categories.map((category) => (
                      <Link
                        key={category.slug}
                        href={`/tools/category/${category.slug}`}
                        className="block rounded-lg px-3 py-2 text-sm text-slate-300 transition hover:bg-slate-900 hover:text-cyan-400"
                      >
                        {category.name}
                      </Link>
                    ))}
                  </div>
                </div>
              )}
            </div>
            <Link href="/quiz" className="text-sm text-slate-300 hover:text-cyan-400 transition font-medium">
              Tool Finder
            </Link>
            <Link href="/blog" className="text-sm text-slate-300 hover:text-cyan-400 transition font-medium">
              Blog
            </Link>
          </div>

          {/* CTA Button */}
          <div className="hidden md:block">
            <Link
              href="/quiz"
              className="px-5 py-2.5 bg-gradient-to-r from-cyan-500 to-indigo-500 hover:from-cyan-400 hover:to-indigo-400 text-sm font-semibold text-white rounded-lg transition shadow-lg shadow-cyan-500/20 hover:shadow-cyan-500/40"
            >
              Find My Agent
            </Link>
          </div>

          {/* Mobile Menu Button */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="md:hidden -mr-2 flex h-11 w-11 items-center justify-center rounded-lg text-slate-300 transition hover:text-white active:bg-slate-900"
            aria-label="Toggle menu"
            aria-expanded={mobileMenuOpen}
            aria-controls="mobile-menu"
          >
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              {mobileMenuOpen ? (
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              ) : (
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
              )}
            </svg>
          </button>
        </div>

        {/* Mobile Menu */}
        {mobileMenuOpen && (
          <div id="mobile-menu" className="md:hidden mt-4 pb-4 border-t border-slate-800 pt-4 animate-fadeIn">
            {/* Every row is a full-width, 52px-tall target. The old rows were
                20px tall text boxes with 16px of dead space between them, so a
                thumb that landed between two items hit nothing at all and the
                menu just sat there. */}
            <div className="flex flex-col divide-y divide-slate-800/60">
              <Link
                href="/"
                className="flex min-h-[52px] touch-manipulation items-center text-base font-medium text-slate-300 transition hover:text-cyan-400 active:bg-slate-900/70"
                onClick={() => setMobileMenuOpen(false)}
              >
                Home
              </Link>
              <Link
                href="/tools"
                className="flex min-h-[52px] touch-manipulation items-center text-base font-medium text-slate-300 transition hover:text-cyan-400 active:bg-slate-900/70"
                onClick={() => setMobileMenuOpen(false)}
              >
                Directory
              </Link>
              {categories.map((category) => (
                <Link
                  key={category.slug}
                  href={`/tools/category/${category.slug}`}
                  className="flex min-h-[52px] touch-manipulation items-center pl-4 text-[15px] font-normal text-slate-400 transition hover:text-cyan-400 active:bg-slate-900/70"
                  onClick={() => setMobileMenuOpen(false)}
                >
                  {category.name}
                </Link>
              ))}
              <Link
                href="/quiz"
                className="flex min-h-[52px] touch-manipulation items-center text-base font-medium text-slate-300 transition hover:text-cyan-400 active:bg-slate-900/70"
                onClick={() => setMobileMenuOpen(false)}
              >
                Tool Finder
              </Link>
              <Link
                href="/blog"
                className="flex min-h-[52px] touch-manipulation items-center text-base font-medium text-slate-300 transition hover:text-cyan-400 active:bg-slate-900/70"
                onClick={() => setMobileMenuOpen(false)}
              >
                Blog
              </Link>
            </div>
            <Link
              href="/quiz"
              className="mt-4 flex min-h-[52px] touch-manipulation items-center justify-center rounded-lg bg-gradient-to-r from-cyan-500 to-indigo-500 px-5 text-base font-semibold text-white shadow-lg shadow-cyan-500/20 transition hover:from-cyan-400 hover:to-indigo-400"
              onClick={() => setMobileMenuOpen(false)}
            >
              Find My Tool
            </Link>
          </div>
        )}
      </nav>
    </header>
  )
}
