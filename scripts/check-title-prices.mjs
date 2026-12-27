#!/usr/bin/env node
/**
 * A price in a page title or description must be covered by the ledger.
 *
 * Why this exists. On 27 December /tools/se-ranking became the first page whose
 * title and description carry prices: "SE Ranking Pricing (2026): $129 a Month, 10
 * Projects, 1 Seat", with $129, $279 and the $103.20 annual caveat in the
 * description. Every other price on the site lives in body copy, and the ledger
 * verifies body copy against the vendor's own tokens. The title is what a reader
 * and a crawler see first, and nothing re-read it - not because anyone decided
 * that, but because the ledger's surfaces were body fields only and no rule asked.
 *
 * The rule: a field that prints a money amount must have at least one ledger entry
 * that names that page and that field (appearsIn[].page and .field). Whether the
 * number is still right is the ledger's own check, which reads the vendor page;
 * this only asks whether anyone ever registered the field. One entry per field is
 * enough, which is what the ledger convention says.
 *
 * The baseline. Twenty-four fields across the site already print a price with no
 * entry - every tool description that says "$20 a month", several blog
 * descriptions. Failing on all of them today would block every deploy for a
 * content job nobody has done yet, so they are written down in
 * data/title-price-baseline.json and reported on every run. A field on the
 * baseline is a debt, not a pass.
 *
 * The baseline may only shrink, and that is enforced here, not left to memory:
 *   - more unregistered fields than the file lists is a failure, so nobody adds a
 *     price and quietly grows the list;
 *   - the count is printed on every run, so the debt is visible instead of resting
 *     at the bottom of a log;
 *   - a baseline line whose field is now covered, or no longer carries a price, is
 *     printed as CLEARED, because a debt that is paid and still listed turns the
 *     list into an allowlist.
 *
 * Usage:
 *   node scripts/check-title-prices.mjs
 *   node scripts/check-title-prices.mjs --self-test
 *   node scripts/check-title-prices.mjs --allow-skip     # no credentials: SKIP, exit 0
 * Exit: 0 every price is covered or on the baseline; 1 a price is covered by
 *       nothing; 2 the database could not be read, so nothing was checked.
 */
import { readFileSync } from 'node:fs'

const ALLOW_SKIP = process.argv.includes('--allow-skip')
const SELF_TEST = process.argv.includes('--self-test')

const MONEY = /(?:[$£€]\s?\d[\d,]*(?:\.\d+)?)/g
const norm = (s) => String(s).replace(/\s+/g, '').toLowerCase()
const pricesIn = (text) => [...new Set((String(text).match(MONEY) || []).map(norm))]

function coveredByLedger(page, field, entries) {
  return entries.some((e) =>
    (e?.appearsIn || []).some((a) => a?.page === page && a?.field === field)
  )
}

// Pure, so the decision can be tested without a database or a ledger file.
export function judge(fields, entries, baseline) {
  const uncovered = []
  const covered = []
  const baselined = []
  for (const { page, field, text } of fields) {
    const prices = pricesIn(text)
    if (!prices.length) continue
    const key = `${page} ${field}`
    if (coveredByLedger(page, field, entries)) covered.push({ key, prices })
    else if (baseline.has(key)) baselined.push({ key, prices })
    else uncovered.push({ key, prices })
  }
  return { uncovered, covered, baselined }
}

const LEDGER = JSON.parse(readFileSync(new URL('../data/source-ledger.json', import.meta.url), 'utf8'))
const BASELINE = JSON.parse(readFileSync(new URL('../data/title-price-baseline.json', import.meta.url), 'utf8'))

if (SELF_TEST) {
  const entries = [{ appearsIn: [{ page: '/tools/covered', field: 'meta_title' }] }]
  const baseline = new Set(['/tools/baselined meta_description'])
  const fields = [
    { page: '/tools/covered', field: 'meta_title', text: 'Core is $129 a month' },
    { page: '/tools/baselined', field: 'meta_description', text: 'from $20' },
    { page: '/tools/new', field: 'meta_description', text: 'now $49' },
    { page: '/tools/quiet', field: 'meta_title', text: 'no money here' },
  ]
  const r = judge(fields, entries, baseline)
  const ok =
    r.uncovered.length === 1 &&
    r.uncovered[0].key === '/tools/new meta_description' &&
    r.covered.length === 1 &&
    r.baselined.length === 1
  console.log(
    `self-test: uncovered=${r.uncovered.length} covered=${r.covered.length} baselined=${r.baselined.length} ` +
      '(expected 1/1/1)'
  )
  console.log(ok ? 'self-test PASS: it fails an unregistered price, accepts a registered one, and leaves the baseline alone' : 'self-test FAIL')
  process.exit(ok ? 0 : 1)
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL
const key = process.env.SUPABASE_SERVICE_ROLE_KEY
if (!url || !key) {
  const msg = 'title-prices: NOT READ - NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY are not set'
  console.log(ALLOW_SKIP ? `${msg}; skipped` : msg)
  process.exit(ALLOW_SKIP ? 0 : 2)
}

async function rows(table, query) {
  const res = await fetch(`${url}/rest/v1/${table}?${query}`, {
    headers: { apikey: key, Authorization: `Bearer ${key}` },
  })
  if (!res.ok) throw new Error(`${table}: HTTP ${res.status}`)
  return res.json()
}

let tools
let posts
try {
  tools = await rows('ai_tools', 'select=slug,meta_title,meta_description&limit=500')
  posts = await rows('blog_posts', 'select=slug,meta_title,meta_description,published&limit=500&published=eq.true')
} catch (err) {
  console.log(`title-prices: NOT READ - ${String(err.message).split('\n')[0]}`)
  process.exit(2)
}

const fields = []
for (const t of tools) {
  fields.push({ page: `/tools/${t.slug}`, field: 'meta_title', text: t.meta_title })
  fields.push({ page: `/tools/${t.slug}`, field: 'meta_description', text: t.meta_description })
}
for (const p of posts) {
  fields.push({ page: `/blog/${p.slug}`, field: 'meta_title', text: p.meta_title })
  fields.push({ page: `/blog/${p.slug}`, field: 'meta_description', text: p.meta_description })
}

const baseline = new Set(BASELINE.uncovered || [])
const { uncovered, covered, baselined } = judge(fields, LEDGER.entries || [], baseline)

const listed = baseline.size
const unregistered = uncovered.length + baselined.length
const cleared = [...baseline].filter((k) => !baselined.some((b) => b.key === k))
for (const k of cleared) {
  console.log(`CLEARED   ${k}  - covered or no longer priced: delete this line from data/title-price-baseline.json`)
}
for (const b of baselined) {
  console.log(`BASELINE  ${b.key}  ${b.prices.join(' ')}  - no ledger entry; registered debt, not a pass`)
}
for (const u of uncovered) {
  console.log(`UNVERIFIED ${u.key}  ${u.prices.join(' ')}`)
  console.log('           a price a reader and a crawler see first, with no ledger entry behind it')
}
console.log(
  `title-prices: ${baselined.length} registered debt, ${covered.length} covered by the ledger, ` +
    `${uncovered.length} unverified (baseline lists ${listed}; it may only shrink)`
)
if (unregistered > listed) {
  console.log(
    `  the baseline grew: ${unregistered} unregistered field(s) found, ${listed} listed. ` +
      `Register a claim for the new one - do not add it to the file.`
  )
  process.exit(1)
}
process.exit(uncovered.length ? 1 : 0)
