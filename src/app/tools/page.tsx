import type { Metadata } from 'next'
import { fetchPublishedTools, fetchCategories, fetchRatingSummaries } from '@/lib/data-fetching'
import { categoriesWithPublishedTools } from '@/lib/category-visibility'
import ToolsClient from './ToolsClient'

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://futureagent.net'
const url = `${siteUrl}/tools`
const title = 'Best AI Agents & Workflows: Reviews, Pricing and Comparisons | Future Agent'
const description = 'Browse reviews of AI assistants, automation platforms and coding tools. Filter by category or pricing and compare tools side by side.'
const image = `${siteUrl}/og-image.jpg`

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: url },
  openGraph: {
    title, description, url, type: 'website', siteName: 'Future Agent',
    images: [{ url: image, alt: 'Future Agent' }],
  },
  twitter: { card: 'summary_large_image', title, description, images: [image] },
}

interface ToolsDirectoryPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

function firstValue(value: string | string[] | undefined): string {
  return Array.isArray(value) ? value[0] ?? '' : value ?? ''
}

export default async function ToolsDirectoryPage({ searchParams }: ToolsDirectoryPageProps) {
  const params = await searchParams
  const [tools, allCategories, ratingSummaries] = await Promise.all([
    fetchPublishedTools(),
    fetchCategories().then(cats => cats.filter(c => c.slug !== 'comparisons')),
    fetchRatingSummaries()
  ])

  // Only categories that actually hold a published tool get a tab.
  const categories = categoriesWithPublishedTools(allCategories, tools)

  // Query params are read here, on the server, so the grid is part of the
  // server-rendered HTML instead of waiting for hydration.
  return (
    <ToolsClient
      tools={tools}
      initialCategories={categories}
      initialQuery={firstValue(params.q)}
      preselectSlug={firstValue(params.preselect)}
      compareMode={firstValue(params.compare) === 'true'}
      ratingSummaries={ratingSummaries}
    />
  )
}
