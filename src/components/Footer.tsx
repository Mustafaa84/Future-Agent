'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import EmailLink from '@/components/EmailLink'

export type NavCategory = { name: string; slug: string }

export default function Footer({ categories = [] }: { categories?: NavCategory[] }) {
  // A prerendered page freezes whatever the year was when it was built, so the
  // footer disagreed with itself across the site every January: static pages
  // said the old year, dynamic ones the new one. The server value stays as the
  // fallback, and the client corrects it as soon as it runs, so a cached page
  // cannot keep claiming last year.
  const [year, setYear] = useState(() => new Date().getFullYear())
  useEffect(() => {
    const now = new Date().getFullYear()
    if (now !== year) setYear(now)
  }, [year])

  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  return (
    <footer className="bg-slate-950 border-t border-slate-900">
      {/* Mobile-optimized Main Footer Content */}
      <div className="mx-auto max-w-7xl px-4 py-10">
        <div className="grid grid-cols-2 gap-6 md:grid-cols-5 md:gap-8">
          <div className="col-span-2 mb-4 flex flex-col items-center border-b border-slate-900 pb-8 text-center md:col-span-1 md:mb-0 md:items-start md:border-0 md:pb-0 md:text-left">
            <Link href="/" className="flex items-center gap-3 group mb-4 w-fit">
              <svg
                width="44"
                height="44"
                viewBox="0 0 44 44"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                className="flex-shrink-0"
              >
                <defs>
                  <linearGradient id="robot-gradient-footer-desktop" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#06B6D4" />
                    <stop offset="50%" stopColor="#3B82F6" />
                    <stop offset="100%" stopColor="#C084FC" />
                  </linearGradient>
                </defs>

                {/* Robot antenna */}
                <line x1="22" y1="6" x2="22" y2="12" stroke="url(#robot-gradient-footer-desktop)" strokeWidth="2.5" strokeLinecap="round" />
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
                  stroke="url(#robot-gradient-footer-desktop)"
                  strokeWidth="2.5"
                  fill="none"
                  className="group-hover:fill-cyan-500/10 transition-all"
                />

                {/* Robot eyes */}
                <circle cx="17" cy="20" r="2.5" fill="url(#robot-gradient-footer-desktop)">
                  <animate attributeName="opacity" values="1;0.3;1" dur="3s" repeatCount="indefinite" />
                </circle>
                <circle cx="27" cy="20" r="2.5" fill="url(#robot-gradient-footer-desktop)">
                  <animate attributeName="opacity" values="1;0.3;1" dur="3s" repeatCount="indefinite" />
                </circle>

                {/* Robot mouth/display */}
                <rect x="15" y="26" width="14" height="3" rx="1.5" fill="url(#robot-gradient-footer-desktop)" opacity="0.7" />

                {/* Side panels */}
                <rect x="8" y="18" width="2" height="6" rx="1" fill="url(#robot-gradient-footer-desktop)" opacity="0.5" />
                <rect x="34" y="18" width="2" height="6" rx="1" fill="url(#robot-gradient-footer-desktop)" opacity="0.5" />

                {/* Robot body connector */}
                <line x1="22" y1="32" x2="22" y2="38" stroke="url(#robot-gradient-footer-desktop)" strokeWidth="2.5" strokeLinecap="round" />

                {/* Circuit lines on head */}
                <line x1="13" y1="15" x2="19" y2="15" stroke="url(#robot-gradient-footer-desktop)" strokeWidth="1" opacity="0.4" />
                <line x1="25" y1="15" x2="31" y2="15" stroke="url(#robot-gradient-footer-desktop)" strokeWidth="1" opacity="0.4" />
              </svg>

              <div className="flex flex-col leading-none">
                <span className="text-lg font-extrabold bg-gradient-to-r from-cyan-400 via-blue-400 to-fuchsia-400 bg-clip-text text-transparent">
                  Future Agent
                </span>
              </div>
            </Link>

            <p className="text-sm text-slate-400 leading-relaxed mb-4">
              Independent reviews of AI agents, automation tools, and coding assistants.
            </p>


          </div>

          {/* Product Links */}
          <div>
            <h3 className="text-sm font-bold text-white mb-4">Product</h3>
            <ul className="space-y-2.5 text-sm">
              <li>
                <Link href="/tools" className="text-slate-400 hover:text-cyan-400 transition">
                  AI Tools Directory
                </Link>
              </li>
              <li>
                <Link href="/quiz" className="text-slate-400 hover:text-cyan-400 transition">
                  Tool Finder Quiz
                </Link>
              </li>
              <li>
                <Link href="/blog" className="text-slate-400 hover:text-cyan-400 transition">
                  Blog & Insights
                </Link>
              </li>
              <li>
                <Link href="/blog/category/comparisons" className="text-slate-400 hover:text-cyan-400 transition">
                  Comparisons
                </Link>
              </li>
            </ul>
          </div>

          {/* Resources */}
          <div>
            <h3 className="text-sm font-bold text-white mb-4">Resources</h3>
            <ul className="space-y-2.5 text-sm">
              <li>
                <Link href="/about" className="text-slate-400 hover:text-cyan-400 transition">
                  About
                </Link>
              </li>
              <li>
                <Link href="/blog" className="text-slate-400 hover:text-cyan-400 transition">
                  Latest Guides
                </Link>
              </li>
              <li>
                <Link href="/how-we-review" className="text-slate-400 hover:text-cyan-400 transition">
                  How We Review
                </Link>
              </li>
              <li>
                <Link href="/contact" className="text-slate-400 hover:text-cyan-400 transition">
                  Contact Us
                </Link>
              </li>
              <li>
                <EmailLink className="text-slate-400 hover:text-cyan-400 transition" label="Email Support" />
              </li>
            </ul>
          </div>

          {/* Categories - the five pillars, from the same rule as the directory */}
          {categories.length > 0 && (
            <div>
              <h3 className="text-sm font-bold text-white mb-4">Categories</h3>
              <ul className="space-y-2.5 text-sm">
                {categories.map((category) => (
                  <li key={category.slug}>
                    <Link href={`/tools/category/${category.slug}`} className="text-slate-400 hover:text-cyan-400 transition">
                      {category.name}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Legal */}
          <div>
            <h3 className="text-sm font-bold text-white mb-4">Legal</h3>
            <ul className="space-y-2.5 text-sm">
              <li>
                <Link href="/privacy" className="text-slate-400 hover:text-cyan-400 transition">
                  Privacy Policy
                </Link>
              </li>
              <li>
                <Link href="/terms" className="text-slate-400 hover:text-cyan-400 transition">
                  Terms of Service
                </Link>
              </li>
              <li>
                <Link href="/affiliate-disclaimer" className="text-slate-400 hover:text-cyan-400 transition">
                  Affiliate Disclaimer
                </Link>
              </li>
            </ul>
          </div>
        </div>
      </div>

      {/* Bottom Bar */}
      <div className="border-t border-slate-900">
        <div className="mx-auto max-w-7xl px-4 py-4">
          <div className="flex flex-col md:flex-row items-center justify-between gap-3 text-xs text-slate-500">
            <p>
              © <span suppressHydrationWarning>{year}</span> Future Agent. All rights reserved.
            </p>

            <p className="text-slate-500">
              Also on{' '}
              <a href="https://twelve.tools" className="text-slate-400 hover:text-cyan-400 transition">Twelve Tools</a>
              .
            </p>

            <button
              onClick={scrollToTop}
              className="flex items-center gap-1 text-slate-400 hover:text-cyan-400 transition group"
              aria-label="Back to top"
            >
              <span>Back to top</span>
              <svg className="w-3.5 h-3.5 group-hover:-translate-y-0.5 transition-transform" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 10l7-7m0 0l7 7m-7-7v18" />
              </svg>
            </button>
          </div>
        </div>
      </div>
    </footer>
  )
}
