import articleFacts from '../../data/article-facts.json'
import sourceLedger from '../../data/source-ledger.json'
import { articleRecord, toolRecord, siteTotals } from './review-record.mjs'

// One place that reads the two records, so a page cannot compute its own numbers
// a second way. The JSON is imported once at build time and the lookups are
// plain filters; nothing here is hand-typed.

const articles = (articleFacts as { articles: Record<string, any> }).articles
const entries = (sourceLedger as { entries: any[] }).entries

/** What we checked for one article, or null when the article has no record. */
export function articleRecordFor(slug: string) {
  return articleRecord({ articles, entries, slug })
}

/** What we checked for one tool page, or null when the page has no record. */
export function toolRecordFor(slug: string) {
  return toolRecord({ entries, slug })
}

/** The site-wide totals, for /how-we-check. */
export function recordTotals() {
  return siteTotals({ articles, entries })
}

export type ArticleRecord = NonNullable<ReturnType<typeof articleRecordFor>>
export type ToolRecord = NonNullable<ReturnType<typeof toolRecordFor>>
