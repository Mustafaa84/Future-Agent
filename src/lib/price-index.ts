import fs from 'node:fs'
import path from 'node:path'

/**
 * The AI tool pricing index, read from the repo.
 *
 * The data lives in data/price-index/<YYYY-MM>.json, one file per month, and a
 * published month is frozen by data/price-index/manifest.json (see
 * scripts/check-price-index.mjs). Nothing here writes: the index is a read of
 * what the content pipeline recorded, and a new month arrives as a commit.
 *
 * Reading the files at build time rather than from a database is deliberate. A
 * month entry is immutable once published, so there is nothing to revalidate and
 * nothing that can change between two requests: the deploy is the publication.
 */

export type PriceRow = {
  vendor: string
  plan: string
  billingPeriod: 'monthly' | 'annual' | 'both'
  currencyView: string
  headlinePrice: number
  annualMonthlyPrice: number | null
  unit: string
  unitSize: number
  unitDefinition: string
  overage: string
  effectivePrice: {
    workload: string
    amount: number
    basis: string
    planThatCovers?: string
    inputs?: { price?: number; units?: number; workloadUnits?: number } | string
  }
  freeTier: { unit: string; size: number }
  sourceUrl: string
  readOn: string
  notes?: string
  derivedPerUnit?: { amount: number; inputs?: unknown; note?: string }
}

export type PriceMonth = {
  month: string
  asOf: string
  rows: PriceRow[]
}

const DIR = path.join(process.cwd(), 'data', 'price-index')
const MONTH_FILE = /^\d{4}-\d{2}\.json$/

export const LICENCE = 'CC BY 4.0'
export const LICENCE_URL = 'https://creativecommons.org/licenses/by/4.0/'

export const METHOD =
  "Every figure was read from the vendor's own page on the date shown, in the currency view named on the row. " +
  'Nothing is an average, a survey or a quote. Where a row names a plan that covers a workload, that plan is in this ' +
  'table too, so every effective price is a price someone can actually pay.'

/** All month files, newest first. */
export function listMonths(): PriceMonth[] {
  let files: string[] = []
  try {
    files = fs.readdirSync(DIR).filter((f) => MONTH_FILE.test(f))
  } catch {
    return []
  }
  return files
    .map((f) => JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8')) as PriceMonth)
    .sort((a, b) => (a.month < b.month ? 1 : -1))
}

export function getMonth(month: string): PriceMonth | null {
  if (!/^\d{4}-\d{2}$/.test(month)) return null
  const file = path.join(DIR, `${month}.json`)
  if (!fs.existsSync(file)) return null
  return JSON.parse(fs.readFileSync(file, 'utf8')) as PriceMonth
}

export function latestMonth(): PriceMonth | null {
  return listMonths()[0] || null
}

/** A stable anchor for a row: vendor and plan, readable and unique. */
export function anchorFor(row: PriceRow): string {
  const base = `${row.vendor} ${row.plan} ${row.billingPeriod}`
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
  return base
}

/** "$129" or "$0" - never a number with unexplained decimals. */
export function money(n: number | null | undefined): string {
  if (n === null || n === undefined) return '—'
  if (Number.isInteger(n)) return `$${n.toLocaleString('en-US')}`
  return `$${n.toFixed(2)}`
}

/** "10,000 tasks" */
export function units(row: PriceRow): string {
  return `${row.unitSize.toLocaleString('en-US')} ${row.unit}`
}

export function humanDate(iso: string): string {
  const d = new Date(iso + 'T00:00:00Z')
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
}

export function monthLabel(month: string): string {
  const d = new Date(month + '-01T00:00:00Z')
  return d.toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' })
}

/** First and last day of a month, as ISO dates: the shape temporalCoverage wants. */
export function monthBounds(month: string): { start: string; end: string } {
  const [y, m] = month.split('-').map(Number)
  const start = `${month}-01`
  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate()
  const end = `${month}-${String(lastDay).padStart(2, '0')}`
  return { start, end }
}

/**
 * schema.org Dataset markup for a pricing index page.
 *
 * A dataset search engine is the audience this exists for: without it, the hub
 * and the month pages are ordinary articles to a crawler. Everything here is a
 * fact already stated on the page - the licence, the downloads, the dates the
 * coverage actually spans - and nothing is invented: temporalCoverage comes from
 * the month bounds of the files that exist, so a wrong interval is not possible
 * without a wrong file.
 */
export function datasetSchema({
  name,
  description,
  url,
  months,
  asOf,
  distributions,
  isPartOf,
}: {
  name: string
  description: string
  url: string
  months: string[]
  asOf: string
  distributions: { contentUrl: string; encodingFormat: string }[]
  isPartOf?: string
}) {
  const sorted = [...months].sort()
  const coverage = sorted.length
    ? `${monthBounds(sorted[0]).start}/${monthBounds(sorted[sorted.length - 1]).end}`
    : undefined

  return {
    '@context': 'https://schema.org',
    '@type': 'Dataset',
    name,
    description,
    url,
    ...(coverage ? { temporalCoverage: coverage } : {}),
    license: LICENCE_URL,
    creator: {
      '@type': 'Organization',
      name: 'Future Agent',
      url: process.env.NEXT_PUBLIC_SITE_URL || 'https://futureagent.net',
    },
    isAccessibleForFree: true,
    dateModified: asOf,
    distribution: distributions.map((d) => ({
      '@type': 'DataDownload',
      contentUrl: d.contentUrl,
      encodingFormat: d.encodingFormat,
    })),
    ...(isPartOf ? { isPartOf: { '@type': 'Dataset', url: isPartOf } } : {}),
    variableMeasured: ['headline price', 'price per month billed annually', 'included unit and unit size', 'free tier'],
  }
}
