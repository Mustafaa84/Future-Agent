export const categoryImages: Record<string, string> = {
    'marketing': '/categories/marketing.png',
    'coding': '/categories/coding.png',
    'writing': '/categories/content.png',
    'automation': '/categories/workflows.png',
    'research': '/categories/intelligence.png',
    // The fifth file in the series. The filename is the old one; the artwork is
    // the pillar image for AI Agent, which had no mapping and fell through to a
    // default.png that does not exist.
    'ai-agent': '/categories/marketing.png'
}

export function getCategoryImage(slug: string | null, dbImageUrl?: string | null): string {
    // 1. If we have a direct URL from database, use it
    if (dbImageUrl) return dbImageUrl

    // 2. If no DB URL, check our mapping
    if (!slug) return '/categories/default.png'
    return categoryImages[slug] || '/categories/default.png'
}
