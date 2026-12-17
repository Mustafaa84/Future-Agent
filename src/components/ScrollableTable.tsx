'use client'

import { useEffect, useRef, useState } from 'react'

/**
 * A horizontally scrollable table that says so.
 *
 * At 390px the tool comparison table is wider than the card it sits in, and the
 * third column sits off-screen with nothing to show it is there. Scrolling
 * worked; nobody could tell. This keeps the scroll and adds two cues: a fade at
 * the right edge, and a short line under the table. Both disappear once the
 * reader has scrolled to the end, so they never sit on top of content that is
 * already visible.
 */
export default function ScrollableTable({
  children,
  hint = 'Swipe to see all columns',
  className = '',
}: {
  children: React.ReactNode
  hint?: string
  className?: string
}) {
  const scroller = useRef<HTMLDivElement>(null)
  const [canScroll, setCanScroll] = useState(false)
  const [atEnd, setAtEnd] = useState(false)

  useEffect(() => {
    const el = scroller.current
    if (!el) return

    const update = () => {
      const overflow = el.scrollWidth - el.clientWidth
      setCanScroll(overflow > 4)
      setAtEnd(el.scrollLeft >= overflow - 4)
    }

    update()
    el.addEventListener('scroll', update, { passive: true })
    const observer = new ResizeObserver(update)
    observer.observe(el)
    window.addEventListener('resize', update)

    return () => {
      el.removeEventListener('scroll', update)
      observer.disconnect()
      window.removeEventListener('resize', update)
    }
  }, [])

  const showCue = canScroll && !atEnd

  return (
    <div className={className}>
      <div className="relative">
        <div ref={scroller} className="overflow-x-auto">
          {children}
        </div>
        {showCue && (
          <>
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 right-0 w-16 bg-gradient-to-l from-slate-950 via-slate-950/85 to-transparent"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full border border-slate-700 bg-slate-900/90 text-slate-300 shadow-lg"
            >
              <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 6l6 6-6 6" />
              </svg>
            </div>
          </>
        )}
      </div>
      {showCue && (
        <p className="mt-3 text-center text-xs text-slate-500">{hint}</p>
      )}
    </div>
  )
}
