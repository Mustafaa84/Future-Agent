// The database stores ai_tools.tags as JSON-encoded text. New data sources
// may provide an array directly. Keep tag links and membership in sync.
export function toolTagSlugs(raw: unknown): string[] {
  let value: unknown = raw
  if (typeof value === 'string') {
    try { value = JSON.parse(value) } catch { return [] }
  }
  if (!Array.isArray(value)) return []
  return [...new Set(value.filter((tag): tag is string => typeof tag === 'string')
    .map(tag => tag.trim().toLowerCase().replace(/\s+/g, '-')).filter(Boolean))]
}
