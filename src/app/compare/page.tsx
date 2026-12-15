import { createAdminClient } from '@/lib/supabase'
import { notFound, redirect } from 'next/navigation'
import Link from 'next/link'
import type { Metadata } from 'next'

export const revalidate = 3600

interface ComparePageProps {
    searchParams: Promise<{ tools?: string }>
}

interface ToolRow {
    id: string
    name: string
    slug: string
    logo: string | null
    tagline: string | null
    review_intro: string | null
    description: string | null
    category: string | null
    website_url: string | null
}

interface PlanRow {
    price_label: string | null
    price: number | null
    period: string | null
    sort_order: number | null
}

interface Side {
    tool: ToolRow
    pros: string[]
    cons: string[]
    plans: PlanRow[]
    cta: string
}

function planLabel(plan: PlanRow): string {
    if (plan.price_label) return plan.price_label
    if (typeof plan.price === 'number' && plan.price > 0) {
        return `$${plan.price}${plan.period ? `/${plan.period}` : ''}`
    }
    return 'Contact sales'
}

async function loadSide(supabase: ReturnType<typeof createAdminClient>, tool: ToolRow): Promise<Side> {
    const [pros, cons, plans, affiliate] = await Promise.all([
        supabase.from('tool_pros').select('text').eq('tool_id', tool.id).order('sort_order', { ascending: true }).limit(3),
        supabase.from('tool_cons').select('text').eq('tool_id', tool.id).order('sort_order', { ascending: true }).limit(3),
        supabase.from('tool_pricing_plans').select('price_label, price, period, sort_order').eq('tool_id', tool.id).order('sort_order', { ascending: true }).limit(4),
        supabase.from('affiliate_links').select('slug').eq('tool_id', tool.id).maybeSingle(),
    ])

    return {
        tool,
        pros: (pros.data || []).map((p: { text: string }) => p.text),
        cons: (cons.data || []).map((c: { text: string }) => c.text),
        plans: (plans.data || []) as PlanRow[],
        cta: affiliate.data?.slug ? `/go/${affiliate.data.slug}` : (tool.website_url || '#'),
    }
}

export async function generateMetadata({ searchParams }: ComparePageProps): Promise<Metadata> {
    const { tools } = await searchParams
    const slugs = (tools || '').split(',').map((s) => s.trim()).filter(Boolean)
    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://futureagent.net'
    if (slugs.length !== 2) {
        return {
            title: 'Compare AI agents side by side',
            alternates: { canonical: `${siteUrl}/compare` },
        }
    }
    // Use the tool's real name, not the slug title-cased: "claude-ai" was
    // becoming "Claude Ai" in the tab title and search result.
    const supabase = createAdminClient()
    const { data } = await supabase.from('ai_tools').select('slug, name').in('slug', slugs)
    const nameBySlug = new Map((data || []).map((t: { slug: string; name: string }) => [t.slug, t.name]))
    const names = slugs.map(
        (s) => nameBySlug.get(s) || s.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
    )
    const title = `${names[0]} vs ${names[1]}: side-by-side comparison`
    const description = `How ${names[0]} and ${names[1]} compare on pricing, strengths and weaknesses, taken from each vendor's own published plans.`
    const canonical = `${siteUrl}/compare?tools=${slugs.join(',')}`
    return {
        title,
        description,
        alternates: { canonical },
        openGraph: {
            title,
            description,
            url: canonical,
            siteName: 'Future Agent',
            images: [{ url: `${siteUrl}/og-image.jpg`, width: 1200, height: 630, alt: `${names[0]} vs ${names[1]}` }],
            locale: 'en_US',
            type: 'website',
        },
    }
}

