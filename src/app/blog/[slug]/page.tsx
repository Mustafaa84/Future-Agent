// src/app/blog/[slug]/page.tsx
// REFINED WITH seoConfig + generateArticleSchema + Breadcrumb Schema

export const revalidate = 3600 // ISR: cache for 1 hour — content changes infrequently

import { cardHref } from '@/lib/card-targets'
import type { Metadata } from 'next'
import Link from 'next/link'
import { supabase } from '@/lib/supabase'
import { notFound } from 'next/navigation'
import { seoConfig, seoTemplates } from '@/lib/seo/config'
import { generateArticleSchema, generateBreadcrumbSchema, generateFAQSchema, extractFaqsFromHtml } from '@/lib/seo/schemas'
import EmailOptInSidebar from '@/components/blog/EmailOptInSidebar'
import CommentSection from '@/components/blog/CommentSection'
import CategoryNavigation from '@/components/blog/CategoryNavigation'
import Image from 'next/image'
import React from 'react'
import JsonLd from '@/components/SEO/JsonLd'
import ComparisonPost from '@/components/blog/ComparisonPost'
import RoiCalculator from '@/components/blog/RoiCalculator'
import ContentTable, { parseTables } from '@/components/blog/ContentTable'
import Breadcrumbs from '@/components/SEO/Breadcrumbs'
import ReviewRecord from '@/components/ReviewRecord'
import { articleRecordFor } from '@/lib/review-record'


// Article body typography, shared by every HTML fragment the body is split into.
const proseClass =
  'text-slate-300 leading-relaxed [&>h2]:text-3xl [&>h2]:font-bold [&>h2]:text-white [&>h2]:mt-8 [&>h2]:mb-4 [&>h2]:leading-tight [&>h3]:text-2xl [&>h3]:font-bold [&>h3]:text-white [&>h3]:mt-6 [&>h3]:mb-3 [&>h3]:leading-tight [&>h4]:text-xl [&>h4]:font-semibold [&>h4]:text-white [&>h4]:mt-4 [&>h4]:mb-2 [&>p]:text-lg [&>p]:mb-6 [&>p]:leading-relaxed [&>p]:text-slate-300 [&>ul]:list-disc [&>ul]:list-inside [&>ul]:mb-6 [&>ul]:space-y-2 [&>li]:text-lg [&>li]:text-slate-300 [&>li]:leading-relaxed [&>ol]:list-decimal [&>ol]:list-inside [&>ol]:mb-6 [&>ol]:space-y-2 [&_a]:text-cyan-400 [&_a]:underline [&_a]:font-medium [&_a]:hover:text-cyan-300 [&_a]:transition-colors [&_a]:decoration-cyan-400/50 [&_a]:hover:decoration-cyan-300 [&>strong]:font-bold [&>strong]:text-white [&>em]:italic [&>em]:text-slate-200 [&>blockquote]:border-l-4 [&>blockquote]:border-cyan-500 [&>blockquote]:pl-4 [&>blockquote]:italic [&>blockquote]:my-6 [&>blockquote]:text-slate-300 [&>blockquote]:bg-slate-900/50 [&>blockquote]:py-2 [&>pre]:bg-slate-950 [&>pre]:text-cyan-100 [&>pre]:p-4 [&>pre]:rounded-lg [&>pre]:overflow-auto [&>pre]:mb-6 [&>pre]:border [&>pre]:border-slate-800 [&>code]:font-mono [&>code]:text-sm [&>code]:bg-slate-900 [&>code]:px-2 [&>code]:py-1 [&>code]:rounded [&>code]:text-cyan-300 [&>img]:max-w-full [&>img]:h-auto [&>img]:rounded-lg [&>img]:my-8 [&>img]:shadow-lg [&>hr]:my-8 [&>hr]:border-slate-800 [&>table]:w-full [&>table]:mb-6 [&>table]:border-collapse [&>table]:bg-slate-900/40 [&>table]:rounded-xl [&>table]:overflow-hidden [&>table_thead]:bg-slate-800/80 [&>table_th]:p-4 [&>table_th]:text-xs [&>table_th]:text-left [&>table_th]:font-black [&>table_th]:uppercase [&>table_th]:tracking-widest [&>table_th]:text-slate-400 [&>table_th]:border-b [&>table_th]:border-slate-700 [&>table_td]:p-4 [&>table_td]:text-sm [&>table_td]:text-slate-300 [&>table_td]:border-b [&>table_td]:border-slate-800/50 [&>table_tr:last-child_td]:border-none [&>table_tr:hover]:bg-white/[0.02] [&>table_tr]:transition-colors'

