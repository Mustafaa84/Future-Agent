// A category is public only while it holds something to browse.
//
// The directory's category tabs are built from the categories table, which also
// holds rows nothing is filed under yet. A tab that opens an empty grid reads as
// a broken page, so both the tabs and the category pages are derived from the
// published tools themselves. Nothing is hardcoded: publishing a tool into a
// category brings that category back on the next render, and unpublishing the
// last one takes it away again.

export interface CategoryLike {
  name: string
  slug: string
}

export interface ToolLike {
  category?: string | null
}

function toolMatchesCategory(tool: ToolLike, category: CategoryLike): boolean {
  const value = (tool.category || '').trim()
  if (!value) return false
  return value === category.name || value === category.slug
}

/** The categories that at least one published tool is filed under. */
export function categoriesWithPublishedTools<C extends CategoryLike>(
  categories: C[],
  tools: ToolLike[]
): C[] {
  return categories.filter((category) =>
    tools.some((tool) => toolMatchesCategory(tool, category))
  )
}

export function categoryHasPublishedTools(
  category: CategoryLike | undefined,
  tools: ToolLike[]
): boolean {
  if (!category) return false
  return tools.some((tool) => toolMatchesCategory(tool, category))
}
