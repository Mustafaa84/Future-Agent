'use client'

import Link from 'next/link'

export default function Footer() {
  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  return (
    <footer className="bg-slate-950 border-t border-slate-900">
      {/* Mobile-optimized Main Footer Content */}
      <div className="mx-auto max-w-7xl px-4 py-10">
        {/* Mobile: Logo + Social Icons (Top Center) */}
        <div className="flex flex-col items-center md:hidden mb-10 pb-8 border-b border-slate-900">
          {/* Logo + Brand Name - Same as Header */}
          <Link href="/" className="flex items-center gap-3 group mb-6">
            <svg
              width="44"
              height="44"
              viewBox="0 0 44 44"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              className="flex-shrink-0"
            >
              <defs>
                <linearGradient id="robot-gradient-footer" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#06B6D4" />
                  <stop offset="50%" stopColor="#3B82F6" />
                  <stop offset="100%" stopColor="#C084FC" />
                </linearGradient>
              </defs>

              {/* Robot antenna */}
              <line x1="22" y1="6" x2="22" y2="12" stroke="url(#robot-gradient-footer)" strokeWidth="2.5" strokeLinecap="round" />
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
                stroke="url(#robot-gradient-footer)"
                strokeWidth="2.5"
                fill="none"
                className="group-hover:fill-cyan-500/10 transition-all"
              />

              {/* Robot eyes */}
              <circle cx="17" cy="20" r="2.5" fill="url(#robot-gradient-footer)">
                <animate attributeName="opacity" values="1;0.3;1" dur="3s" repeatCount="indefinite" />
              </circle>
              <circle cx="27" cy="20" r="2.5" fill="url(#robot-gradient-footer)">
                <animate attributeName="opacity" values="1;0.3;1" dur="3s" repeatCount="indefinite" />
              </circle>

              {/* Robot mouth/display */}
              <rect x="15" y="26" width="14" height="3" rx="1.5" fill="url(#robot-gradient-footer)" opacity="0.7" />

              {/* Side panels */}
              <rect x="8" y="18" width="2" height="6" rx="1" fill="url(#robot-gradient-footer)" opacity="0.5" />
              <rect x="34" y="18" width="2" height="6" rx="1" fill="url(#robot-gradient-footer)" opacity="0.5" />

              {/* Robot body connector */}
              <line x1="22" y1="32" x2="22" y2="38" stroke="url(#robot-gradient-footer)" strokeWidth="2.5" strokeLinecap="round" />

              {/* Circuit lines on head */}
              <line x1="13" y1="15" x2="19" y2="15" stroke="url(#robot-gradient-footer)" strokeWidth="1" opacity="0.4" />
              <line x1="25" y1="15" x2="31" y2="15" stroke="url(#robot-gradient-footer)" strokeWidth="1" opacity="0.4" />
            </svg>

            <div className="flex flex-col leading-none">
              <span className="text-xl font-extrabold bg-gradient-to-r from-cyan-400 via-blue-400 to-fuchsia-400 bg-clip-text text-transparent group-hover:from-cyan-300 group-hover:via-blue-300 group-hover:to-fuchsia-300 transition">
                Future Agent
              </span>
            </div>
          </Link>

          {/* Tagline */}
          <p className="text-sm text-slate-400 text-center mb-6 max-w-xs">
            Expert reviews of AI agents, automation tools, and coding assistants.
          </p>


        </div>

        {/* Desktop & Mobile: Links Grid */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-6 md:gap-8">
          {/* Brand + Social (Desktop Only) */}
          <div className="hidden md:flex flex-col">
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
              The definitive resource for autonomous AI agents and automated workflows.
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
                <a
                  href="mailto:info@futureagent.net"
                  className="text-slate-400 hover:text-cyan-400 transition"
                >
                  Email Support
                </a>
              </li>
            </ul>
          </div>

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
            <p>© {new Date().getFullYear()} Future Agent. All rights reserved.</p>

            <p className="text-slate-500">
              Also on{' '}
              <a href="https://twelve.tools" className="text-slate-400 hover:text-cyan-400 transition">Twelve Tools</a>
              {', '}
              <a href="https://fazier.com" className="text-slate-400 hover:text-cyan-400 transition">Fazier</a>
              {' and '}
              <a href="https://www.toolpilot.ai" className="text-slate-400 hover:text-cyan-400 transition">ToolPilot</a>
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
