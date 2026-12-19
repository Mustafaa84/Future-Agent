import { supabase } from '@/lib/supabase'
import { notFound } from 'next/navigation'

export const dynamic = 'force-dynamic'
import ToolsClient from '../../ToolsClient'
import { categoriesWithPublishedTools, categoryHasPublishedTools } from '@/lib/category-visibility'
import { Metadata } from 'next'

interface ToolsCategoryPageProps {
    params: Promise<{ slug: string }>
}

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://futureagent.net'

export async function generateMetadata({ params }: ToolsCategoryPageProps): Promise<Metadata> {
    const { slug } = await params
    const { data: category } = await supabase
        .from('categories')
        .select('name, meta_title, meta_description')
        .eq('slug', slug)
        .single()

    if (!category) {
        return { title: 'Category Not Found | Future Agent', robots: { index: false, follow: false } }
    }

    // Same rule as the page body: a category with no published tool 404s. The
    // metadata used to name the category anyway, so a crawler was told a page
    // exists that a reader gets a 404 for.
    const { data: published } = await supabase
        .from('ai_tools')
        .select('category')
        .eq('published', true)

    const holdsATool = (published ?? []).some((row) => {
        const value = (row.category || '').trim()
        return value === category.name || value === slug
    })

    if (!holdsATool) {
        return { title: 'Category Not Found | Future Agent', robots: { index: false, follow: false } }
    }

    return {
        title: category.meta_title || `Best ${category.name} AI Tools - Ranked & Reviewed | Future Agent`,
        description: category.meta_description || `Compare ${category.name} AI tools on pricing, plan limits and what each one does, from desk research against the vendor's own pages.`,
        alternates: {
            canonical: `${siteUrl}/tools/category/${slug}`,
        },
        openGraph: {
            title: category.meta_title || `${category.name} | Future Agent`,
            description: category.meta_description || `${category.name} on Future Agent.`,
            url: `${siteUrl}/tools/category/${slug}`,
            siteName: 'Future Agent',
            images: [{ url: `${siteUrl}/og-image.jpg`, width: 1200, height: 630, alt: 'Tools by category' }],
            locale: 'en_US',
            type: 'website',
        },
    }
}

async function getTools() {
    // `published` is the gate. Filtering on published_date <= now here hid
    // future-dated tools (and every tool with no date at all) from the category
    // pages; a bad date must not remove a live tool from the site.
    const { data, error } = await supabase
        .from('ai_tools')
        .select('*')
        .eq('published', true)
        .order('published_date', { ascending: false })
        .order('name', { ascending: true })

    if (error) {
        console.error('Error fetching tools:', error)
        return []
    }

    return data || []
}

async function getCategories() {
    const { data, error } = await supabase
        .from('categories')
        // meta_title is what the H1 is built from, so it has to be here: the
        // cast below reads a field this query did not fetch and silently fell
        // back to the old heading.
        .select('name, slug, description, meta_title')
        .order('name', { ascending: true })

    if (error) {
        console.error('Error fetching categories:', error)
        return []
    }

    return data || []
}

export default async function ToolsCategoryPage({ params }: ToolsCategoryPageProps) {
    const { slug } = await params

    const [tools, allCategories] = await Promise.all([
        getTools(),
        getCategories()
    ])

    const category = allCategories.find(c => c.slug === slug)

    // A category with no published tool is not a category yet. Serving it as an
    // empty grid would present a blank page as if it were browseable, so it 404s
    // like any other unknown slug and the tabs list only categories that hold
    // tools. It comes back on its own as soon as a tool is published into it.
    if (!category || !categoryHasPublishedTools(category, tools)) {
        notFound()
    }

    return (
        <ToolsClient
            tools={tools}
            // Each category page names itself. Five pages sharing one H1 made
            // them compete for the same title while the metadata title was
            // already per category.
            // The H1 and the title tag have to name the same thing. The title
            // was per category and the H1 was not, so a reader arrived from a
            // result saying "AI Writing Tools" and landed on "Best Writing
            // Agents". The H1 is now the title's own leading phrase, which
            // keeps them in step by construction instead of by memory.
            heading={
                (category as { meta_title?: string | null }).meta_title
                    // Drop the site suffix first: three titles carry no colon,
                    // so splitting on one alone put "| Future Agent" in the H1.
                    ?.split('|')[0]
                    ?.split(':')[0]
                    ?.trim() || `Best ${category.name}`
            }
            intro={(category as { description?: string | null }).description || undefined}
            initialCategories={categoriesWithPublishedTools(allCategories, tools)}
            initialCategory={category.slug}
        />
    )
}
