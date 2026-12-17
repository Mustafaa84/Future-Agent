import { Metadata } from 'next'
import { cache } from 'react'
import { notFound } from 'next/navigation'
import Link from 'next/link'
import ToolAvatar from '@/components/ToolAvatar'
import { getTagBySlug, getTagFromDb } from '@/lib/tags'
import { toolTagSlugs } from '@/lib/tool-tags'
import { supabase } from '@/lib/supabase'

interface Tool {
  id: string
  name: string
  slug: string
  tagline: string | null
  rating: number | null
  logo: string | null
  description: string | null
  category: string | null
  tags: string | string[] | null
}

interface TagMetadataParams {
  params: Promise<{ slug: string }>
}

// Metadata and the page must agree on what exists. They used to disagree: the
// page 404s a tag with no published tool behind it, while the metadata still
// served "<Tag> AI Tools | Future Agent", so a crawler was told a page exists
// that a reader gets a 404 for. One cached loader answers both.
const loadTag = cache(async (slug: string) => {
  const tag = (await getTagFromDb(slug)) ?? getTagBySlug(slug)
  if (!tag) return { tag: null, tools: [] as Tool[] }

  const { data, error } = await supabase
    .from('ai_tools')
    .select('id, name, slug, tagline, rating, logo, description, category, tags')
    .eq('published', true)
    .order('published_date', { ascending: false })
    .order('name', { ascending: true })

  if (error) {
    throw new Error(`Could not load tools for tag ${slug}: ${error.message}`)
  }

  const tools = ((data ?? []) as Tool[]).filter(tool => toolTagSlugs(tool.tags).includes(slug))
  return { tag, tools }
})

// Generate metadata for SEO
export async function generateMetadata({
  params,
}: TagMetadataParams): Promise<Metadata> {
  const { slug } = await params
  const { tag, tools } = await loadTag(slug)

  if (!tag || tools.length === 0) {
    return {
      title: 'Tag Not Found | Future Agent',
      robots: { index: false, follow: false },
    }
  }

  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://futureagent.net'

  return {
    title: `${tag.name} AI Tools | Future Agent`,
    description: `${tag.description}. Browse our curated collection of ${tag.name.toLowerCase()} AI tools and find the perfect solution for your needs.`,
    alternates: {
      canonical: `${siteUrl}/tag/${slug}`,
    },
    openGraph: {
      title: `${tag.name} AI Tools`,
      description: tag.description,
      url: `${siteUrl}/tag/${slug}`,
      siteName: 'Future Agent',
      images: [{ url: `${siteUrl}/og-image.jpg`, width: 1200, height: 630, alt: `${tag.name} AI tools on Future Agent` }],
      type: 'website',
    },
  }
}

export default async function TagPage({
  params,
}: TagMetadataParams) {
  const { slug } = await params
  const { tag, tools: filteredTools } = await loadTag(slug)

  if (!tag) {
    notFound()
  }

  // A tag with no published tool behind it is not a page: nine of them served a
  // 200 saying "No tools found", which a crawler indexes as thin content. They
  // 404 like an unknown tag, and come back the moment a tool carries the tag.
  if (filteredTools.length === 0) {
    notFound()
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-950 to-slate-900">
      {/* Hero Section */}
      <section className="px-4 pt-12 pb-16 border-b border-slate-800">
        <div className="mx-auto max-w-5xl">
          {/* Breadcrumb */}
          <div className="flex items-center gap-2 text-sm text-slate-400 mb-6">
            <Link href="/" className="hover:text-cyan-400 transition">
              Home
            </Link>
            <span>/</span>
            <Link href="/tools" className="hover:text-cyan-400 transition">
              Tools
            </Link>
            <span>/</span>
            <span className="text-white">{tag.name}</span>
          </div>

          {/* Tag Header */}
          <div className="text-center">
            <div className="inline-flex items-center gap-3 mb-4">
              {tag.icon && <span className="text-5xl">{tag.icon}</span>}
              <h1 className="text-4xl md:text-5xl font-bold text-white">
                {tag.name} AI Tools
              </h1>
            </div>
            <p className="text-lg text-slate-300 max-w-2xl mx-auto mb-6">
              {tag.description}
            </p>
            <div className="flex items-center justify-center gap-2 text-sm text-slate-400">
              <span>
                {filteredTools.length}{' '}
                {filteredTools.length === 1 ? 'tool' : 'tools'} found
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Tools Grid */}
      <section className="px-4 py-16">
        <div className="mx-auto max-w-6xl">
          {filteredTools.length === 0 ? (
            <div className="text-center py-16">
              <p className="text-slate-400 text-lg">
                No tools found with this tag yet.
              </p>
              <Link
                href="/tools"
                className="inline-block mt-6 px-6 py-3 bg-cyan-500 hover:bg-cyan-400 text-white font-semibold rounded-lg transition"
              >
                Browse All Tools
              </Link>
            </div>
          ) : (
            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
              {filteredTools.map((tool) => (
                <Link
                  key={tool.slug}
                  href={`/tools/${tool.slug}`}
                  className="bg-slate-900/60 border border-slate-800 hover:border-cyan-500/50 rounded-xl p-6 transition group"
                >
                  <div className="flex items-center gap-3 mb-4">
                    <div className="w-12 h-12 rounded-lg flex items-center justify-center overflow-hidden flex-shrink-0">
                      <ToolAvatar
                        slug={tool.slug}
                        name={tool.name}
                        logo={tool.logo}
                        className="w-full h-full"
                        fallbackClassName="bg-gradient-to-br from-purple-600 to-purple-800 text-white font-bold text-xl"
                      />
                    </div>
                    <div className="flex-1">
                      <h3 className="text-lg font-bold text-white group-hover:text-cyan-400 transition">
                        {tool.name}
                      </h3>
                    </div>
                  </div>
                  <p className="text-sm text-slate-400 mb-3 line-clamp-2">
                    {tool.tagline || tool.description}
                  </p>
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-purple-300">
                      {tool.category}
                    </span>
                    <span className="text-xs text-cyan-400 font-semibold">
                      Learn More →
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* CTA Section */}
      <section className="px-4 py-16 bg-slate-950/50">
        <div className="mx-auto max-w-3xl text-center">
          <h2 className="text-3xl font-bold text-white mb-4">
            Can&apos;t find what you&apos;re looking for?
          </h2>
          <p className="text-slate-300 mb-8">
            Take our quick quiz to get personalized AI tool recommendations
            based on your needs.
          </p>
          <Link
            href="/quiz"
            className="inline-block px-8 py-4 bg-gradient-to-r from-cyan-500 to-indigo-500 hover:from-cyan-400 hover:to-indigo-400 text-white font-semibold rounded-lg transition text-lg"
          >
            Take the AI Tool Finder Quiz →
          </Link>
        </div>
      </section>
    </div>
  )
}