export default async function ComparePage({ searchParams }: ComparePageProps) {
    const supabase = createAdminClient()
    const { tools } = await searchParams
    const slugs = (tools || '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean)

    if (slugs.length === 0) redirect('/tools?compare=true')
    if (slugs.length === 1) redirect(`/tools?compare=true&preselect=${slugs[0]}`)
    if (slugs.length !== 2) notFound()

    const [slugA, slugB] = slugs
    if (slugA === slugB) redirect(`/tools/${slugA}`)

    const { data: rows, error } = await supabase
        .from('ai_tools')
        .select('id, name, slug, logo, tagline, review_intro, description, category, website_url')
        .in('slug', [slugA, slugB])

    if (error || !rows || rows.length < 2) notFound()

    const toolA = rows.find((r: ToolRow) => r.slug === slugA)
    const toolB = rows.find((r: ToolRow) => r.slug === slugB)
    if (!toolA || !toolB) notFound()

    const [sideA, sideB] = await Promise.all([loadSide(supabase, toolA), loadSide(supabase, toolB)])
    const sameCategory =
        !!toolA.category && !!toolB.category && toolA.category.toLowerCase() === toolB.category.toLowerCase()

    const sides = [sideA, sideB]

    return (
        <div className="min-h-screen bg-slate-950 px-4 py-12">
            <div className="mx-auto max-w-5xl">
                <header className="mb-10 text-center">
                    <p className="mb-3 text-[10px] font-black uppercase tracking-[0.25em] text-cyan-400">
                        Side-by-side comparison
                    </p>
                    <h1 className="text-3xl md:text-5xl font-black italic tracking-tight text-white">
                        {toolA.name} <span className="text-cyan-500">vs</span> {toolB.name}
                    </h1>
                    <p className="mx-auto mt-4 max-w-2xl text-sm leading-relaxed text-slate-400">
                        {sameCategory
                            ? `Both are ${toolA.category?.toLowerCase()} tools. Below are the verdicts, pros, cons and published plans from each review, so you can judge the trade yourself.`
                            : `These are different kinds of tool${toolA.category && toolB.category ? ` (${toolA.category} and ${toolB.category})` : ''}. Compare them if you are choosing where the budget goes, not because they compete for the same job.`}
                    </p>
                    <p className="mx-auto mt-3 max-w-2xl text-xs text-slate-500">
                        We do not score tools out of five, so there is no winner badge on this page. Every price below is
                        the vendor&apos;s own, as published on their pricing page.
                    </p>
                </header>

                <div className="grid gap-6 md:grid-cols-2">
                    {sides.map((side) => (
                        <section
                            key={side.tool.slug}
                            className="rounded-3xl border border-white/10 bg-[#0b1222] p-6 shadow-[0_0_40px_rgba(6,182,212,0.08)]"
                        >
                            <div className="mb-5 flex items-start justify-between gap-3">
                                <div>
                                    <h2 className="text-2xl font-black italic tracking-tight text-white">{side.tool.name}</h2>
                                    {side.tool.tagline && (
                                        <p className="mt-1 text-sm text-slate-400">{side.tool.tagline}</p>
                                    )}
                                </div>
                                {side.tool.category && (
                                    <span className="shrink-0 rounded-full border border-cyan-400/20 bg-cyan-500/10 px-3 py-1 text-[10px] font-black uppercase tracking-widest text-cyan-400">
                                        {side.tool.category}
                                    </span>
                                )}
                            </div>

                            {(side.tool.review_intro || side.tool.description) && (
                                <div className="mb-6 rounded-2xl border border-cyan-500/20 bg-cyan-500/5 p-4">
                                    <p className="mb-2 text-[10px] font-black uppercase tracking-[0.2em] text-cyan-400">
                                        Our verdict
                                    </p>
                                    <p className="text-sm leading-relaxed text-slate-300">
                                        {side.tool.review_intro || side.tool.description}
                                    </p>
                                </div>
                            )}

                            {side.plans.length > 0 && (
                                <div className="mb-6">
                                    <p className="mb-2 text-[10px] font-black uppercase tracking-[0.2em] text-slate-500">
                                        Published plans
                                    </p>
                                    <ul className="space-y-1.5">
                                        {side.plans.map((plan, i) => (
                                            <li
                                                key={`${side.tool.slug}-plan-${i}`}
                                                className="flex items-baseline justify-between gap-3 border-b border-white/5 pb-1.5 text-sm last:border-0"
                                            >
                                                <span className="text-slate-400">{planLabel(plan)}</span>
                                            </li>
                                        ))}
                                    </ul>
                                </div>
                            )}

                            {side.pros.length > 0 && (
                                <div className="mb-4">
                                    <p className="mb-2 text-[10px] font-black uppercase tracking-[0.2em] text-emerald-400">
                                        Works well
                                    </p>
                                    <ul className="space-y-1.5">
                                        {side.pros.map((pro, i) => (
                                            <li key={`${side.tool.slug}-pro-${i}`} className="text-sm leading-relaxed text-slate-300">
                                                {pro}
                                            </li>
                                        ))}
                                    </ul>
                                </div>
                            )}

                            {side.cons.length > 0 && (
                                <div className="mb-6">
                                    <p className="mb-2 text-[10px] font-black uppercase tracking-[0.2em] text-rose-400">
                                        What will annoy you
                                    </p>
                                    <ul className="space-y-1.5">
                                        {side.cons.map((con, i) => (
                                            <li key={`${side.tool.slug}-con-${i}`} className="text-sm leading-relaxed text-slate-300">
                                                {con}
                                            </li>
                                        ))}
                                    </ul>
                                </div>
                            )}

                            <div className="flex flex-col gap-2 sm:flex-row">
                                <Link
                                    href={`/tools/${side.tool.slug}`}
                                    className="flex-1 rounded-xl bg-white px-4 py-3 text-center text-xs font-black uppercase tracking-widest text-slate-950 transition hover:bg-cyan-400"
                                >
                                    Read the full review
                                </Link>
                                <a
                                    href={side.cta}
                                    target="_blank"
                                    rel="noopener noreferrer nofollow sponsored"
                                    className="flex-1 rounded-xl border border-white/20 px-4 py-3 text-center text-xs font-bold uppercase tracking-widest text-white transition hover:bg-white/10"
                                >
                                    Visit {side.tool.name}
                                </a>
                            </div>
                        </section>
                    ))}
                </div>

                <div className="mt-10 text-center">
                    <Link
                        href="/tools?compare=true"
                        className="inline-block rounded-xl border border-white/10 bg-white/5 px-6 py-3 text-xs font-black uppercase tracking-widest text-white transition hover:bg-white/10"
                    >
                        Compare two other agents
                    </Link>
                </div>
            </div>
        </div>
    )
}
