import { toolTagSlugs } from '@/lib/tool-tags'
import toolOffers from '../../../../data/tool-offers.json'
import reviewFigureData from '../../../../data/review-figures.json'
import type { Metadata } from 'next'
import { cache } from 'react'
import { supabase } from '@/lib/supabase'
import { notFound } from 'next/navigation'

export const revalidate = 3600 // ISR: cache for 1 hour — content changes infrequently
import Link from 'next/link'
import dynamic from 'next/dynamic'
import Image from 'next/image'
import ToolAvatar from '@/components/ToolAvatar'
import ScrollableTable from '@/components/ScrollableTable'
import JsonLd from '@/components/SEO/JsonLd'
import TagBadge from '@/components/TagBadge'
import {
  generateProductSchema,
  generateBreadcrumbSchema,
  generateFAQSchema,
} from '@/lib/seo/schemas'
import ErrorBoundary from '@/components/ErrorBoundary'
import Breadcrumbs from '@/components/SEO/Breadcrumbs'
import ReviewRecord from '@/components/ReviewRecord'
import { toolRecordFor } from '@/lib/review-record'

const EmailOptInClient = dynamic(() => import('@/components/EmailOptInClient'))
import CommentsSection from '@/components/CommentsSection'
import { summarizeRatings, formatAverage } from '@/lib/ratings'
import { previewImagePath } from '@/lib/previewImage'
import FAQAccordion from '@/components/FAQAccordion'
import { linkify } from '@/lib/linkify'

// Review bodies are moved out of blog posts, where the price table lives in the
// page's own plan table. A table that came across as text ("Billed monthly$0")
// is flattened prose, not a table, so it is dropped at the source and the
// section keeps only the sentences that read the numbers.
// A review section holds one image in its own row. A few reviews carry a second
// figure for the same section; those live here, keyed by tool slug and the
// 1-based section they follow, so the body stays plain text in the database.
interface ReviewFigureSlot { after: number; src: string; alt: string; height?: number }
const REVIEW_FIGURES = reviewFigureData as Record<string, ReviewFigureSlot[]>
function figuresAfter(slug: string, sectionNumber: number): ReviewFigureSlot[] {
  return (REVIEW_FIGURES[slug] || []).filter((f) => f.after === sectionNumber)
}

// A review body moved off a blog post brings whatever the post's HTML held:
// a wide table that the post rendered as a grid comes across as mashed cells
// ("What one unit isOne action step"). Sections are plain text, so those lines
// are dropped at the source and the page's own plan and comparison blocks carry
// the numbers.
// Review copy is stored as plain text with blank lines between paragraphs.
// Split it here so the writing keeps its shape instead of collapsing into one
// block, and give a closing "Verdict:" line its own emphasis.
function ReviewParagraphs({
  text,
  className,
  verdictClassName,
}: {
  text: string
  className: string
  verdictClassName?: string
}) {
  // A block is a paragraph, unless its lines are bullets. The stored copy writes
  // lists as lines beginning "- " or "• " inside the same block, and rendering the
  // block as one <p> ran them together: SE Ranking's three "decide in three
  // checks" and its Sources list arrived as a single paragraph with the bullet
  // characters in the middle of it, which is not scannable and does not read as a
  // list to anything. Split on the marker instead, and let a wrapped bullet line
  // (one with no marker of its own) continue the item above it.
  type Block = { kind: 'p'; text: string } | { kind: 'ul'; items: string[] }

  const splitBlock = (block: string): Block[] => {
    const lines = block
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
    const out: Block[] = []
    let prose: string[] = []
    let items: string[] | null = null
    const flushProse = () => {
      if (prose.length) {
        out.push({ kind: 'p', text: prose.join(' ') })
        prose = []
      }
    }
    const flushList = () => {
      if (items && items.length) out.push({ kind: 'ul', items })
      items = null
    }
    for (const line of lines) {
      const bullet = /^[-•]\s+(.*)$/.exec(line)
      if (bullet) {
        flushProse()
        if (!items) items = []
        items.push(bullet[1].trim())
      } else if (items) {
        items[items.length - 1] = `${items[items.length - 1]} ${line}`
      } else {
        prose.push(line)
      }
    }
    flushProse()
    flushList()
    return out
  }

  const blocks = text
    .split(/\n\s*\n/)
    .map((block) => block.trim())
    .filter(Boolean)

  return (
    <>
      {blocks.map((block, i) => {
        const isVerdict = /^verdict:/i.test(block)
        const pieces = splitBlock(block)
        return (
          <div key={i} className={i > 0 ? 'mt-4' : undefined}>
            {pieces.map((piece, j) =>
              piece.kind === 'ul' ? (
                <ul
                  key={j}
                  className={`${className} list-disc pl-5 space-y-1${j > 0 ? ' mt-3' : ''}`}
                >
                  {piece.items.map((item, k) => (
                    <li key={k} className="break-words">
                      {linkify(item)}
                    </li>
                  ))}
                </ul>
              ) : (
                <p
                  key={j}
                  className={`${className} break-words${isVerdict && verdictClassName ? ` ${verdictClassName}` : ''}`}
                >
                  {linkify(piece.text)}
                </p>
              )
            )}
          </div>
        )
      })}
    </>
  )
}

interface PageParams {
  slug: string
}

interface TagRecord {
  id: string
  slug: string
  name: string
  icon: string | null
  color: string | null
}

interface ReviewSection {
  id: string
  title: string
  content: string
  image_url: string | null
}

interface FeatureRecord {
  id: string
  title: string
  description: string
  icon: string | null
}

interface PricingPlanRecord {
  id: string
  is_popular: boolean | null
  plan_name: string
  price: number | null
  period: string
  price_label: string | null
  features: string[] | null
}

interface ProRecord {
  id: string
  text: string
}

interface ConRecord {
  id: string
  text: string
}

interface FaqRecord {
  id: string
  question: string
  answer: string
}

interface ComparisonRow {
  id: string
  feature_name: string
  this_tool_value: string
  competitor_1_name: string | null
  competitor_1_value: string | null
  competitor_2_name: string | null
  competitor_2_value: string | null
}

interface AlternativeRecord {
  id: string
  alternative_slug: string
  alternative_name: string
  reason: string
}

interface IntegrationRecord {
  id: string
  integration_name: string
  integration_logo: string | null
  description: string | null
}

interface ToolRow {
  id: string
  name: string
  slug: string
  tagline: string | null
  rating: number | null
  review_count: number | null
  logo: string | null
  description: string | null
  website_url: string | null
  category: string | null
  published_date: string | null
  tags: string[] | string | null
  workflow_steps: string[] | null
  review_intro: string | null
  starting_price: string | null
}

