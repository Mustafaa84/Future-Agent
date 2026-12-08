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
            <nav aria-label="Breadcrumb" className="mb-8 overflow-x-auto whitespace-nowrap pb-2">
                <ol className="flex items-center gap-2 text-[10px] font-black uppercase tracking-[0.2em] text-slate-500">
                    {trail.map((item, index) => {
                        const isLast = index === trail.length - 1
                        const href = index === 0 && isHomeCrumb(item) ? '/' : item.url
                        return (
                            <li key={`${item.url}-${index}`} className="flex items-center gap-2">
                                {index > 0 && <span className="opacity-30">/</span>}
                                {isLast ? (
                                    <span className="text-slate-400" aria-current="page">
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