type Params = { slug: string }


export async function generateMetadata({
  params,
}: {
  params: Promise<Params>
}): Promise<Metadata> {
  const { slug } = await params

  const { data: post } = await supabase
    .from('blog_posts')
    .select('*')
    .eq('slug', slug)
    .single()


  if (!post) {
    return { title: 'Post Not Found | Future Agent' }
  }


  // ✅ USE seoTemplates for consistent title/description
  const title = post.meta_title || seoTemplates.blog.titleTemplate(post.title)
  const description = post.meta_description || seoTemplates.blog.descriptionTemplate(post.excerpt)
  const postUrl = `${seoConfig.siteUrl}/blog/${post.slug}`
  let ogImage = post.featured_image || seoConfig.defaultOgImage

  // ✅ FIX: Ensure OG Image is an absolute URL
  if (ogImage && ogImage.startsWith('/')) {
    ogImage = `${seoConfig.siteUrl}${ogImage}`
  }



  return {
    title,
    description,
    keywords: post.tags?.join(', '),
    authors: [{ name: post.author || 'Future Agent' }],
    creator: post.author || 'Future Agent',
    publisher: 'Future Agent',
    alternates: {
      canonical: postUrl,
    },
    openGraph: {
      type: 'article',
      title,
      description,
      url: postUrl,
      siteName: seoConfig.siteName,
      locale: 'en_US',
      images: [
        {
          url: ogImage,
          width: 1200,
          height: 630,
          alt: post.title,
        },
      ],
      publishedTime: post.published_date || post.created_at,
      modifiedTime: post.updated_at,
      authors: [post.author || 'Future Agent'],
      section: post.category,
      tags: post.tags || [],
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: [ogImage],
      creator: seoConfig.twitterHandle,
    },
    robots: {
      index: post.published,
      follow: post.published,
      'max-image-preview': 'large',
      'max-snippet': -1,
    },
  }
}


// dateModified is what the page itself says changed last, not the row's
// updated_at. A save that touches nothing a reader can see - a re-publish, a
// background write - moves the column and leaves the sentence alone, and then
// the page tells Google one date and the reader another. The sentence in the
// body is the record; use it when it is there and fall back to the column.
function modifiedFromContent(content: string | null | undefined, fallback: string) {
  const match = /Last updated ([0-9]{1,2}) ([A-Za-z]+) ([0-9]{4})/.exec(content || '')
  if (!match) return fallback
  const months = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december']
  const month = months.indexOf(match[2].toLowerCase())
  if (month === -1) return fallback
  const iso = `${match[3]}-${String(month + 1).padStart(2, '0')}-${String(Number(match[1])).padStart(2, '0')}`
  return iso
}

