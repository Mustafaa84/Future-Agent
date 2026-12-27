import { supabase } from '@/lib/supabase'

export const dynamic = 'force-dynamic'
import { Metadata } from 'next'
import Link from 'next/link'
import Image from 'next/image'
import { notFound } from 'next/navigation'
import BlogCard from '@/components/blog/BlogCard'
import { categoriesWithPublishedPosts, categoryHasPublishedPosts } from '@/lib/category-visibility'

interface BlogCategoryPageProps {
    params: Promise<{ slug: string }>
}

interface BlogPost {
    id: string
    slug: string
    title: string
    excerpt: string | null
    featured_image: string | null
    category: string | null
    category_slug: string | null
    published_date: string | null
    reading_time: number | null
    content: string | null
    tags: string[]
}

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://futureagent.net'

export async function generateMetadata({ params }: BlogCategoryPageProps): Promise<Metadata> {
    const { slug } = await params
    const { data: category } = await supabase
        .from('categories')
        .select('name, meta_title, meta_description')
        .eq('slug', slug)
        .single()

    if (!category) return { title: 'Blog Category' }

    // The tools category and the blog category share a row in `categories`, so
    // using its meta_title and meta_description made the two pages compete for
    // the same query with the same words. The blog side says what it is: the
    // articles, not the tool grid.
    return {
        title: `${category.name} articles and guides | Future Agent Blog`,
        description: `Every ${category.name} article on Future Agent: reviews, comparisons and how-tos, with the figures read from each vendor's own pages and dated on the page.`,
        alternates: {
            canonical: `${siteUrl}/blog/category/${slug}`,
        },
        openGraph: {
            title: category.meta_title || `${category.name} | Future Agent`,
            description: category.meta_description || `${category.name} on Future Agent.`,
            url: `${siteUrl}/blog/category/${slug}`,
            siteName: 'Future Agent',
            images: [{ url: `${siteUrl}/og-image.jpg`, width: 1200, height: 630, alt: 'Guides by category' }],
            locale: 'en_US',
            type: 'website',
        },
    }
}

export default async function BlogCategoryPage({ params }: BlogCategoryPageProps) {
    const { slug } = await params

    // 1. Fetch Category
    const { data: category } = await supabase
        .from('categories')
        .select('*')
        .eq('slug', slug)
        .single()

    if (!category) notFound()

    // 2. Fetch Blog Posts for this category. The same date gate the listing
    // uses, so a category is never empty here but full on /blog.
    const { data: posts } = await supabase
        .from('blog_posts')
        .select('*')
        .eq('published', true)
        .eq('category_slug', slug)
        .lte('published_date', new Date().toISOString())
        .order('published_date', { ascending: false })
        .limit(100)

    // 3. Fetch all categories for the filter bar
    const { data: allCats } = await supabase
        .from('categories')
        .select('name, slug, icon')
        .order('name', { ascending: true })

    // 4. Which categories actually hold a live published post
    const { data: livePostCategories } = await supabase
        .from('blog_posts')
        .select('category, category_slug')
        .eq('published', true)
        .lte('published_date', new Date().toISOString())

    // A category with no live published post is not a blog category yet: it
    // 404s like an unknown slug instead of serving a blank page, exactly as the
    // directory's categories do. It returns by itself when a post is published
    // into it.
    if (!categoryHasPublishedPosts({ slug: category.slug, name: category.name }, livePostCategories || [])) {
        notFound()
    }

    const visibleCategories = categoriesWithPublishedPosts(
        (allCats || []) as { name: string; slug: string; icon?: string | null }[],
        livePostCategories || []
    )

    const postsWithReadingTime = (posts as BlogPost[])
        ?.map((post) => ({
            ...post,
            reading_time:
                post.reading_time ||
                Math.max(3, Math.round((post.content?.length || 0) / 1200) || 5),
        })) || []

    // Icon mapper for emojis
    const getIcon = (iconName: string | null) => {
        const icons: Record<string, string> = {
            'Megaphone': '📣',
            'Code2': '💻',
            'PenTool': '✍️',
            'Zap': '⚡',
            'Search': '🔍',
            'Video': '🎥',
            'Image': '🖼️',
            'MessageSquare': '💬',
            // The two categories added after this map was written: without them a
            // row that has an icon shows a plain folder next to categories that do not.
            'Bot': '🤖',
            'Swap': '🔀'
        }
        return iconName ? (icons[iconName] || '📁') : '📁'
    }

    return (
        <div className="min-h-screen bg-gradient-to-b from-slate-950 via-slate-900 to-slate-950">
            <div className="max-w-7xl mx-auto px-4 py-16">
                {/* HEADER */}
                <div className="text-center mb-12">
                    <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-cyan-500/10 border border-cyan-500/20 text-cyan-400 text-[10px] font-black uppercase tracking-[0.2em] mb-4">
                        {category.name} INSIGHTS
                    </div>
                    <h1 className="text-5xl font-bold text-slate-100 mb-4">
                        {category.name} Blog
                    </h1>
                    <p className="text-xl text-slate-400 max-w-2xl mx-auto">
                        {category.description || `The latest guides, reviews, and tutorials specifically for ${category.name}.`}
                    </p>
                </div>

                {/* CATEGORY FILTERS */}
                <div className="mb-8">
                    <h3 className="text-sm font-semibold text-slate-400 mb-3 uppercase tracking-tighter">
                        📁 Explore Topics
                    </h3>
                    <div className="flex flex-wrap gap-2">
                        <Link
                            href="/blog"
                            className="px-4 py-2 rounded-lg text-sm font-medium transition-all bg-slate-800 text-slate-300 hover:bg-slate-700"
                        >
                            All Posts
                        </Link>
                        {visibleCategories.map((cat) => (
                            <Link
                                key={cat.slug}
                                href={`/blog/category/${cat.slug}`}
                                className={`px-4 py-2 rounded-lg text-sm font-medium transition-all flex items-center gap-2 ${slug === cat.slug
                                    ? 'bg-cyan-500 text-white shadow-lg shadow-cyan-500/20'
                                    : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                                    }`}
                            >
                                <span>{getIcon((cat as any).icon)}</span>
                                {cat.name}
                            </Link>
                        ))}
                    </div>
                </div>

                {/* POSTS GRID */}
                {postsWithReadingTime.length === 0 ? (
                    <div className="text-center py-24 rounded-2xl border border-white/5 bg-white/[0.02]">
                        <p className="text-slate-400 text-lg">
                            No posts found in {category.name} yet.
                        </p>
                        <Link
                            href="/blog"
                            className="inline-block mt-4 text-cyan-400 hover:text-cyan-300 underline underline-offset-4"
                        >
                            View all insights
                        </Link>
                    </div>
                ) : (
                    <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-8">
                        {postsWithReadingTime.map((post) => (
                            <BlogCard key={post.id} post={post} />
                        ))}
                    </div>
                )}
            </div>
        </div>
    )
}
