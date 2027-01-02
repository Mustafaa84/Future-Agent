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

  // The calculator is a static route, not a row in ai_tools, so it is added to
  // the directory here rather than through the database. It sits in the
  // automation category and its card says Calculator instead of Review.
  const calculator = {
    id: 'automation-cost-calculator',
    slug: 'automation-cost-calculator',
    name: 'Automation cost calculator',
    tagline:
      'Put in your runs and steps and see what the same automation costs on Make, Zapier and n8n, each in its own unit and its own currency, with every rate dated and sourced.',
    category: 'Automation Agents',
    logo: '',
    pricing_model: 'Free tool',
    kind: 'Calculator',
    published_date: '2026-12-31',
  }
  // The pricing index is not a tool review either: it is the dataset the
  // calculator reads, published under CC BY with JSON and CSV downloads. It
  // sits beside the calculator and is worded as what it is.
  const pricingIndex = {
    id: 'ai-tool-pricing-index',
    slug: 'ai-tool-pricing-index',
    href: '/ai-tool-pricing-index',
    name: 'AI tool pricing index',
    tagline:
      'What Make, Zapier, n8n and three others charge, plan by plan, each figure read from the vendor page on the date shown: a monthly snapshot published under CC BY 4.0, free to cite, with JSON and CSV downloads.',
    category: 'Automation Agents',
    logo: '',
    pricing_model: 'CC BY 4.0',
    kind: 'Price data',
    published_date: '2026-12-31',
  }
  const directoryTools = [calculator, pricingIndex, ...tools]

  // Only categories that actually hold a published tool get a tab.
  const categories = categoriesWithPublishedTools(allCategories, directoryTools)

  // Query params are read here, on the server, so the grid is part of the
  // server-rendered HTML instead of waiting for hydration.
  return (
    <ToolsClient
      tools={directoryTools}
      initialCategories={categories}
      initialQuery={firstValue(params.q)}
      preselectSlug={firstValue(params.preselect)}
      compareMode={firstValue(params.compare) === 'true'}
      ratingSummaries={ratingSummaries}
    />
  )
}
