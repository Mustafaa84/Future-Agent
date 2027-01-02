'use client'

import { useState, useEffect, useRef } from 'react'
import Link from 'next/link'
import ToolAvatar from '@/components/ToolAvatar'
import { directoryRank } from '@/lib/directory-order'
interface Tool {
  id: string
  slug: string
  name: string
  tagline: string
  category: string
  logo: string
  pricing_model?: string
  starting_price?: string | null
  free_trial?: boolean
  published_date?: string
  /** What the card's button says. Defaults to Review; the calculator says Calculator. */
  kind?: string
  /** Where the card goes when it is not a /tools/<slug> page. */
  href?: string
}

interface Category {
  name: string
  slug: string
}

interface ToolsClientProps {
  tools: Tool[]
  /** Page-specific H1. The directory keeps the default; a category page names itself. */
  heading?: string
  /** One line under the H1 that says what this page covers. */
  intro?: string
  initialCategories: Category[]
  initialCategory?: string
  initialQuery?: string
  preselectSlug?: string
  compareMode?: boolean
  // Only tools with enough approved reviews appear here.
  ratingSummaries?: Record<string, { average: number; count: number }>
}

function ToolsContent({
  tools,
  heading,
  intro,
  initialCategories,
  initialCategory = 'All',
  initialQuery = '',
  preselectSlug = '',
  compareMode = false,
  ratingSummaries = {},
}: ToolsClientProps) {
  // Determine if initialCategory is a name OR a slug (best to use slug)
  // But for backward compatibility with existing Server Components, we find the slug if name is passed
  const initialSlug = initialCategories.find(c => c.name === initialCategory || c.slug === initialCategory)?.slug || 'All'

  const [selectedCategory, setSelectedCategory] = useState<string>(initialSlug)
  const [searchQuery, setSearchQuery] = useState<string>(initialQuery)
  const [pricingFilter, setPricingFilter] = useState<'All' | 'Free' | 'Paid'>('All')
  const [sortBy, setSortBy] = useState<'recommended' | 'newest' | 'name'>('recommended')
  const [selectedTools, setSelectedTools] = useState<Tool[]>([])

  const toggleToolSelection = (tool: Tool) => {
    setSelectedTools(prev => {
      const isSelected = prev.find(t => t.id === tool.id)
      if (isSelected) {
        return prev.filter(t => t.id !== tool.id)
      }
      if (prev.length >= 2) {
        // Replace the second one or show a limit message (we'll just replace the second for now)
        return [prev[0], tool]
      }
      return [...prev, tool]
    })
  }

  // Sync state if initialCategory prop changes (important for navigation)
  useEffect(() => {
    const slug = initialCategories.find(c => c.name === initialCategory || c.slug === initialCategory)?.slug || 'All'
    setSelectedCategory(slug)
  }, [initialCategory, initialCategories])

  const hasHandledPreselect = useRef(false)

  // Handle pre-selection passed in from the URL (read on the server in page.tsx)
  useEffect(() => {
    if (hasHandledPreselect.current) return

    if (preselectSlug) {
      const tool = tools.find(t => t.slug === preselectSlug)
      if (tool) {
        setSelectedTools(prev => {
          if (prev.find(t => t.id === tool.id)) return prev
          if (prev.length >= 2) return [prev[0], tool]
          const newTools = [...prev, tool]
          if (newTools.length > 0) {
            hasHandledPreselect.current = true
          }
          return newTools
        })
      }
    }
  }, [preselectSlug, tools])

  // Filter and Sort tools
  const filteredTools = tools
    .filter(tool => {
      // Category filter
      if (selectedCategory !== 'All') {
        const toolCategorySlug = initialCategories.find(c => c.name === tool.category || c.slug === tool.category)?.slug
        if (toolCategorySlug !== selectedCategory && tool.category !== selectedCategory) {
          return false
        }
      }

      // Search filter
      if (searchQuery &&
        !tool.name.toLowerCase().includes(searchQuery.toLowerCase()) &&
        !tool.tagline.toLowerCase().includes(searchQuery.toLowerCase())) {
        return false
      }

      // Pricing filter
      if (pricingFilter !== 'All') {
        const isFree = tool.pricing_model?.toLowerCase().includes('free')
        if (pricingFilter === 'Free' && !isFree) return false
        if (pricingFilter === 'Paid' && isFree) return false
      }

      return true
    })
    .sort((a, b) => {
      if (sortBy === 'name') return a.name.localeCompare(b.name)
      const dateA = a.published_date ? new Date(a.published_date).getTime() : 0
      const dateB = b.published_date ? new Date(b.published_date).getTime() : 0
      // Recommended: the curated front-door order, newest-first inside it.
      if (sortBy === 'recommended') {
        const rankA = directoryRank(a.slug)
        const rankB = directoryRank(b.slug)
        if (rankA !== rankB) return rankA - rankB
      }
      return dateB - dateA
    })

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <section className="mx-auto max-w-6xl px-4 py-12">
        <header className="max-w-4xl">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <h1 className={`${compareMode ? 'text-2xl sm:text-4xl' : 'text-4xl sm:text-5xl'} font-extrabold tracking-tight`}>
              {compareMode ? (
                <span className="bg-gradient-to-r from-cyan-400 to-blue-500 bg-clip-text text-transparent italic">
                  Battle Engine: Select Agents
                </span>
              ) : (
                heading || 'Best AI Agents & Workflows'
              )}
            </h1>

            {compareMode && (
              <div className="flex items-center gap-2 px-4 py-2 rounded-full bg-cyan-500/10 border border-cyan-500/30 w-fit shrink-0 backdrop-blur-sm self-start md:self-auto">
                <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-cyan-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-cyan-400"></span>
                </span>
                <span className="text-[10px] font-black text-cyan-400 uppercase tracking-widest leading-none">Selection Mode Active</span>
              </div>
            )}
          </div>
          <p className="mt-4 text-sm sm:text-base text-slate-400 max-w-2xl font-medium">
            {compareMode
              ? 'Click the "+" button on any two agents below to initiate a live side-by-side battle analysis.'
              : intro || 'Compare hand-picked autonomous AI agents and automated tools to build a workflow that actually gets work done.'}
          </p>
          {initialSlug === 'automation' && (
            <p className="mt-2 text-sm text-slate-500 max-w-2xl">
              Not sure automation is worth the subscription?{' '}
              <Link
                href="/blog/best-ai-automation-tools-small-business#roi-calculator"
                className="text-slate-400 underline underline-offset-4 hover:text-cyan-400 transition-colors"
              >
                Work it out with your own numbers.
              </Link>
            </p>
          )}
        </header>

        {/* Filter Controls Row */}
        <div className="mt-8 flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-col md:flex-row gap-4 flex-1">
            {/* Search Bar */}
            <div className="relative flex-1 md:max-w-sm">
              <div className="absolute inset-y-0 left-3 flex items-center pointer-events-none">
                <svg className="w-4 h-4 text-slate-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                </svg>
              </div>
              <input
                type="text"
                placeholder="Search tools..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full rounded-xl border border-slate-800 bg-slate-900/70 pl-10 pr-10 py-3 text-sm text-white placeholder-slate-500 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20 transition-all"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                >
                  ✕
                </button>
              )}
            </div>

            {/* Pricing Filter */}
            <div className="flex bg-slate-900/70 border border-slate-800 rounded-xl p-1 shrink-0">
              {(['All', 'Free', 'Paid'] as const).map((option) => (
                <button
                  key={option}
                  onClick={() => setPricingFilter(option)}
                  className={`px-4 py-2 text-xs font-bold rounded-lg transition-all ${pricingFilter === option
                    ? 'bg-sky-500 text-white shadow-lg'
                    : 'text-slate-400 hover:text-slate-200'
                    }`}
                >
                  {option}
                </button>
              ))}
            </div>
          </div>

          {/* Sort Control */}
          <div className="flex items-center gap-3">
            <span className="text-[10px] font-black uppercase tracking-widest text-slate-500 whitespace-nowrap">Sort by</span>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as any)}
              className="bg-slate-900/70 border border-slate-800 text-sky-400 text-xs font-bold rounded-xl px-4 py-3 outline-none focus:border-sky-500 transition-all cursor-pointer min-w-[140px]"
            >
              <option value="recommended">Recommended</option>
              <option value="newest">Latest First</option>
              <option value="name">Name A-Z</option>
            </select>
          </div>
        </div>

        {/* Category Pills - Modern Horizontal Scroll */}
        <div className="mt-8 relative">
          {/* Seven chips fit on a desktop line and do not on a narrow one. A
              single non-wrapping scroller cut the last chip mid-word at 1280
              with no sign it could scroll, which reads as a broken layout. It
              wraps from md up and only scrolls on the widths that need it. */}
          <div className="flex flex-nowrap gap-2 pb-4 overflow-x-auto no-scrollbar scroll-smooth md:flex-wrap md:overflow-visible md:pb-0">
            <button
              onClick={() => setSelectedCategory('All')}
              className={`whitespace-nowrap rounded-full px-5 py-2 text-xs font-black uppercase tracking-widest transition-all italic border ${selectedCategory === 'All'
                ? 'bg-cyan-500 border-cyan-400 text-slate-950 shadow-lg shadow-cyan-500/20'
                : 'bg-slate-900/50 border-slate-800 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                }`}
            >
              All Tools
            </button>
            {initialCategories.map((category) => (
              <button
                key={category.slug}
                onClick={() => setSelectedCategory(category.slug)}
                className={`whitespace-nowrap rounded-full px-5 py-2 text-xs font-black uppercase tracking-widest transition-all italic border ${selectedCategory === category.slug
                  ? 'bg-cyan-500 border-cyan-400 text-slate-950 shadow-lg shadow-cyan-500/20'
                  : 'bg-slate-900/50 border-slate-800 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                  }`}
              >
                {category.name}
              </button>
            ))}
          </div>
          {/* Active Filter Indicators */}
          {(pricingFilter !== 'All' || searchQuery) && (
            <div className="mt-2 flex flex-wrap gap-2">
              <button
                onClick={() => {
                  setPricingFilter('All')
                  setSearchQuery('')
                  setSelectedCategory('All')
                }}
                className="text-[10px] font-bold text-slate-500 hover:text-cyan-400 transition-colors uppercase tracking-widest flex items-center gap-1"
              >
                <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
                Clear all filters
              </button>
            </div>
          )}
        </div>

        {/* Results Count */}
        {searchQuery && (
          <div className="mt-4 text-sm text-slate-400">
            Found <span className="font-semibold text-white">{filteredTools.length}</span> tools
          </div>
        )}

        {/* Nothing matched: say so and offer the way back, instead of a blank
            page under the count. */}
        {filteredTools.length === 0 && (
          <div className="mt-10 rounded-xl border border-slate-800 bg-slate-900/40 p-8 text-center">
            <p className="text-slate-300">
              No tools match{searchQuery ? ` "${searchQuery}"` : ' these filters'}
              {searchQuery && (pricingFilter !== 'All' || selectedCategory !== 'All') ? ' with the filters you set' : ''}.
            </p>
            <p className="mt-2 text-sm text-slate-500">
              {searchQuery
                ? 'Try a shorter search, a tool name, or clear it to see all of them.'
                : 'Clear the filters to see the full directory.'}
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="rounded-full border border-cyan-500/40 bg-cyan-500/10 px-5 py-2 text-xs font-black uppercase tracking-widest text-cyan-400 transition-colors hover:border-cyan-400 hover:text-cyan-300"
                >
                  Clear search
                </button>
              )}
              {(pricingFilter !== 'All' || selectedCategory !== 'All') && (
                <button
                  onClick={() => {
                    setPricingFilter('All')
                    setSelectedCategory('All')
                  }}
                  className="rounded-full border border-slate-700 px-5 py-2 text-xs font-black uppercase tracking-widest text-slate-400 transition-colors hover:border-slate-500 hover:text-slate-200"
                >
                  Clear filters
                </button>
              )}
            </div>
          </div>
        )}

        {/* Tools Grid */}
        <div className="mt-8 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {filteredTools.map((tool) => (
            <div
              key={tool.slug}
              className={`group relative flex h-full flex-col rounded-xl border p-4 shadow-sm transition-all hover:-translate-y-1 ${selectedTools.find(t => t.id === tool.id)
                ? 'border-cyan-500 bg-cyan-500/5 shadow-cyan-500/20'
                : 'border-slate-800 bg-slate-900/70 hover:border-sky-500 hover:shadow-sky-500/20'
                }`}
            >
              {/* Overlay Link for the whole card */}
              <Link
                href={tool.href ?? `/tools/${tool.slug}`}
                className="absolute inset-0 z-0"
                aria-label={`View details for ${tool.name}`}
              />

              {/* Compare Toggle */}
                            {/* Cards that are not tool reviews - the calculator, the pricing
                  index - carry no compare toggle: a card you can add to a
                  comparison tray and then cannot compare is worse than none. */}
              {!tool.kind && (
  <button
                  onClick={(e) => {
                    e.preventDefault()
                    e.stopPropagation()
                    toggleToolSelection(tool)
                  }}
                  className={`absolute top-4 right-4 z-20 flex h-6 w-6 items-center justify-center rounded-lg border transition-all ${selectedTools.find(t => t.id === tool.id)
                    ? 'bg-cyan-500 border-cyan-400 text-slate-950'
                    : 'bg-slate-900 border-slate-700 text-slate-500 hover:border-cyan-500 hover:text-cyan-400'
                    }`}
                  title="Add to comparison"
                >
                  {selectedTools.find(t => t.id === tool.id) ? (
                    <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                    </svg>
                  ) : (
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 6l3 1m0 0l-3 9a5.002 5.002 0 006.001 0M6 7l3 9M6 7l6-2m6 2l3-1m-3 1l-3 9a5.002 5.002 0 006.001 0M18 7l3 9m-3-9l-6-2m0-2v2m0 16V5m0 16H9m3 0h3" />
                    </svg>
                  )}
                </button>
              )}

              {/* Top: Logo + Category */}
              <div className="relative z-10 flex items-center gap-3 pointer-events-none pr-8">
                <div className="relative h-10 w-10 flex-shrink-0 overflow-hidden rounded-lg bg-slate-800">
                  <ToolAvatar
                    slug={tool.slug}
                    name={tool.name}
                    logo={tool.logo}
                    className="h-full w-full"
                    fallbackClassName="bg-gradient-to-br from-sky-500 to-indigo-600 text-2xl text-white font-black italic"
                  />
                </div>

                <div className="flex flex-col">
                  <span className={`text-sm font-black italic uppercase tracking-tight transition-colors ${selectedTools.find(t => t.id === tool.id) ? 'text-cyan-400' : 'text-slate-50 group-hover:text-sky-400'
                    }`}>
                    {tool.name}
                  </span>
                  {ratingSummaries[tool.id] && (
                    <span className="flex items-center gap-1 text-xs font-bold text-slate-300">
                      <span className="text-yellow-400" aria-hidden>★</span>
                      {ratingSummaries[tool.id].average.toFixed(1)}
                    </span>
                  )}
                  <div className="pointer-events-auto">
                    <Link
                      href={`/tools/category/${initialCategories.find(c => c.name === tool.category)?.slug || tool.category.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)+/g, '')}`}
                      className="text-[10px] font-black uppercase tracking-widest text-slate-500 hover:text-sky-500 transition-colors italic"
                    >
                      {tool.category}
                    </Link>
                  </div>
                </div>
              </div>

              {/* Middle: Tagline */}
              <p className="relative z-10 mt-4 line-clamp-3 text-sm text-slate-300 pointer-events-none leading-relaxed">{tool.tagline}</p>

              {/* Bottom: Status */}
              <div className="relative z-10 mt-auto flex items-center justify-between gap-3 pointer-events-none pt-4 border-t border-slate-800/50">
                <div className="flex flex-col gap-1">
                  {(tool.pricing_model || tool.starting_price) && (
                    <span className="text-[10px] font-black uppercase tracking-widest text-cyan-400/80 italic">
                      {tool.pricing_model || tool.starting_price}
                    </span>
                  )}
                </div>
                <span className={`inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-[10px] font-black uppercase tracking-widest transition-all italic ${selectedTools.find(t => t.id === tool.id)
                  ? 'bg-cyan-500 border-cyan-400 text-slate-950'
                  : 'bg-slate-900/50 border-slate-700 text-sky-400 group-hover:border-sky-500 shadow-lg'
                  }`}>
                  {tool.kind ?? 'Review'}
                  <span aria-hidden>→</span>
                </span>
              </div>
            </div>
          ))}
        </div>

        {/* Floating Comparison Tray */}
        {selectedTools.length > 0 && (
          <div className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 w-full max-w-2xl px-4 animate-fadeIn">
            <div className="bg-slate-900/90 backdrop-blur-xl border border-cyan-500/50 rounded-2xl p-4 shadow-2xl shadow-cyan-500/20 flex items-center justify-between gap-6">
              <div className="flex items-center gap-4">
                <div className="flex -space-x-3">
                  {selectedTools.map(tool => (
                    <div key={tool.id} className="h-12 w-12 rounded-xl border-2 border-slate-900 bg-slate-800 overflow-hidden relative">
                      <ToolAvatar
                        slug={tool.slug}
                        name={tool.name}
                        logo={tool.logo}
                        className="h-full w-full"
                        fallbackClassName="bg-cyan-500 text-slate-950 font-black italic"
                      />
                    </div>
                  ))}
                  {selectedTools.length === 1 && (
                    <div className="h-12 w-12 rounded-xl border-2 border-dashed border-slate-700 flex items-center justify-center text-slate-600 bg-slate-900/50">
                      <span className="text-xs font-bold whitespace-nowrap px-4">+ Pick One</span>
                    </div>
                  )}
                </div>
                <div className="hidden sm:block">
                  <p className="text-xs font-black uppercase tracking-widest text-white italic">Comparison Selection</p>
                  <p className="text-[10px] text-slate-400 font-bold">{selectedTools.length} of 2 agents selected</p>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <button
                  onClick={() => setSelectedTools([])}
                  className="text-[10px] font-black uppercase tracking-widest text-slate-500 hover:text-white transition-colors italic px-2"
                >
                  Reset
                </button>
                <Link
                  href={selectedTools.length === 2 ? `/compare?tools=${selectedTools[0].slug},${selectedTools[1].slug}` : '#'}
                  className={`px-6 py-3 rounded-xl font-black text-xs uppercase tracking-[0.15em] italic transition-all shadow-lg ${selectedTools.length === 2
                    ? 'bg-gradient-to-r from-cyan-500 to-blue-600 text-white shadow-cyan-500/30 hover:scale-[1.05] hover:shadow-cyan-500/50'
                    : 'bg-slate-800 text-slate-500 cursor-not-allowed border border-slate-700'
                    }`}
                >
                  Battle Now 🆚
                </Link>
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  )
}

export default function ToolsClient(props: ToolsClientProps) {
  return <ToolsContent {...props} />
}