interface PageProps {
  params: Promise<PageParams>
}

interface ToolMetadataRow {
  name: string
  slug: string
  tagline: string | null
  description: string | null
  meta_title: string | null
  meta_description: string | null
  og_image: string | null
}

const getToolForMetadata = cache(async (slug: string) => {
  const { data } = await supabase
    .from('ai_tools')
    .select('name, slug, tagline, description, meta_title, meta_description, og_image')
    .eq('slug', slug)
    .eq('published', true)
    .single<ToolMetadataRow>()

  return data
})

// Cut an over-long description back to the last whole word so it never ends
// mid-word. Written descriptions are kept under the cap, so this is a safety net.
function clampDescription(text: string, max: number): string {
  if (text.length <= max) return text
  const cut = text.slice(0, max - 3)
  const boundary = cut.replace(/\s+\S*$/, '').trimEnd()
  return `${boundary}...`
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params
  const tool = await getToolForMetadata(slug)
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://futureagent.net'

  if (!tool) {
    return {
      title: 'Tool not found | Future Agent',
      robots: { index: false, follow: false },
    }
  }

  const year = new Date().getFullYear()
  const title =
    tool.meta_title?.trim() ||
    `${tool.name} Review ${year}: Features, Pricing & Alternatives | Future Agent`

  const rawDescription =
    tool.meta_description?.trim() ||
    tool.tagline?.trim() ||
    tool.description?.trim() ||
    `Read our ${tool.name} review: features, pricing, pros and cons, and how it compares with the alternatives.`

  // Trim on a word boundary: a generated description must never end mid-word.
  const description = clampDescription(rawDescription, 160)

  const url = `${siteUrl}/tools/${tool.slug}`
  const ogImage = tool.og_image?.trim()
  // The preview file is a static asset with a one-year immutable cache, so a
  // URL that once answered 404 stays 404 at the edge long after the file
  // exists (that is exactly what happened to n8n, chatgpt and zapier). The
  // version segment gives every future change of that file a fresh URL.
  const image = ogImage
    ? ogImage.startsWith('http')
      ? ogImage
      : `${siteUrl}${ogImage}`
    : `${siteUrl}${previewImagePath(tool.slug)}`

  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: {
      type: 'article',
      title,
      description,
      url,
      siteName: 'Future Agent',
      locale: 'en_US',
      images: [{ url: image, alt: `${tool.name} review` }],
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: [image],
    },
  }
}

// Tool pages that have a published cross-platform roundup link to it from the
// pricing section, so a reader comparing platforms has a next step.
const ROUNDUP_FOR_TOOL: Record<string, string> = {
  zapier: 'best-ai-automation-tools-small-business',
  'make-com': 'best-ai-automation-tools-small-business',
  n8n: 'best-ai-automation-tools-small-business',
}

