'use client'

import { generateBreadcrumbSchema } from '@/lib/seo/schemas'
import Link from 'next/link'

interface BreadcrumbItem {
    name: string
    url: string
}

interface BreadcrumbsProps {
    items: BreadcrumbItem[]
}

// Callers differ: some pass a trail that already starts at the home page, some
// do not. Normalise here so the visible trail shows Home exactly once and the
// BreadcrumbList schema always starts with it.
function isHomeCrumb(item: BreadcrumbItem) {
    if (item.name.trim().toLowerCase() === 'home') return true
    try {
        return new URL(item.url, 'https://placeholder.invalid').pathname === '/'
    } catch {
        return false
    }
}

export default function Breadcrumbs({ items }: BreadcrumbsProps) {
    const homeItem = items.find(isHomeCrumb)
    const trail = [
        homeItem ?? { name: 'Home', url: '/' },
        ...items.filter((item) => !isHomeCrumb(item)),
    ]
    const jsonLd = generateBreadcrumbSchema(trail)

    return (
        <>
            <script
                type="application/ld+json"
                dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
            />
            {/* The trail wraps instead of scrolling sideways: on a phone the
                long post title used to run off the right edge, which read as a
                broken page. Crumbs between Home and the last two are dropped
                below the sm breakpoint so the trail stays two or three short
                segments, and nothing is ever clipped. */}
            <nav aria-label="Breadcrumb" className="mb-8 min-w-0">
                <ol className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[10px] font-black uppercase tracking-[0.2em] text-slate-500">
                    {trail.map((item, index) => {
                        const isLast = index === trail.length - 1
                        const href = index === 0 && isHomeCrumb(item) ? '/' : item.url
                        const hiddenOnPhone = index > 0 && index < trail.length - 2
                        return (
                            <li
                                key={`${item.url}-${index}`}
                                className={`${hiddenOnPhone ? 'hidden sm:block' : 'block'} min-w-0 [&:not(:first-child)]:before:mr-2 [&:not(:first-child)]:before:text-slate-600 [&:not(:first-child)]:before:content-['/']`}
                            >
                                {isLast ? (
                                    <span className="min-w-0 break-words text-slate-400" aria-current="page">
                                        {item.name}
                                    </span>
                                ) : (
                                    <Link href={href} className="transition hover:text-cyan-400">
                                        {item.name}
                                    </Link>
                                )}
                            </li>
                        )
                    })}
                </ol>
            </nav>
        </>
    )
}
