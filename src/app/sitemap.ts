import { MetadataRoute } from 'next'
import { supabase } from '@/lib/supabase'
import { tags as knownTags } from '@/lib/tags'
import { categoriesWithPublishedPosts, categoriesWithPublishedTools } from '@/lib/category-visibility'
import { REDIRECTED_POST_SLUGS } from '@/lib/redirected-posts'
import { listMonths } from '@/lib/price-index'

// A page's lastmod is the later of its review date and its row update: the row
// update can be older than the date the page was actually reviewed, which left
// fifteen tool pages claiming March while their reviews were dated December.
const latest = (...dates: (string | null | undefined)[]) => {
  const times = dates
    .filter((d): d is string => Boolean(d))
    .map((d) => new Date(d).getTime())
    .filter((t) => Number.isFinite(t))
  return times.length ? new Date(Math.max(...times)) : new Date()
}

// Regenerate hourly instead of freezing the file at build time.
// Five minutes, not an hour: a page edited straight in the database (rather
// than through the admin, which revalidates this route) otherwise shows a
// lastmod that lags the edit, telling a crawler the page has not changed.
export const revalidate = 300


export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://futureagent.net'

  // Fetch LIVE published tools
  const { data: tools } = await supabase
    .from('ai_tools')
    .select('slug, updated_at, published_date, category, tags')
    .eq('published', true)

  // ✅ NEW: Fetch LIVE published blog posts (Task 1 indexes make this fast!)
  const { data: posts } = await supabase
    .from('blog_posts')
    .select('slug, updated_at, published_date, category, category_slug')
    .eq('published', true)
    .lte('published_date', new Date().toISOString())  // Only live posts
    .order('published_date', { ascending: false })

  // Static pages
  const staticPages = [
    {
      url: siteUrl,
      lastModified: new Date(),
      changeFrequency: 'daily' as const,
      priority: 1,
    },
    {
      url: `${siteUrl}/about`,
      lastModified: new Date(),
      changeFrequency: 'monthly' as const,
      priority: 0.6,
    },
    {
      url: `${siteUrl}/how-we-review`,
      lastModified: new Date(),
      changeFrequency: 'monthly' as const,
      priority: 0.5,
    },
    {
      url: `${siteUrl}/how-we-check`,
      lastModified: new Date(),
      changeFrequency: 'monthly' as const,
      priority: 0.5,
    },
    {
      url: `${siteUrl}/invoice-automation`,
      lastModified: new Date(),
      changeFrequency: 'monthly' as const,
      priority: 0.6,
    },
    {
      url: `${siteUrl}/tools`,
      lastModified: new Date(),
      changeFrequency: 'daily' as const,
      priority: 0.9,
    },
    {
      url: `${siteUrl}/blog`,
      lastModified: new Date(),
      changeFrequency: 'daily' as const,
      priority: 0.8,
    },
    {
      url: `${siteUrl}/quiz`,
      lastModified: new Date(),
      changeFrequency: 'weekly' as const,
      priority: 0.7,
    },
    {
      url: `${siteUrl}/contact`,
      lastModified: new Date(),
      changeFrequency: 'monthly' as const,
      priority: 0.5,
    },
    {
      url: `${siteUrl}/privacy`,
      lastModified: new Date(),
      changeFrequency: 'monthly' as const,
      priority: 0.3,
    },
    {
      url: `${siteUrl}/terms`,
      lastModified: new Date(),
      changeFrequency: 'monthly' as const,
      priority: 0.3,
    },
    {
      url: `${siteUrl}/affiliate-disclaimer`,
      lastModified: new Date(),
      changeFrequency: 'monthly' as const,
      priority: 0.3,
    },
    {
      // Static route: a lead-capture page, no slug row behind it.
      url: `${siteUrl}/free/n8n-daily-watch`,
      lastModified: new Date(),
      changeFrequency: 'monthly' as const,
      priority: 0.7,
    },
    {
      // Static route, not a database tool page: no slug row behind it.
      url: `${siteUrl}/tools/automation-cost-calculator`,
      lastModified: new Date(),
      changeFrequency: 'monthly' as const,
      priority: 0.7,
    },
  ]

  // Dynamic tool pages
  const toolPages = tools?.map((tool) => ({
    url: `${siteUrl}/tools/${tool.slug}`,
    lastModified: latest(tool.published_date, tool.updated_at),
    changeFrequency: 'weekly' as const,
    priority: 0.8,
  })) || []

  // ✅ NEW: Dynamic blog post pages (SEO boost!)
  const blogPages = posts?.filter((post) => !REDIRECTED_POST_SLUGS.has(post.slug)).map((post) => ({
    url: `${siteUrl}/blog/${post.slug}`,
    lastModified: latest(post.updated_at, post.published_date),
    changeFrequency: 'weekly' as const,
    priority: 0.7,
  })) || []

  const { data: categories } = await supabase
    .from('categories')
    .select('slug, name, created_at')

  // ✅ NEW: Dynamic directory-specific category pages (SEO Depth!)
  // Only categories that hold a published tool: the rest 404 by design, and a
  // sitemap must not point at pages that do not exist.
  const publicToolCategories = categoriesWithPublishedTools(
    (categories ?? []) as { slug: string; name: string; created_at?: string }[],
    tools ?? []
  )

  const toolCategoryPages = publicToolCategories.map((cat) => ({
    url: `${siteUrl}/tools/category/${cat.slug}`,
    lastModified: new Date(cat.created_at || new Date()),
    changeFrequency: 'weekly' as const,
    priority: 0.8,
  }))

  // Same rule for the blog: only categories that hold a live published post,
  // because the empty ones 404.
  const publicBlogCategories = categoriesWithPublishedPosts(
    (categories ?? []) as { slug: string; name: string; created_at?: string }[],
    posts ?? []
  )

  const blogCategoryPages = publicBlogCategories.map((cat) => ({
    url: `${siteUrl}/blog/category/${cat.slug}`,
    lastModified: new Date(cat.created_at || new Date()),
    changeFrequency: 'weekly' as const,
    priority: 0.8,
  }))

  // ✅ NEW: Dynamic tag pages
  const { data: tags } = await supabase
    .from('tags')
    .select('slug')

  // /tag/[slug] resolves slugs against the static map in src/lib/tags.ts and
  // 404s for anything else, so only emit the tags that map can resolve.
  // A tag page with no published tool is an empty grid; nine of them were in
  // the sitemap. Only emit tags that at least one published tool carries.
  const toolsByTag = new Set(
    (tools ?? []).flatMap((tool) => {
      const raw = (tool as { tags?: unknown }).tags
      if (Array.isArray(raw)) return raw as string[]
      if (typeof raw === 'string') {
        try {
          const parsed = JSON.parse(raw)
          return Array.isArray(parsed) ? (parsed as string[]) : []
        } catch {
          return []
        }
      }
      return []
    })
  )
  const tagPages = (tags ?? [])
    .filter((tag) => Boolean(knownTags[tag.slug]) && toolsByTag.has(tag.slug))
    .map((tag) => ({
      url: `${siteUrl}/tag/${tag.slug}`,
      lastModified: new Date(),
      changeFrequency: 'weekly' as const,
      priority: 0.6,
    }))

  // The pricing index: the hub and one page per frozen month. A month's lastmod
  // is its own as-of date, because a frozen entry never changes after that.
  const priceMonths = listMonths()
  const priceIndexPages = [
    {
      url: `${siteUrl}/ai-tool-pricing-index`,
      lastModified: priceMonths[0] ? new Date(`${priceMonths[0].asOf}T00:00:00Z`) : new Date(),
      changeFrequency: 'monthly' as const,
      priority: 0.8,
    },
    ...priceMonths.map((m) => ({
      url: `${siteUrl}/ai-tool-pricing-index/${m.month}`,
      lastModified: new Date(`${m.asOf}T00:00:00Z`),
      changeFrequency: 'yearly' as const,
      priority: 0.7,
    })),
  ]

  return [
    ...staticPages,
    ...toolPages,
    ...blogPages,
    ...toolCategoryPages,
    ...blogCategoryPages,
    ...tagPages,
    ...priceIndexPages
  ]
}