export default async function ToolPage({ params }: PageProps) {
  const { slug } = await params

  const { data: tool, error } = await supabase
    .from('ai_tools')
    .select('*')
    .eq('slug', slug)
    .eq('published', true)
    .single<ToolRow>()

  if (error || !tool) {
    notFound()
  }

  const { data: affiliateLink } = await supabase
    .from('affiliate_links')
    .select('slug, target_url')
    .eq('tool_id', tool.id)
    .maybeSingle<{ slug: string; target_url: string | null }>()

  const affiliateSlug = affiliateLink?.slug || null

  // Whether a commission can actually arise on this page: the /go/ row has to
  // point somewhere other than the vendor's own site, or carry a referral code
  // in the path. Same test scripts/check-affiliate-links.mjs uses, so the page
  // and the guard never disagree about which pages earn. A row that resolves to
  // the plain website records the click and pays nothing, and a disclosure there
  // tells the reader we may earn on a link that cannot earn.
  const plainUrl = (u: string | null | undefined) => (u || '').replace(/\/$/, '').toLowerCase()
  const carriesCode = (u: string | null | undefined) => /\?|\/invite\/|\/ref\/|\/referral/i.test(u || '')
  const earnsCommission = Boolean(
    affiliateLink?.target_url &&
      (carriesCode(affiliateLink.target_url) ||
        plainUrl(affiliateLink.target_url) !== plainUrl(tool.website_url))
  )

  // Every tool page sends its CTA through /go/<tool slug>, whether or not an
  // affiliate row exists yet. The route resolves the affiliate row when there
  // is one and records the click either way; a direct vendor link here meant
  // nine pages whose clicks were never written down at all.
  const primaryCtaHref = `/go/${tool.slug}`

  const normalizedTagSlugs = toolTagSlugs(tool.tags)
  const offers: Partial<Record<string, { text: string; source: string; checkedOn?: string }>> = toolOffers.offers
  const offer = offers[tool.slug]
  const offerCheckedOn = offer?.checkedOn ?? toolOffers.checkedOn

  const { data: allTags } = await supabase
    .from('tags')
    .select('id, slug, name, icon, color')
    .order('name', { ascending: true })

  const tagsArray: TagRecord[] = (allTags || []) as TagRecord[]

  const tagDataMap = tagsArray.reduce<
    Record<string, { name: string; icon: string | null; color: string | null }>
  >((acc, tag) => {
    acc[tag.slug] = {
      name: tag.name,
      icon: tag.icon,
      color: tag.color,
    }
    return acc
  }, {})

  const toolTags = normalizedTagSlugs
    .map((slugValue) => ({
      slug: slugValue,
      ...tagDataMap[slugValue],
    }))
    .filter((tag) => Boolean(tag.name))

  // A published_date in the future used to send this page to 404, which took a
  // live page down over a single bad field. The date is shown as stored and the
  // admin form refuses future dates at save time, so the page always renders.

  const [
    pricingPlansRes,
    prosRes,
    consRes,
    featuresRes,
    faqsRes,
    alternativesRes,
    comparisonsRes,
    reviewDataRes,
    commentsRes,
    integrationsRes,
    categoryDataRes,
  ] = await Promise.all([
    supabase.from('tool_pricing_plans').select('*').eq('tool_id', tool.id).order('sort_order', { ascending: true }),
    supabase.from('tool_pros').select('*').eq('tool_id', tool.id).order('sort_order', { ascending: true }),
    supabase.from('tool_cons').select('*').eq('tool_id', tool.id).order('sort_order', { ascending: true }),
    supabase.from('tool_features').select('*').eq('tool_id', tool.id).order('sort_order', { ascending: true }),
    supabase.from('tool_faqs').select('*').eq('tool_id', tool.id).order('sort_order', { ascending: true }),
    supabase.from('tool_alternatives').select('*').eq('tool_id', tool.id).order('sort_order', { ascending: true }),
    supabase.from('tool_comparisons').select('*').eq('tool_id', tool.id).order('sort_order', { ascending: true }),
    supabase.from('tool_reviews').select('id, intro').eq('tool_id', tool.id).maybeSingle<{ id: string; intro: string | null }>(),
    // Only the columns a visitor is meant to see: the reviewer's email stays
    // server-side, and the public database role has no read grant on it.
    supabase
      .from('tool_comments')
      .select('id, tool_id, author_name, rating, comment_text, approved, created_at')
      .eq('tool_id', tool.id)
      .eq('approved', true)
      .order('created_at', { ascending: false }),
    supabase.from('tool_integrations').select('*').eq('tool_id', tool.id).order('sort_order', { ascending: true }),
    supabase.from('categories').select('slug').eq('name', tool.category).maybeSingle<{ slug: string }>(),
  ])

  const pricingPlans = pricingPlansRes.data
  const pros = prosRes.data
  const cons = consRes.data
  const features = featuresRes.data
  const faqs = faqsRes.data
  const alternatives = alternativesRes.data
  const comparisons = comparisonsRes.data

  // The alternatives cards link by slug. A slug with no published record (a
  // draft, or one that was never created) must not become a dead link, so look
  // up which of them actually resolve and render the rest as plain text.
  const alternativeSlugs = ((alternatives as AlternativeRecord[] | null) || [])
    .map((alt) => alt.alternative_slug)
    .filter((value): value is string => Boolean(value))
  const liveAlternativeSlugs = new Set<string>()
  if (alternativeSlugs.length > 0) {
    const { data: liveAlternatives } = await supabase
      .from('ai_tools')
      .select('slug')
      .in('slug', alternativeSlugs)
      .eq('published', true)
    for (const row of (liveAlternatives as { slug: string }[] | null) || []) {
      liveAlternativeSlugs.add(row.slug)
    }
  }
  const reviewData = reviewDataRes.data
  const comments = commentsRes.data

  // Only approved reviews reach this list, and the average stays hidden until
  // there are enough of them to be worth showing.
  const ratingSummary = summarizeRatings(
    ((comments as { rating: number | null }[] | null) ?? []).map((comment) => comment.rating)
  )
  const integrations = integrationsRes.data
  const categorySlug = categoryDataRes.data?.slug

  let reviewSections: ReviewSection[] | null = null
  if (reviewData) {
    const { data: sections } = await supabase
      .from('tool_review_sections')
      .select('*')
      .eq('review_id', reviewData.id)
      .order('sort_order', { ascending: true })

    reviewSections = (sections || []) as ReviewSection[]
  }

  const siteUrl =
    process.env.NEXT_PUBLIC_SITE_URL || 'https://futureagent.net'
  const toolUrl = `${siteUrl}/tools/${slug}`

  /* Breadcrumb Schema handled by Breadcrumbs component now */
  const breadcrumbItems = [
    { name: 'Home', url: siteUrl },
    { name: 'Tools', url: `${siteUrl}/tools` },
    { name: tool.category || 'Category', url: `${siteUrl}/tools/category/${categorySlug}` },
    { name: tool.name, url: toolUrl },
  ]

  const productSchema = generateProductSchema({
    name: tool.name,
    description: tool.description ?? '',
    image: `${siteUrl}${previewImagePath(slug)}`,
    url: toolUrl,
    price: (pricingPlans as PricingPlanRecord[] | null)?.[0]?.price ?? undefined,
    features: (features as FeatureRecord[] | null)?.map((f) => f.title) || [],
    dateModified: tool.published_date ? new Date(tool.published_date).toISOString() : undefined,
    // Only when the average is real: no hand-set rating, no review_count fallback.
    aggregateRating: ratingSummary
      ? { ratingValue: ratingSummary.average, reviewCount: ratingSummary.count }
      : undefined,
  })

  const faqSchema =
    faqs && faqs.length > 0
      ? generateFAQSchema(
        (faqs as FaqRecord[]).map((faq) => ({
          question: faq.question,
          answer: faq.answer,
        })),
      )
      : null

  return (
    <>
      <JsonLd data={productSchema} />
      {faqSchema && <JsonLd data={faqSchema} />}

      <div className="min-h-screen bg-gradient-to-b from-slate-950 to-slate-900">
        {/* Hero Section */}
        <section className="px-4 pt-12 pb-16 border-b border-slate-800">
          <div className="mx-auto max-w-5xl">
            {/* Breadcrumbs */}
            <Breadcrumbs items={breadcrumbItems} />

            {/* Hero Box */}
            <div className="relative group">
              <div className="absolute -inset-1 bg-gradient-to-r from-purple-500/10 to-cyan-500/10 rounded-2xl blur-xl opacity-50 group-hover:opacity-100 transition duration-1000"></div>
              <div className="relative rounded-2xl border border-slate-800 bg-slate-900/60 p-8 backdrop-blur-xl">
                <div className="flex flex-col md:flex-row items-center md:items-start gap-8">
                  {/* Logo - Premium Squircle */}
                  <div className="flex-shrink-0">
                    <div className="w-24 h-24 rounded-2xl bg-slate-950 flex items-center justify-center overflow-hidden shadow-2xl relative group/logo">
                      <ToolAvatar
                        slug={tool.slug}
                        name={tool.name}
                        logo={tool.logo}
                        className="h-full w-full"
                        fallbackClassName="bg-gradient-to-br from-purple-600 to-indigo-600 text-3xl font-bold text-white uppercase italic"
                      />
                    </div>
                  </div>

                  <div className="flex-1 text-center md:text-left">
                    <div className="flex flex-col md:flex-row items-center md:items-end gap-3 mb-3">
                      <h1 className="text-4xl md:text-5xl font-black text-white italic tracking-tight">
                        {tool.name}
                      </h1>
                      {ratingSummary && (
                        <div className="flex items-center gap-1.5 pb-1">
                          <span className="text-yellow-400 text-xl leading-none" aria-hidden>★</span>
                          <span className="text-xl font-bold text-white">
                            {formatAverage(ratingSummary.average)}
                          </span>
                        </div>
                      )}
                    </div>

                    <p className="text-xl text-slate-400 font-medium mb-6">
                      {tool.tagline}
                    </p>

                    <div className="flex flex-wrap justify-center md:justify-start items-center gap-6">

                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          href={`/tools/category/${categorySlug}`}
                          className="px-2 py-0.5 text-[10px] font-bold bg-slate-800 text-slate-400 rounded uppercase tracking-widest hover:bg-slate-700 transition-colors"
                        >
                          {tool.category}
                        </Link>
                        {toolTags.map((tag) => (
                          <TagBadge
                            key={tag.slug}
                            slug={tag.slug}
                            name={tag.name ?? ''}
                            icon={tag.icon ?? ''}
                            color={tag.color ?? ''}
                          />
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-col gap-3 w-full md:w-auto">
                    <a
                      href={primaryCtaHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="rounded-xl bg-gradient-to-r from-cyan-500 to-indigo-600 px-8 py-4 text-center font-bold text-white shadow-lg shadow-cyan-500/25 transition-all hover:scale-105 active:scale-95"
                    >
                      Visit Website ↗
                    </a>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* The disclosure is a claim about money, so it appears only where a
              commission can arise: a program link, not the vendor's own page.
              It used to print on every tool page because every call to action
              goes through /go/, which made it a false claim on the pages whose
              /go/ row resolves to the plain website and pays nothing. */}
          {earnsCommission && (
            <div className="mx-auto mt-6 max-w-5xl">
              <p className="border-l-4 border-green-500 bg-slate-900/40 px-4 py-3 text-sm leading-relaxed text-slate-400">
                <strong className="text-slate-200">Disclosure:</strong> The
                links on this page are tracked. If a program pays a commission
                when a reader signs up through one, we may earn it at no extra
                cost to you, and it does not change what we recommend. See our{' '}
                <Link
                  href="/affiliate-disclaimer"
                  className="text-blue-300 underline hover:text-blue-200"
                >
                  affiliate disclaimer
                </Link>
                .
              </p>
            </div>
          )}
        </section>



        {/* ── At a Glance Strip ─────────────────────────────────────── */}
        {(pricingPlans && pricingPlans.length > 0) && (() => {
          const firstPaid = (pricingPlans as PricingPlanRecord[]).find(p => p.price !== null && p.price > 0)
          // A plan with no published price is a quote, not a free tier.
          const freePlan = (pricingPlans as PricingPlanRecord[]).find(p => p.price === 0)
          const hasFree = !!freePlan
          // The editor's own wording wins when set, so the tile and the verdict describe the same product.
          const startingPrice = tool.starting_price?.trim() || (firstPaid ? `$${firstPaid.price}/${firstPaid.period}` : null)
          // The free plan's own label says more than "Yes — available" whenever it carries a condition
          // (self-hosted only, a task allowance, included with a paid plan). A bare "Free" says nothing.
          const freeLabel = freePlan?.price_label?.trim() || ''
          const freeLabelIsBare = !freeLabel || /^(\$0|free|free forever)$/i.test(freeLabel)
          const freeTierValue = !hasFree
            ? 'No free plan'
            : freeLabelIsBare
              ? 'Yes — available'
              : freeLabel
          const glanceItems = [
            {
              // Outline glyphs, not emoji: the stock emoji rendered near-black on the dark
              // card, so the tile looked like it had a smudge on it rather than an icon.
              icon: (
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className="w-6 h-6 text-slate-400" aria-hidden="true">
                  <path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0l-7.2-7.2A2 2 0 0 1 3 12V4a1 1 0 0 1 1-1h8a2 2 0 0 1 1.4.6l7.2 7.2a2 2 0 0 1 0 2.6Z" />
                  <circle cx="7.5" cy="7.5" r="1.3" />
                </svg>
              ),
              label: 'Starting Price',
              value: startingPrice || 'Free',
            },
            {
              icon: (
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className="w-6 h-6 text-slate-400" aria-hidden="true">
                  <path d="M20 12v8a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-8" />
                  <path d="M2 7h20v5H2zM12 21V7" />
                  <path d="M12 7S10.5 3 8 3a2.5 2.5 0 0 0 0 5h4Zm0 0s1.5-4 4-4a2.5 2.5 0 0 1 0 5h-4Z" />
                </svg>
              ),
              label: 'Free Tier',
              value: freeTierValue,
            },
            {
              icon: (
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className="w-6 h-6 text-slate-400" aria-hidden="true">
                  <path d="M4 7.5A1.5 1.5 0 0 1 5.5 6h4.2a2 2 0 0 1 1.4.6l.9.9h6.5A1.5 1.5 0 0 1 20 9v8.5A1.5 1.5 0 0 1 18.5 19h-13A1.5 1.5 0 0 1 4 17.5Z" />
                </svg>
              ),
              label: 'Category',
              value: tool.category || '—',
            },
            {
              // Plain calendar outline, no numeral: the stock calendar emoji prints "17" on its face,
              // which read as a day of the month next to a month-year value.
              icon: (
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className="w-6 h-6 text-slate-400" aria-hidden="true">
                  <rect x="3" y="4.5" width="18" height="16" rx="2.5" />
                  <path d="M8 2.5v4M16 2.5v4M3 10.5h18" />
                </svg>
              ),
              label: 'Last Reviewed',
              value: tool.published_date ? new Date(tool.published_date).toLocaleDateString('en-US', { month: 'short', year: 'numeric' }) : 'Recent',
            },
          ]
          return (
            <section className="px-4 py-6 border-b border-slate-800/50 bg-slate-950/40">
              <div className="mx-auto max-w-5xl">
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  {glanceItems.map((item, i) => (
                    <div key={i} className="flex items-center gap-3 px-4 py-3 rounded-xl bg-slate-900/50 border border-slate-800/60">
                      <span className="text-2xl flex-shrink-0">{item.icon}</span>
                      <div className="min-w-0">
                        <div className="text-[10px] font-black uppercase tracking-widest text-slate-500">{item.label}</div>
                        {/* Long values (a dated price, a sentence about the free tier) wrap instead of losing their tail. */}
                        <div className="text-sm font-bold text-white leading-snug">{item.value}</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </section>
          )
        })()}

        {/* ── In-Depth Review Section ────────────────────────────────── */}
        {(tool.review_intro || (reviewSections && reviewSections.length > 0)) && (
          <section className="px-4 py-16">
            <div className="mx-auto max-w-6xl">

              {/* Section header */}
              <div className="flex items-center gap-3 mb-10">
                <div className="flex-shrink-0 w-1 h-10 rounded-full bg-gradient-to-b from-cyan-400 to-indigo-500" />
                <h2 className="text-3xl font-black text-white italic tracking-tight">
                  Our {tool.name} Review
                </h2>
              </div>

              {/* Expert Verdict Card */}
              {tool.review_intro && (
                <div className="relative mb-10 rounded-2xl border border-cyan-500/20 bg-gradient-to-br from-slate-900/80 via-slate-900 to-indigo-950/40 p-8 overflow-hidden">
                  <div className="absolute top-0 right-0 w-48 h-48 bg-cyan-500/5 rounded-full -translate-y-1/2 translate-x-1/2 blur-2xl pointer-events-none" />
                  <div className="relative z-10">
                    <div className="flex items-start gap-6">
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-3">
                          <span className="text-[10px] font-black uppercase tracking-[0.2em] text-cyan-400">Expert Verdict</span>
                          <div className="flex-1 h-px bg-cyan-500/20" />
                        </div>
                        <ReviewParagraphs
                          text={tool.review_intro}
                          className="text-base leading-relaxed text-slate-300 font-medium"
                          verdictClassName="text-cyan-300 font-bold"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Table of Contents */}
              {reviewSections && reviewSections.length > 1 && (
                <div className="mb-10 p-5 rounded-xl bg-slate-900/40 border border-slate-800/60">
                  <div className="text-[10px] font-black uppercase tracking-widest text-slate-500 mb-3">In this review</div>
                  <div className="flex flex-wrap gap-2">
                    {reviewSections.map((section, i) => (
                      <a
                        key={section.id}
                        href={`#review-section-${i}`}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800/60 border border-slate-700/40 text-xs font-bold text-slate-400 hover:text-cyan-400 hover:border-cyan-500/40 hover:bg-slate-800 transition-all"
                      >
                        <span className="text-cyan-500/70 font-black">{String(i + 1).padStart(2, '0')}</span>
                        {section.title}
                      </a>
                    ))}
                  </div>
                </div>
              )}

              {/* Review Sections */}
              {reviewSections && reviewSections.length > 0 && (
                <div className="space-y-0">
                  {reviewSections.map((section, i) => {
                    const sectionIcons = ['🔍','⚙️','💡','📊','🚀','🎯','🔧','💎','📈','🛡️']
                    const icon = sectionIcons[i % sectionIcons.length]
                    const isKeyInsightSlot = i > 0 && i % 2 === 0

                    return (
                      <div key={section.id}>
                        {/* Key Insight callout before every 3rd section */}
                        {isKeyInsightSlot && i === 2 && pros && (pros as ProRecord[]).length > 0 && (
                          <div className="my-8 flex gap-4 p-5 rounded-xl border border-emerald-500/20 bg-emerald-500/5">
                            <span className="text-2xl flex-shrink-0">✅</span>
                            <div>
                              <div className="text-[10px] font-black uppercase tracking-widest text-emerald-400 mb-1">Top Strength</div>
                              <p className="text-sm font-medium text-slate-300">{(pros as ProRecord[])[0].text}</p>
                            </div>
                          </div>
                        )}
                        {isKeyInsightSlot && i === 4 && cons && (cons as ConRecord[]).length > 0 && (
                          <div className="my-8 flex gap-4 p-5 rounded-xl border border-amber-500/20 bg-amber-500/5">
                            <span className="text-2xl flex-shrink-0">⚠️</span>
                            <div>
                              <div className="text-[10px] font-black uppercase tracking-widest text-amber-400 mb-1">Key Limitation</div>
                              <p className="text-sm font-medium text-slate-300">{(cons as ConRecord[])[0].text}</p>
                            </div>
                          </div>
                        )}

                        <div
                          id={`review-section-${i}`}
                          className={`relative pl-3 md:pl-6 pb-10 ${i < reviewSections.length - 1 ? 'border-l border-slate-800/60' : ''}`}
                        >
                          {/* Timeline dot */}
                          <div className="absolute left-0 top-0 -translate-x-1/2 w-5 h-5 rounded-full bg-slate-950 border-2 border-slate-700 flex items-center justify-center">
                            <div className="w-1.5 h-1.5 rounded-full bg-cyan-500" />
                          </div>

                          <div className="group rounded-2xl border border-slate-800/50 bg-slate-900/30 hover:bg-slate-900/60 hover:border-slate-700/60 transition-all duration-500 p-4 md:p-8">
                            {/* Section header */}
                            <div className="flex items-center gap-3 mb-5">
                              <div className="flex-shrink-0 w-9 h-9 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-center text-lg">
                                {icon}
                              </div>
                              <div className="flex-1">
                                <span className="block text-[9px] font-black uppercase tracking-widest text-slate-600 mb-0.5">
                                  Section {String(i + 1).padStart(2, '0')}
                                </span>
                                <h3 className="text-2xl font-black text-white italic tracking-tight leading-tight">
                                  {section.title}
                                </h3>
                              </div>
                            </div>

                            {/* Section Image */}
                            {section.image_url && (
                              <div className="w-full mb-6 rounded-xl overflow-hidden border border-slate-800">
                                {/* The figure is fluid. A fixed 680px floor here made
                                    the box wider than the column, so on a phone the
                                    reader saw the left edge of a hard 680px block with
                                    the figure's headline cut mid-sentence, and no figure
                                    could ever be responsive. A 760px SVG now scales to
                                    the column, which is only legible while the figure is
                                    built to survive the scale-down - the charts are being
                                    rebuilt as HTML for that reason. ScrollableTable stays
                                    for the tables, which do need to scroll. */}
                                <ScrollableTable hint="Swipe to see the whole figure" className="bg-slate-950/40">
                                  <div className="min-w-0">
                                    <Image
                                      src={section.image_url}
                                      alt={section.title}
                                      width={1024}
                                      height={576}
                                      className="w-full h-auto object-contain"
                                    />
                                  </div>
                                </ScrollableTable>
                              </div>
                            )}

                            <ReviewParagraphs
                              text={section.content}
                              className="text-base leading-loose text-slate-300 group-hover:text-slate-200 transition-colors"
                            />
                            {figuresAfter(tool.slug, i + 1).map((figure) => (
                              <div key={figure.src} className="mt-6 w-full rounded-xl overflow-hidden border border-slate-800">
                                <ScrollableTable hint="Swipe to see the whole figure" className="bg-slate-950/40">
                                  <div className="min-w-0">
                                    <Image
                                      src={figure.src}
                                      alt={figure.alt}
                                      width={760}
                                      height={figure.height ?? 430}
                                      className="w-full h-auto"
                                    />
                                  </div>
                                </ScrollableTable>
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}

            </div>
          </section>
        )}

        {/* What was checked for this page, from the source ledger. A tool page
            with no ledger entries prints nothing here rather than a zero. */}
        <section className="px-4 pb-4">
          <div className="mx-auto max-w-4xl">
            <ReviewRecord record={toolRecordFor(tool.slug)} />
          </div>
        </section>



        {/* Email OptIn */}
        <EmailOptInClient />

        {/* Key Features */}
        <ErrorBoundary>
          {features && features.length > 0 && (
            <section className="px-4 py-16">
              <div className="mx-auto max-w-6xl">
                <h2 className="mb-3 text-center text-3xl font-bold text-white">
                  Key Features
                </h2>
                <p className="mb-10 text-center text-slate-400">
                  Everything you need to know about {tool.name}
                </p>

                <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
                  {(features as FeatureRecord[]).map((feature) => (
                    <div
                      key={feature.id}
                      className="rounded-xl border border-slate-800 bg-slate-900/60 p-6 transition hover:border-purple-500/50"
                    >
                      {feature.icon && feature.icon.length <= 4 && (
                        <div className="mb-3 text-3xl">{feature.icon}</div>
                      )}

                      <h3 className="mb-2 text-lg font-bold text-white">
                        {feature.title}
                      </h3>
                      <p className="text-sm leading-relaxed text-slate-400">
                        {feature.description}
                        {slug === 'chatgpt' && feature.title === 'Cloud browser in ChatGPT Work' && (
                          <>{' '}<a href="https://help.openai.com/en/articles/20001280-using-cloud-browser-in-chatgpt?silentLogin=done" className="underline" target="_blank" rel="noopener noreferrer">OpenAI Help</a> (checked <time dateTime="2026-12-14">14 December 2026</time>).</>
                        )}
                      </p>
                    </div>
                  ))}
                </div>

                <div className="mt-10 text-center">
                  <a
                    href={primaryCtaHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-block rounded-lg bg-gradient-to-r from-purple-600 to-indigo-600 px-8 py-4 text-lg font-semibold text-white transition hover:from-purple-500 hover:to-indigo-500"
                  >
                    Try {tool.name} Now →
                  </a>
                </div>
              </div>
            </section>
          )}
        </ErrorBoundary>

        {/* Integrations Section - Compact Layout */}
        <ErrorBoundary>
          {integrations && integrations.length > 0 && (
            <section className="px-4 py-16 border-t border-slate-800/50">
              <div className="mx-auto max-w-5xl">
                <h2 className="mb-3 text-center text-3xl font-bold text-white">
                  Integrations
                </h2>
                <p className="mb-10 text-center text-slate-400">
                  {tool.name} works seamlessly with your favorite tools
                </p>

                <div className="flex flex-wrap gap-3 justify-center">
                  {(integrations as IntegrationRecord[]).map((integration) => (
                    <div
                      key={integration.id}
                      className="group flex items-center gap-3 px-4 py-2 rounded-xl bg-slate-900/50 border border-slate-800 hover:border-cyan-500/50 hover:bg-slate-800/80 transition-all duration-300"
                    >
                      <div className="relative w-6 h-6 rounded flex-shrink-0 bg-slate-950 border border-white/5 flex items-center justify-center overflow-hidden">
                        {integration.integration_logo ? (
                          <Image
                            src={integration.integration_logo}
                            alt={integration.integration_name}
                            fill
                            className="object-contain p-1"
                          />
                        ) : (
                          <span className="text-[10px] font-black text-slate-500">{integration.integration_name.charAt(0)}</span>
                        )}
                      </div>
                      <span className="text-sm font-bold text-slate-300 group-hover:text-white transition-colors">
                        {integration.integration_name}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </section>
          )}
        </ErrorBoundary>

        {/* Pricing Section */}
        <ErrorBoundary>
          {pricingPlans && pricingPlans.length > 0 && (
            <section className="px-4 py-16 bg-slate-950/50">
              <div className="mx-auto max-w-6xl">
                <h2 className="mb-3 text-center text-3xl font-bold text-white">
                  {tool.name} Pricing
                </h2>
                <p className="mb-10 text-center text-slate-400">
                  Choose the plan that fits your needs
                </p>

                <div className="grid gap-6 md:grid-cols-3">
                  {(pricingPlans as PricingPlanRecord[]).map((plan) => (
                    <div
                      key={plan.id}
                      className={`relative rounded-2xl border transition-all duration-500 ${plan.is_popular
                        ? 'border-cyan-500/50 bg-slate-900/80 shadow-2xl shadow-cyan-500/10 scale-[1.02] z-10'
                        : 'border-slate-800 bg-slate-900/40 hover:border-slate-700'
                        } p-6 overflow-hidden group`}
                    >
                      {plan.is_popular === true && (
                        <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-cyan-500 to-blue-500" />
                      )}

                      <div className="mb-6 text-center">
                        <h3 className="mb-3 text-sm font-black text-slate-400 group-hover:text-cyan-400 transition-colors uppercase tracking-[0.2em] italic">
                          {plan.plan_name}
                        </h3>
                        <div className="flex flex-col gap-1 italic">
                          <div className="flex items-baseline justify-center gap-1">
                            {typeof plan.price === 'number' && plan.price > 0 ? (
                              <>
                                <span className="text-3xl md:text-4xl font-black text-white tracking-tighter">
                                  ${plan.price}
                                </span>
                                {plan.period !== 'one-time' && (
                                  <span className="text-[10px] font-black text-slate-500 uppercase tracking-widest">
                                    / {plan.period}
                                  </span>
                                )}
                              </>
                            ) : (
                              <span className="text-2xl font-black text-white tracking-tight uppercase">
                                {plan.price_label || 'Contact'}
                              </span>
                            )}
                          </div>

                          {plan.price_label && typeof plan.price === 'number' && plan.price > 0 && (
                            <div className="mt-1 text-[10px] font-black text-cyan-400/80 uppercase tracking-widest italic">
                              {plan.price_label}
                            </div>
                          )}
                        </div>
                      </div>

                      <ul className="mb-8 space-y-3">
                        {plan.features &&
                          Array.isArray(plan.features) &&
                          plan.features.map((feature, j) => (
                            <li
                              key={j}
                              className="flex items-start gap-2.5 text-xs font-bold text-slate-400 transition-colors group-hover:text-slate-300"
                            >
                              <span className="mt-0.5 flex-shrink-0 w-4 h-4 rounded-full bg-cyan-500/10 flex items-center justify-center text-cyan-400 text-[10px] font-black">
                                ✓
                              </span>
                              <span>{feature}</span>
                            </li>
                          ))}
                      </ul>

                      <a
                        href={primaryCtaHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={`block w-full rounded-xl px-4 py-3 text-center font-black text-[10px] uppercase tracking-[0.2em] transition-all italic ${plan.is_popular
                          ? 'bg-gradient-to-r from-cyan-500/80 to-blue-600/80 text-white shadow-lg shadow-cyan-500/20 hover:scale-[1.02] active:scale-95'
                          : 'bg-slate-800 text-slate-300 hover:bg-slate-700 hover:text-white'
                          }`}
                      >
                        Select Plan ↗
                      </a>
                    </div>
                  ))}
                </div>

                {ROUNDUP_FOR_TOOL[slug] && (
                  <p className="mt-10 text-center text-sm text-slate-400">
                    Comparing platforms rather than reading one review? See our guide to{' '}
                    <Link
                      href={`/blog/${ROUNDUP_FOR_TOOL[slug]}`}
                      className="text-cyan-400 underline decoration-cyan-400/50 hover:text-cyan-300"
                    >
                      the best AI automation tools for small business
                    </Link>
                    .
                  </p>
                )}
              </div>
            </section>
          )}

          {/* Pros & Cons */}
          {((pros && pros.length > 0) || (cons && cons.length > 0)) && (
            <section className="px-4 py-16 bg-slate-950/50">
              <div className="mx-auto max-w-5xl">
                <h2 className="mb-10 text-center text-3xl font-bold text-white">
                  Pros & Cons
                </h2>

                <div className="grid gap-8 md:grid-cols-2">
                  {/* Pros */}
                  {pros && pros.length > 0 && (
                    <div className="relative rounded-3xl border border-emerald-900/30 bg-slate-900/40 p-8 backdrop-blur-sm group hover:border-emerald-500/30 transition-all">
                      <div className="absolute top-0 left-8 px-3 py-1 bg-emerald-500 rounded-b-lg text-[10px] font-black uppercase text-slate-950 tracking-widest">Pros</div>
                      <ul className="mt-4 space-y-4">
                        {(pros as ProRecord[]).map((pro) => (
                          <li
                            key={pro.id}
                            className="flex items-start gap-3 text-sm font-medium text-slate-400 group-hover:text-slate-300 transition-colors"
                          >
                            <span className="mt-1 flex-shrink-0 w-4 h-4 rounded-full bg-emerald-500/10 flex items-center justify-center text-emerald-400 text-[10px] font-black">
                              ✓
                            </span>
                            <span>{pro.text}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* Cons */}
                  {cons && cons.length > 0 && (
                    <div className="relative rounded-3xl border border-red-900/30 bg-slate-900/40 p-8 backdrop-blur-sm group hover:border-red-500/30 transition-all">
                      <div className="absolute top-0 left-8 px-3 py-1 bg-red-500 rounded-b-lg text-[10px] font-black uppercase text-slate-950 tracking-widest">Cons</div>
                      <ul className="mt-4 space-y-4">
                        {(cons as ConRecord[]).map((con) => (
                          <li
                            key={con.id}
                            className="flex items-start gap-4 text-sm font-medium text-slate-400 group-hover:text-slate-300 transition-colors"
                          >
                            <span className="mt-1 flex-shrink-0 w-4 h-4 rounded-full bg-red-500/10 flex items-center justify-center text-red-400 text-[10px] font-black">
                              ✕
                            </span>
                            <span>{con.text}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              </div>
            </section>
          )}
        </ErrorBoundary>

        {/* FAQ Section */}
        {faqs && faqs.length > 0 && (
          <section className="px-4 py-16">
            <div className="mx-auto max-w-3xl">
              <h2 className="mb-3 text-center text-3xl font-bold text-white">
                Frequently Asked Questions
              </h2>
              <p className="mb-10 text-center text-slate-400">
                Everything you need to know about {tool.name}
              </p>

              <div className="space-y-4">
                <FAQAccordion faqs={faqs as FaqRecord[]} />
              </div>
            </div>
          </section>
        )}

        {/* Custom Battle Section */}
        <section className="px-4 py-16 bg-gradient-to-r from-slate-900 via-slate-900 to-indigo-950 border-y border-white/5 relative overflow-hidden">
          <div className="absolute inset-0 bg-grid-white/5 bg-[size:32px_32px] [mask-image:radial-gradient(white,transparent_85%)] pointer-events-none" />
          <div className="mx-auto max-w-4xl relative z-10 text-center">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-cyan-500/10 border border-cyan-400/20 mb-6">
              <span className="text-[10px] font-black text-cyan-400 uppercase tracking-widest">Live Battle Engine</span>
            </div>
            <h2 className="text-3xl md:text-5xl font-black text-white italic tracking-tight mb-6">
              Is <span className="text-cyan-400">{tool.name}</span> the best fit for you?
            </h2>
            <p className="text-lg text-slate-400 mb-10 max-w-2xl mx-auto">
              Put it to the test. Compare {tool.name} side-by-side with any other AI agent in our database to find your perfect match.
            </p>
            <div className="flex flex-col sm:flex-row gap-4 justify-center">
              <Link
                href={`/tools?compare=true&preselect=${tool.slug}`}
                className="px-8 py-4 rounded-xl bg-white text-slate-950 font-black uppercase tracking-wider transition-all hover:bg-cyan-400 hover:scale-105 active:scale-95 shadow-xl text-center"
              >
                Compare {tool.name} 🆚
              </Link>
              <Link
                href="/tools?compare=true"
                className="px-8 py-4 rounded-xl border border-white/20 text-white font-bold transition-all hover:bg-white/10 text-center"
              >
                Select Other Tools
              </Link>
            </div>
          </div>
        </section>

        {/* Comparison Table */}
        <ErrorBoundary>
          {comparisons && comparisons.length > 0 && (
            <section className="bg-slate-950/50 px-4 py-16">
              <div className="mx-auto max-w-6xl">
                <h2 className="mb-8 text-center text-3xl font-bold text-white">
                  {tool.name} vs Competitors
                </h2>

                <ScrollableTable className="rounded-3xl border border-slate-800 bg-slate-900/40 backdrop-blur-sm">
                  <table className="w-full min-w-[560px] text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-800/50">
                        <th className="p-5 text-xs font-black uppercase tracking-[0.2em] text-slate-500 border-b border-slate-800">Feature</th>
                        <th className="p-5 text-xs font-black uppercase tracking-[0.2em] text-cyan-400 border-b border-slate-800">{tool.name}</th>
                        {(comparisons as ComparisonRow[])[0]?.competitor_1_name && (
                          <th className="p-5 text-xs font-black uppercase tracking-[0.2em] text-white border-b border-slate-800">
                            {(comparisons as ComparisonRow[])[0].competitor_1_name}
                          </th>
                        )}
                        {(comparisons as ComparisonRow[])[0]?.competitor_2_name && (
                          <th className="p-5 text-xs font-black uppercase tracking-[0.2em] text-white border-b border-slate-800">
                            {(comparisons as ComparisonRow[])[0].competitor_2_name}
                          </th>
                        )}
                      </tr>
                    </thead>
                    <tbody>
                      {(comparisons as ComparisonRow[]).map((row) => (
                        <tr key={row.id} className="group hover:bg-slate-800/30 transition-colors">
                          <td className="p-5 text-sm font-bold text-slate-400 group-hover:text-slate-300 border-b border-slate-800/50">{row.feature_name}</td>
                          <td className="p-5 text-sm font-black text-cyan-400 border-b border-slate-800/50 italic">{row.this_tool_value}</td>
                          {row.competitor_1_value && (
                            <td className="p-5 text-sm font-medium text-slate-500 group-hover:text-slate-400 border-b border-slate-800/50">{row.competitor_1_value}</td>
                          )}
                          {row.competitor_2_value && (
                            <td className="p-5 text-sm font-medium text-slate-500 group-hover:text-slate-400 border-b border-slate-800/50">{row.competitor_2_value}</td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </ScrollableTable>
              </div>
            </section>
          )}

          {/* Alternatives */}
          {alternatives && alternatives.length > 0 && (
            <section className="bg-gradient-to-b from-slate-900/50 to-slate-950/80 px-4 py-16">
              <div className="mx-auto max-w-5xl">
                <div className="mb-16 text-center">
                  <h2 className="mb-4 bg-gradient-to-r from-white to-slate-200 bg-clip-text text-3xl font-bold text-transparent md:text-4xl">
                    Explore Top Alternatives
                  </h2>
                  <p className="mx-auto max-w-2xl text-lg text-slate-400">
                    See how {tool.name} compares to other leading AI tools
                  </p>
                </div>

                <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
                  {(alternatives as AlternativeRecord[]).map((alt) => {
                    const cardClass = 'group relative h-full rounded-3xl border border-slate-800/50 bg-gradient-to-br from-slate-900/80 via-slate-800/50 to-slate-900/80 p-8 backdrop-blur-xl transition-all duration-500'
                    const body = (
                      <>
                        <div className="absolute inset-0 rounded-3xl bg-gradient-to-r from-cyan-500/0 via-cyan-500/5 to-indigo-500/0 opacity-0 transition-opacity duration-500 group-hover:opacity-100" />

                        <div className="relative z-10">
                          <h3 className="mb-4 text-2xl font-bold text-white transition-all duration-300 group-hover:text-cyan-400">
                            {alt.alternative_name}
                          </h3>
                          <p className="leading-relaxed text-slate-300 transition-colors group-hover:text-slate-200">
                            {alt.reason}
                          </p>
                        </div>
                      </>
                    )

                    // Only link to a tool that has a published page.
                    if (!liveAlternativeSlugs.has(alt.alternative_slug)) {
                      return (
                        <div key={alt.id} className={cardClass}>
                          {body}
                        </div>
                      )
                    }

                    return (
                      <Link
                        key={alt.id}
                        href={`/tools/${alt.alternative_slug}`}
                        className={`${cardClass} hover:-translate-y-3 hover:scale-[1.02] hover:border-cyan-500/60 hover:shadow-2xl hover:shadow-cyan-500/20`}
                      >
                        {body}

                        <div className="absolute bottom-6 right-6 h-8 w-8 translate-y-2 rotate-45 border-b-2 border-r-2 border-white/30 opacity-0 transition-all duration-300 group-hover:translate-y-0 group-hover:rotate-0 group-hover:border-cyan-400 group-hover:opacity-100" />
                      </Link>
                    )
                  })}
                </div>
              </div>
            </section>
          )}

          {/* Getting Started Steps (Workflow) */}
          {tool.workflow_steps &&
            Array.isArray(tool.workflow_steps) &&
            tool.workflow_steps.length > 0 && (
              <section className="px-4 py-16 bg-slate-950/50">
                <div className="mx-auto max-w-4xl">
                  <h2 className="mb-3 text-center text-3xl font-bold text-white">
                    How to Get Started with {tool.name}
                  </h2>
                  <p className="mb-10 text-center text-slate-400">
                    Follow these simple steps to start using {tool.name}
                  </p>

                  <div className="flex flex-col gap-4 max-w-2xl mx-auto">
                    {tool.workflow_steps.map((step, i) => (
                      <div
                        key={i}
                        className="group flex items-center gap-6 rounded-2xl border border-slate-800 bg-slate-900/60 p-5 hover:border-cyan-500/30 transition-all hover:bg-slate-900 duration-500"
                      >
                        <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl bg-slate-950 border border-slate-800 font-black text-cyan-400 group-hover:text-white group-hover:bg-cyan-500 transition-all duration-500 italic">
                          0{i + 1}
                        </div>
                        <p className="flex-1 text-sm font-bold text-slate-400 tracking-tight group-hover:text-slate-200 transition-colors">
                          {step}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              </section>
            )}
        </ErrorBoundary>

        {/* Final CTA */}
        <section className="border-t border-slate-800 bg-gradient-to-r from-slate-900 to-slate-800 px-4 py-16">
          <div className="mx-auto max-w-3xl text-center">
            <h2 className="mb-4 text-3xl font-bold text-white md:text-4xl">
              Ready to try {tool.name}?
            </h2>
            <p className="mb-8 text-lg text-slate-300">
              Check {tool.name}'s current pricing and plan limits on their own site.
            </p>
            <a
              href={primaryCtaHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-block rounded-lg bg-gradient-to-r from-cyan-500 to-indigo-500 px-10 py-4 text-lg font-semibold text-white shadow-lg shadow-cyan-500/30 transition hover:from-cyan-400 hover:to-indigo-400"
            >
              Visit {tool.name} →
            </a>
            {offer && (
              <p className="mt-4 text-sm text-slate-400">
                {offer.text}{' '}
                <a href={offer.source} className="underline" target="_blank" rel="noopener noreferrer">
                  Vendor source
                </a>{' '}
                (checked <time dateTime={offerCheckedOn}>{offerCheckedOn}</time>).
              </p>
            )}
          </div>
        </section>

        {/* ✅ USER REVIEWS SECTION - LUXURY UPGRADE */}
        <section className="px-4 py-24 bg-slate-950 relative overflow-hidden">
          <div className="absolute top-0 left-1/2 -translate-x-1/2 w-full h-px bg-gradient-to-r from-transparent via-slate-800 to-transparent"></div>
          <div className="mx-auto max-w-4xl relative">
            <div className="text-center mb-16">
              <span className="text-[10px] font-black uppercase tracking-[0.3em] text-cyan-500 mb-4 inline-block">Community Insights</span>
              <h2 className="text-4xl font-black text-white italic tracking-tight">What Real Users Think</h2>
            </div>

            <div className="rounded-3xl border border-slate-900 bg-slate-900/20 p-4 md:p-8 backdrop-blur-xl">
              <CommentsSection
                contentId={tool.id}
                contentType="tool"
                comments={(comments || []) as any[]}
              />
            </div>
          </div>
        </section>
      </div>
    </>
  )
}