export default async function BlogPostPage({
  params,
  searchParams,
}: {
  params: Promise<Params>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const { slug } = await params
  const query = await searchParams


  // Fetch the current post
  const { data: post } = await supabase
    .from('blog_posts')
    .select('*')
    .eq('slug', slug)
    .single()


  // Check if post is published and not scheduled for future
  if (post && post.published && post.published_date) {
    const publishDate = new Date(post.published_date)
    const now = new Date()

    // Allow a small buffer (e.g., 24 hours) to account for timezone differences
    // If the post is scheduled for "today", we want it to show up.
    const oneDay = 24 * 60 * 60 * 1000
    if (publishDate.getTime() - oneDay > now.getTime()) {
      // Post is scheduled for future - treat as not found
      return (
        <div className="min-h-screen bg-gradient-to-b from-slate-950 to-slate-900 pt-1 flex items-center justify-center">
          <div className="text-center">
            <h1 className="text-2xl font-bold text-white mb-2">Post not published yet</h1>
            <p className="text-slate-400 mb-4">This post is scheduled for {publishDate.toLocaleDateString()}</p>
            <Link href="/blog" className="text-cyan-400 hover:text-cyan-300 text-sm">
              Back to blog
            </Link>
          </div>
        </div>
      )
    }
  }


  if (!post) {
    notFound()
  }


  // Fetch related posts with smart algorithm
  const { data: allPublishedPosts } = await supabase
    .from('blog_posts')
    .select('*')
    .eq('published', true)
    .lte('published_date', new Date().toISOString())
    .neq('slug', slug)
    .order('created_at', { ascending: false })


  // Calculate relevance scores
  const scoredPosts = allPublishedPosts?.map(relatedPost => {
    let score = 0

    // +3 points for same category
    if (relatedPost.category === post.category) {
      score += 3
    }

    // +1 point for each shared tag
    const postTags = post.tags || []
    const relatedTags = relatedPost.tags || []
    const sharedTags = postTags.filter((tag: string) => relatedTags.includes(tag))
    score += sharedTags.length

    return { ...relatedPost, relevanceScore: score }
  }) || []


  // Sort by relevance score (highest first), then by date
  const relatedPosts = scoredPosts
    .sort((a, b) => {
      if (b.relevanceScore !== a.relevanceScore) {
        return b.relevanceScore - a.relevanceScore
      }
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    })
    .slice(0, 3)


  // ✅ USE generateArticleSchema from helpers
  const articleSchema = generateArticleSchema({
    title: post.meta_title || post.title,
    description: post.meta_description || post.excerpt,
    url: `${seoConfig.siteUrl}/blog/${post.slug}`,
    image: post.featured_image || seoConfig.defaultOgImage,
    datePublished: post.published_date || post.created_at,
    dateModified: modifiedFromContent(post.content, post.updated_at || post.published_date || post.created_at),
    author: post.author || 'Future Agent Team',
  })


  // ✅ ADD breadcrumbSchema for SEO (kept for schema but removed visual display on mobile)
  const breadcrumbs = [
    { name: 'Home', url: seoConfig.siteUrl },
    { name: 'Blog', url: `${seoConfig.siteUrl}/blog` },
    { name: post.category || 'Category', url: `${seoConfig.siteUrl}/blog/category/${post.category_slug}` },
    { name: post.title, url: `${seoConfig.siteUrl}/blog/${post.slug}` },
  ]
  const breadcrumbSchema = generateBreadcrumbSchema(breadcrumbs)

  // FAQPage schema is derived from the post's own FAQ section in content.
  // Generating it here keeps it in the served HTML; a <script> block inside the
  // body would be stripped by the content sanitizer.
  const postFaqs = post.content ? extractFaqsFromHtml(post.content) : []
  const faqSchema = postFaqs.length > 0 ? generateFAQSchema(postFaqs) : null

  // ItemList for a tool roundup: built from the article's own at-a-glance table,
  // in the order it prints, so adding a row to the table adds it here. Rows are
  // matched to published tools by name or slug; a row that matches nothing is
  // left out rather than guessed at.
  const glanceTable = post.content
    ? parseTables(post.content).find((t) => t.data.header[0]?.trim().toLowerCase() === 'tool')
    : undefined
  let toolListSchema: Record<string, unknown> | null = null
  if (glanceTable) {
    const labels = glanceTable.data.body.map((row) => (row[0] || '').trim()).filter(Boolean)
    if (labels.length > 0) {
      const { data: toolRows } = await supabase
        .from('ai_tools')
        .select('name, slug')
        .eq('published', true)
      const normalise = (v: string) => v.toLowerCase().replace(/[^a-z0-9]+/g, '')
      const slugFor = (label: string) => {
        const key = normalise(label)
        const hit = (toolRows || []).find(
          (t) => normalise(t.slug || '') === key || normalise(t.name || '') === key
        )
        return hit?.slug as string | undefined
      }
      // A tool we review links to its /tools page. One we do not review has no
      // such page, so it takes the vendor link the article itself already uses
      // rather than a path that would 404.
      const vendorUrlFor = (label: string) => {
        const key = normalise(label)
        const links = [...(post.content || '').matchAll(/href="(https?:\/\/[^"]+)"/g)].map((m) => m[1])
        return links.find((u) => {
          try {
            const host = normalise(new URL(u).hostname)
            return host.includes(key) || key.includes(host.split('.')[0])
          } catch {
            return false
          }
        })
      }
      const entries = labels
        .map((label) => {
          const slug = slugFor(label)
          return { label, url: slug ? `${seoConfig.siteUrl}/tools/${slug}` : vendorUrlFor(label) }
        })
        .filter((e): e is { label: string; url: string } => Boolean(e.url))
      if (entries.length > 0) {
        toolListSchema = {
          '@context': 'https://schema.org',
          '@type': 'ItemList',
          name: post.title,
          itemListElement: entries.map((e, i) => ({
            '@type': 'ListItem',
            position: i + 1,
            name: e.label,
            url: e.url,
          })),
        }
      }
    }
  }

  const isComparison = post.category_slug === 'comparisons' ||
    post.category === 'Comparisons' ||
    post.category === 'Comparison' ||
    post.slug.includes('-vs-');

  // The visible date keeps the original publish date and adds the last
  // substantive rewrite next to it. The schema keeps datePublished from
  // published_date and dateModified from updated_at, as before.
  const formatPostDate = (iso: string) =>
    new Date(iso).toLocaleDateString('en-US', {
      month: 'long',
      day: 'numeric',
      year: 'numeric',
      timeZone: 'Africa/Cairo'
    })
  // Prefer the editorial publish date; created_at is only the row insert time
  // and can be hours or weeks away from when the piece is meant to be dated.
  const postDate = post.published_date || post.created_at
  const publishedDate = formatPostDate(postDate)
  const updatedDate = post.updated_at ? formatPostDate(post.updated_at) : ''
  const wasUpdated = Boolean(
    post.updated_at && postDate &&
    new Date(post.updated_at).getTime() - new Date(postDate).getTime() > 24 * 60 * 60 * 1000
  )


  return (
    <>
      {/* ✅ JSON-LD Schemas */}
      <JsonLd data={articleSchema} />
      {toolListSchema && <JsonLd data={toolListSchema} />}
      {faqSchema && <JsonLd data={faqSchema} />}

      <div className="min-h-screen bg-gradient-to-b from-slate-950 to-slate-900 pt-1">
        {/* Header - Breadcrumb removed on mobile, kept on desktop for SEO */}
        <section className="px-4 pt-12 pb-10 border-b border-slate-800">
          <div className="mx-auto max-w-6xl">
            {/* Breadcrumb Navigation - Desktop Only */}
            <Breadcrumbs items={breadcrumbs.slice(1)} /> {/* Slice 1 because Breadcrumbs component adds Home */}


            <Link
              href={`/blog/category/${post.category_slug}`}
              className="inline-block px-3 py-1 rounded-full bg-cyan-500/10 text-cyan-300 text-xs font-semibold mb-3 hover:bg-cyan-500/20 transition-colors"
            >
              {post.category}
            </Link>


            <h1 className="text-3xl md:text-4xl font-bold text-white mb-3">
              {post.title}
            </h1>

            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-400 mb-4">
              <span className="whitespace-nowrap">{publishedDate}</span>
              {wasUpdated && (
                <>
                  <span className="hidden sm:inline">•</span>
                  <span className="whitespace-nowrap">Updated {updatedDate}</span>
                </>
              )}
              <span className="hidden sm:inline">•</span>
              <span className="whitespace-nowrap">{post.reading_time || 5} min read</span>
            </div>

            {/* Share buttons */}
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <span className="text-slate-400">Share:</span>
              <a
                href={`https://twitter.com/intent/tweet?text=${encodeURIComponent(post.title)}&url=${encodeURIComponent(`${seoConfig.siteUrl}/blog/${post.slug}`)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3 py-1.5 rounded-full bg-slate-900 border border-slate-700 text-slate-200 hover:border-cyan-500 hover:text-cyan-300 transition-colors"
              >
                Twitter / X
              </a>
              <a
                href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(`${seoConfig.siteUrl}/blog/${post.slug}`)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3 py-1.5 rounded-full bg-slate-900 border border-slate-700 text-slate-200 hover:border-cyan-500 hover:text-cyan-300 transition-colors"
              >
                Facebook
              </a>
              <a
                href={`https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(`${seoConfig.siteUrl}/blog/${post.slug}`)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3 py-1.5 rounded-full bg-slate-900 border border-slate-700 text-slate-200 hover:border-cyan-500 hover:text-cyan-300 transition-colors"
              >
                LinkedIn
              </a>
            </div>
          </div >
        </section >


        {/* Body + Sidebar */}
        < section className={isComparison ? "px-4 py-12" : "px-4 py-10"} >
          <div className={isComparison
            ? "mx-auto max-w-5xl"
            : "mx-auto max-w-6xl grid gap-8 lg:grid-cols-[minmax(0,2fr)_minmax(0,1.1fr)]"
          }>
            {/* Main content + Author box */}
            <div className={`space-y-8 ${isComparison ? 'w-full' : 'min-w-0'}`}>
              {/* Featured Image */}
              {post.featured_image && (
                <div className="w-full mb-8 overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/20 shadow-2xl transition-all duration-500 hover:shadow-cyan-500/10 max-w-full">
                  <Image
                    src={post.featured_image}
                    alt={post.title}
                    width={1200}
                    height={675}
                    priority
                    sizes="(max-width: 768px) 100vw, (max-width: 1200px) 66vw, 1200px"
                    style={{
                      width: '100%',
                      height: 'auto',
                      maxHeight: '600px',
                      objectFit: 'cover',
                    }}
                    className="transform transition-transform duration-700 hover:scale-105"
                  />
                </div>
              )}


              {/* Article content - HTML MODE with professional styling */}
              <article className="text-slate-200 break-words overflow-hidden">
                {isComparison && post.content.includes('id="comparison-data"') ? (
                  await (async () => {
                    try {
                      const jsonMatch = post.content.match(/<script type="application\/json" id="comparison-data">([\s\S]*?)<\/script>/);
                      if (jsonMatch && jsonMatch[1]) {
                        const data = JSON.parse(jsonMatch[1]);

                        // ✅ LIVE RE-HYDRATION: Fetch latest logo/rating for these tools
                        const toolIdentifiers = [];
                        if (data.toolA.slug) toolIdentifiers.push({ type: 'slug', val: data.toolA.slug });
                        else toolIdentifiers.push({ type: 'name', val: data.toolA.name });

                        if (data.toolB.slug) toolIdentifiers.push({ type: 'slug', val: data.toolB.slug });
                        else toolIdentifiers.push({ type: 'name', val: data.toolB.name });

                        const slugs = toolIdentifiers.filter(i => i.type === 'slug').map(i => i.val);
                        const names = toolIdentifiers.filter(i => i.type === 'name').map(i => i.val);

                        const hasFilter = slugs.length > 0 || names.length > 0;

                        if (hasFilter) {
                          const { data: latestTools } = await supabase
                            .from('ai_tools')
                            .select('id, name, slug, logo, website_url')
                            .or(`slug.in.(${slugs.join(',')}),name.in.(${names.map(n => `"${n}"`).join(',')})`);

                          if (latestTools && latestTools.length > 0) {
                            const findTool = (slug: string | undefined, name: string) => latestTools.find(t => (slug && t.slug === slug) || t.name === name);

                            const hydrateTool = async (toolObj: any) => {
                              const liveTool = findTool(toolObj.slug, toolObj.name);
                              if (liveTool) {
                                toolObj.logo = liveTool.logo || toolObj.logo;

                                // Fetch relations
                                const [pros, cons, pricing, integrations, affiliateLink] = await Promise.all([
                                  supabase.from('tool_pros').select('text').eq('tool_id', liveTool.id).order('sort_order', { ascending: true }),
                                  supabase.from('tool_cons').select('text').eq('tool_id', liveTool.id).order('sort_order', { ascending: true }),
                                  supabase.from('tool_pricing_plans').select('price_label, price, period').eq('tool_id', liveTool.id).order('is_popular', { ascending: false }).limit(1).maybeSingle(),
                                  supabase.from('tool_integrations').select('integration_name').eq('tool_id', liveTool.id).order('sort_order', { ascending: true }),
                                  supabase.from('affiliate_links').select('slug').eq('tool_id', liveTool.id).maybeSingle()
                                ]);

                                // CTA Logic: Affiliate Link > Website URL > Original Content
                                toolObj.cta = affiliateLink.data?.slug
                                  ? `/go/${affiliateLink.data.slug}`
                                  : (liveTool.website_url || toolObj.cta);

                                if (pros.data?.length) toolObj.pros = pros.data.map(p => p.text);
                                if (cons.data?.length) toolObj.cons = cons.data.map(c => c.text);
                                if (pricing.data) {
                                  toolObj.pricing = pricing.data.price_label || (pricing.data.price ? `$${pricing.data.price}/${pricing.data.period}` : toolObj.pricing);
                                }
                                if (integrations.data?.length) toolObj.integrations = integrations.data.map(i => i.integration_name);
                              }
                            };

                            await Promise.all([
                              hydrateTool(data.toolA),
                              hydrateTool(data.toolB)
                            ]);
                          }
                        }

                        return <ComparisonPost {...data} />;
                      }
                    } catch (e) {
                      console.error("Failed to parse comparison data", e);
                    }
                    return null;
                  })()
                ) : null}

                {post.content
                  ? (() => {
                      const stripped = isComparison
                        ? post.content.replace(/<script type="application\/json" id="comparison-data">([\s\S]*?)<\/script>/, '')
                        : post.content

                      // Any post may carry a table inside the article HTML. At 390px a
                      // multi-column table is wider than the column and gets clipped by
                      // the article's overflow:hidden, so tables are parsed out and
                      // rendered by a component that stacks into labelled cards on a phone.
                      const renderFragment = (html: string, keyPrefix: string): React.ReactNode => {
                        const tables = parseTables(html)
                        if (!tables.length) {
                          return (
                            <div
                              key={keyPrefix}
                              dangerouslySetInnerHTML={{ __html: html }}
                              className={proseClass}
                            />
                          )
                        }
                        // A table the parser cannot turn into cards still must not be
                        // clipped: it goes into a horizontal scroll container, which a
                        // reader can see is scrollable because the scrollbar is visible.
                        const parsedRaw = new Set(tables.map((t) => t.raw))
                        const wrapLooseTables = (fragment: string) =>
                          fragment.replace(/<table[\s\S]*?<\/table>/gi, (m) =>
                            parsedRaw.has(m) ? m : `<div class="table-scroll table-fallback">${m}</div>`
                          )

                        const parts: React.ReactNode[] = []
                        let cursor = 0
                        tables.forEach((table, i) => {
                          const at = html.indexOf(table.raw, cursor)
                          if (at < 0) return
                          const before = html.slice(cursor, at)
                          if (before.trim()) {
                            parts.push(
                              <div
                                key={`${keyPrefix}-before-${i}`}
                                dangerouslySetInnerHTML={{ __html: wrapLooseTables(before) }}
                                className={proseClass}
                              />
                            )
                          }
                          parts.push(<ContentTable key={`${keyPrefix}-table-${i}`} header={table.data.header} body={table.data.body} />)
                          cursor = at + table.raw.length
                        })
                        const rest = html.slice(cursor)
                        if (rest.trim()) {
                          parts.push(
                            <div
                              key={`${keyPrefix}-tail`}
                              dangerouslySetInnerHTML={{ __html: wrapLooseTables(rest) }}
                              className={proseClass}
                            />
                          )
                        }
                        return <React.Fragment key={keyPrefix}>{parts}</React.Fragment>
                      }

                      // The ROI calculator is a server component placed by a marker in
                      // the stored HTML, so the article keeps its single H1 and the
                      // section order the copy specifies.
                      const MARK = '<!--roi-calculator-->'
                      if (stripped.includes(MARK)) {
                        const [head, tail] = stripped.split(MARK)
                        return (
                          <>
                            {head.trim() ? renderFragment(head, 'head') : null}
                            <RoiCalculator search={query} />
                            {tail.trim() ? renderFragment(tail, 'tail') : null}
                          </>
                        )
                      }

                      return renderFragment(stripped, 'body')
                    })()
                  : (
                  <p className="text-slate-400 italic">Content not available yet.</p>
                )}
              </article>

              {/* The record of what was checked, computed from the two data
                  files rather than typed. It prints nothing for an article with
                  no record, so a gap stays a gap instead of reading as a zero. */}
              <ReviewRecord record={articleRecordFor(post.slug)} className="mt-8" />

              {/* Tags */}
              {post.tags && post.tags.length > 0 && (
                <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-6">
                  <h3 className="text-sm font-semibold text-slate-400 mb-3">Tags</h3>
                  <div className="flex flex-wrap gap-2">
                    {post.tags.map((tag: string, index: number) => (
                      <span
                        key={index}
                        className="px-4 py-2 rounded-lg bg-slate-800 border border-slate-700 text-slate-300 text-sm hover:border-cyan-500/50 transition-colors"
                      >
                        #{tag}
                      </span>
                    ))}
                  </div>
                </div>
              )}


              {/* Author box */}
              <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-6">
                <div className="flex items-start gap-4">
                  <div className="w-14 h-14 bg-gradient-to-br from-cyan-500 to-indigo-500 rounded-2xl flex items-center justify-center text-2xl font-semibold flex-shrink-0">
                    FA
                  </div>
                  <div className="flex-1 min-w-0">
                    <h3 className="text-lg font-semibold text-white mb-1">{post.author || 'Future Agent'}</h3>
                    <p className="text-sm text-slate-400 mb-2">
                      AI tools researcher & digital entrepreneur. Building workflows that save time
                      and scale businesses.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Sidebar */}
            {!isComparison && (
              <aside className="space-y-6 lg:sticky lg:top-24 lg:h-fit">
                <EmailOptInSidebar />
                <CategoryNavigation />
              </aside>
            )}
          </div>
        </section >


        {/* Related posts */}
        < section className="px-4 py-10 bg-slate-950/50" >
          <div className="mx-auto max-w-6xl">
            <h2 className="text-2xl font-bold text-white mb-6 text-center">
              Related articles
            </h2>
            {relatedPosts && relatedPosts.length > 0 ? (
              <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
                {relatedPosts.map((relatedPost: (typeof scoredPosts)[number]) => {
                  const postTags = post.tags || []
                  const relatedTags = relatedPost.tags || []
                  const sharedTags = postTags.filter((tag: string) => relatedTags.includes(tag))
                  const sameCategory = relatedPost.category === post.category


                  return (
                    <Link
                      key={relatedPost.slug}
                      href={cardHref(relatedPost)}
                      className="group bg-slate-900/60 border border-slate-800 hover:border-cyan-500/50 rounded-xl p-6 transition-all hover:scale-[1.02]"
                    >
                      <div className="flex items-center gap-2 mb-2">
                        <span className="text-xs font-semibold text-cyan-400 uppercase tracking-wide">
                          {relatedPost.category}
                        </span>
                        {sameCategory && (
                          <span className="text-xs bg-cyan-900/30 text-cyan-400 px-2 py-0.5 rounded">
                            Same topic
                          </span>
                        )}
                      </div>


                      <h3 className="text-lg font-semibold text-white group-hover:text-cyan-400 mb-2 transition-colors line-clamp-2">
                        {relatedPost.title}
                      </h3>


                      <p className="text-sm text-slate-400 line-clamp-2 mb-3">
                        {relatedPost.excerpt}
                      </p>


                      {sharedTags.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 mt-3 pt-3 border-t border-slate-800">
                          <span className="text-xs text-slate-500">Related:</span>
                          {sharedTags.slice(0, 2).map((tag: string) => (
                            <span
                              key={tag}
                              className="text-xs bg-slate-800 text-slate-400 px-2 py-0.5 rounded"
                            >
                              #{tag}
                            </span>
                          ))}
                        </div>
                      )}
                    </Link>
                  )
                })}
              </div>
            ) : (
              <div className="text-center py-12">
                <p className="text-slate-400 text-lg">
                  More articles in this category coming soon.
                </p>
              </div>
            )}
          </div>
        </section >


        {/* COMMENT SECTION */}
        < CommentSection postId={post.id} />
      </div >
    </>
  )
}