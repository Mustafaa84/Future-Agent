import { fetchPublishedTools, fetchCategories, fetchRatingSummaries } from '@/lib/data-fetching'
import { categoriesWithPublishedTools } from '@/lib/category-visibility'
import ToolsClient from './ToolsClient'

export const metadata = {
  title: 'Best AI Agents & Autonomous Software Directory | Future Agent',
  description: 'Browse and compare the world\'s most powerful autonomous AI agents. Expert reviews, feature comparisons, and implementation guides for agentic workflows.',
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
