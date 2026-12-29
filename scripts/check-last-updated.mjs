#!/usr/bin/env node
/**
 * A post's own "Last updated" sentence must agree with the date the row carries.
 *
 * Why this exists: the header date, dateModified and the sitemap lastmod all come
 * from blog_posts.updated_at, which the admin save sets on every save. The
 * sentence inside the article - "Last updated 18 December 2026" - is prose the
 * author writes by hand, so it lags every time the page is saved and nobody edits
 * the sentence. The reader then sees a page whose visible date is older than the
 * date the page claims to search engines, and the nightly audit is the only thing
 * that notices.
 *
 * This guard does not rewrite the sentence. A pattern match over author prose is
 * a bad trade: a mangled paragraph is worse than a stale date and is invisible
 * until a reader finds it. The sentence stays in human hands; the build just
 * refuses to ship it out of date.
 *
 * Which date to write when you fix the sentence: the date the page's content last
 * changed, not the date of the save that fixed the sentence. The two are usually a
 * day apart, which is inside the tolerance below, so writing the content date costs
 * nothing and keeps the sentence honest. If the content really did change, the gap
 * is larger and the later date is the right one. A date on a page is a claim to the
 * reader: it should mean "something here changed", not "someone pressed save".
 * This is a rule for whoever edits the sentence, not a third check: the row keeps no
 * revision history, so the guard cannot tell a content change from a date-line save.
 *
 * A row whose updated_at was moved by hand carries midday UTC on the real content
 * date - chatgpt-vs-gemini reads 2026-12-23T12:00:00Z, restored on 27 December after
 * a save that changed nothing moved it to the 26th. Midday keeps the date the same
 * in every timezone, and 12:00:00Z is not an edit time: read the date, not the
 * clock. The admin sets a real timestamp on every save, so this applies only to rows
 * patched directly, and the same sentence is in data/source-ledger.json.
 *
 * Rules, both build failures:
 * The rule underneath, in one line: when a page's content changes, its visible
 * date line moves that same day. The one-day tolerance below exists for clock
 * skew and timezone edges, not for a content change whose line nobody updated -
 * on 29 December the audit found a page whose buyer's section landed on the 28th
 * while its line still said the 27th, and the tolerance passed it. The tolerance
 * stays, because tightening it would refuse honest pages written the next
 * morning; the rule is what a writer is held to.
 *
 *   1. The sentence's date is more than a day older than the row's updated_at.
 *   2. The sentence names a date in the future.
 * A post with no such sentence passes: not every piece carries one, and that is a
 * legitimate style. A body date ahead of updated_at but in the past is not
 * flagged, because the sentence being stale is the failure this exists for.
 *
 * What it looks at, and why the number is printed. On 27 December this check said
 * "28 posts, 13 carry the sentence" and the next morning the nightly audit said
 * "23 posts, 10 carry the sentence". Both were clean, and both were right about
 * what they read: this reads every row in blog_posts, the audit reads the pages in
 * the sitemap, and five rows are not live pages - four drafts and one published row
 * whose URL redirects to a tool page. A clean run over 23 of 28 reads exactly like
 * a clean run over all of them, which is how a subset becomes reassuring. So the
 * summary now says which population it counted, and how the rest was classified,
 * without changing the rule.
 *
 * Usage:
 *   node scripts/check-last-updated.mjs
 *   node scripts/check-last-updated.mjs --self-test
 *   node scripts/check-last-updated.mjs --from-file dump.json   { posts: [...] }
 *   node scripts/check-last-updated.mjs --allow-skip
 *
 * Exit: 0 every sentence agrees; 1 at least one is stale or in the future;
 *       2 the posts could not be read (tooling, nothing was checked).
 */

import { readFileSync } from 'node:fs'

const MONTHS = {
  january: 0, february: 1, march: 2, april: 3, may: 4, june: 5,
  july: 6, august: 7, september: 8, october: 9, november: 10, december: 11,
}
const DAY_MS = 24 * 60 * 60 * 1000

const args = process.argv.slice(2)
const SELF_TEST = args.includes('--self-test')
const ALLOW_SKIP = args.includes('--allow-skip')
const fromFileIdx = args.indexOf('--from-file')
const FROM_FILE = fromFileIdx > -1 ? args[fromFileIdx + 1] : null

// "Last updated 18 December 2026", "Last updated December 18, 2026" and the
// "Updated on 18 December 2026" variant the admin save gate also accepts. The
// two must read the same sentence: a save the gate refuses and a sweep that
// cannot see the line leave a page nothing checks. Vendor copy reads "updated
// October 2026" with no leading "Last" and no "on", so it stays out of scope.
const PATTERNS = [
  /(?:last updated|updated on)\s+(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})/i,
  /(?:last updated|updated on)\s+([A-Za-z]+)\s+(\d{1,2}),?\s+(\d{4})/i,
]

function parseBodyDate(content) {
  for (const rx of PATTERNS) {
    const m = rx.exec(content || '')
    if (!m) continue
    const [, a, b, year] = m
    const dayFirst = /^\d+$/.test(a)
    const day = Number(dayFirst ? a : b)
    const monthName = String(dayFirst ? b : a).toLowerCase()
    const month = MONTHS[monthName]
    if (month === undefined || !day) continue
    return { date: new Date(Date.UTC(Number(year), month, day)), text: m[0].replace(/\s+/g, ' ') }
  }
  return null
}

const dayStart = (d) => Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())

function problemsFor(post, today = new Date()) {
  const found = parseBodyDate(post.content)
  if (!found) return []
  const body = dayStart(found.date)
  const updated = post.updated_at ? dayStart(new Date(post.updated_at)) : null
  const out = []
  if (Number.isNaN(body)) return []
  if (updated !== null && updated - body > DAY_MS) {
    out.push({
      slug: post.slug,
      reason: `the body says "${found.text}" but the row was last saved ${new Date(updated).toISOString().slice(0, 10)} - the sentence is ${Math.round((updated - body) / DAY_MS)} days behind`,
    })
  }
  if (body - dayStart(today) > 0) {
    out.push({
      slug: post.slug,
      reason: `the body says "${found.text}", which is in the future (today is ${new Date(dayStart(today)).toISOString().slice(0, 10)})`,
    })
  }
  return out
}

function runSelfTest() {
  const today = new Date(Date.UTC(2026, 11, 23))
  const body = (d) => `<p><em>Last updated ${d}. Prices were read that day.</em></p>`
  const cases = [
    ['a stale sentence is caught', { slug: 'a', updated_at: '2026-12-22T00:00:00Z', content: body('18 December 2026') }, 1],
    ['one day behind is tolerated', { slug: 'b', updated_at: '2026-12-22T00:00:00Z', content: body('21 December 2026') }, 0],
    ['the same day passes', { slug: 'c', updated_at: '2026-12-22T00:00:00Z', content: body('22 December 2026') }, 0],
    ['no sentence passes', { slug: 'd', updated_at: '2026-12-22T00:00:00Z', content: '<p>No date here.</p>' }, 0],
    ['a future date is caught', { slug: 'e', updated_at: '2026-12-22T00:00:00Z', content: body('31 December 2026') }, 1],
    ['the month-first format parses', { slug: 'f', updated_at: '2026-12-18T00:00:00Z', content: body('December 18, 2026') }, 0],
    ['a vendor phrase is not mistaken for the sentence', { slug: 'g', updated_at: '2026-12-22T00:00:00Z', content: '<p>Their docs were updated October 2026.</p>' }, 0],
    ['the "Updated on" wording is read like the save gate reads it', { slug: 'h', updated_at: '2026-12-22T00:00:00Z', content: '<p><em>Updated on 18 December 2026.</em></p>' }, 1],
  ]
  let failed = 0
  for (const [name, post, want] of cases) {
    const got = problemsFor(post, today).length
    const ok = got === want
    if (!ok) failed++
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${name} (expected ${want}, got ${got})`)
  }
  console.log(failed ? `last-updated self-test: FAILED ${failed}` : `last-updated self-test: OK, ${cases.length} cases`)
  process.exit(failed ? 1 : 0)
}

async function loadPosts() {
  if (FROM_FILE) {
    const parsed = JSON.parse(readFileSync(FROM_FILE, 'utf8'))
    return Array.isArray(parsed) ? parsed : parsed.posts || []
  }
  const URL_BASE = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL
  const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!URL_BASE || !KEY) {
    if (ALLOW_SKIP) return null
    console.error('last-updated check: NOT READ - NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY are not set.')
    process.exit(2)
  }
  const res = await fetch(`${URL_BASE}/rest/v1/blog_posts?select=slug,updated_at,published_date,content,published`, {
    headers: { apikey: KEY, Authorization: `Bearer ${KEY}` },
  })
  if (!res.ok) {
    console.error(`last-updated check: could not read blog_posts (HTTP ${res.status})`)
    process.exit(2)
  }
  return res.json()
}

if (SELF_TEST) runSelfTest()

const posts = await loadPosts()
if (posts === null) {
  console.log('last-updated check: skipped (no database credentials in this environment)')
  process.exit(0)
}

// Which rows are live pages, so the summary cannot be mistaken for the audit's
// smaller population. A sitemap that cannot be read does not fail the check: the
// rule is about dates, and this is reporting.
async function liveSlugs() {
  const site = (process.env.NEXT_PUBLIC_SITE_URL || 'https://futureagent.net').replace(/\/$/, '')
  try {
    const res = await fetch(`${site}/sitemap.xml`)
    if (!res.ok) return null
    const xml = await res.text()
    return new Set(
      [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)]
        .map((m) => m[1].trim().replace(/^https?:\/\/[^/]+/, ''))
        .filter((path) => path.startsWith('/blog/') && !path.startsWith('/blog/category/'))
        .map((path) => path.replace(/^\/blog\//, ''))
    )
  } catch {
    return null
  }
}

const live = await liveSlugs()
const drafts = posts.filter((post) => !post.published)
const published = posts.filter((post) => post.published)
const notLive = live ? published.filter((post) => !live.has(post.slug)) : []
const population = live
  ? `${posts.length} rows in blog_posts (${published.length} published, ${drafts.length} draft; ` +
    `${live.size} live in the sitemap, ${notLive.length} published but not in it)`
  : `${posts.length} rows in blog_posts (sitemap not read, so live vs not-live is unknown)`

const all = []
let carrying = 0
let carryingLive = 0
for (const post of posts) {
  if (parseBodyDate(post.content)) {
    carrying++
    if (!live || live.has(post.slug)) carryingLive++
  }
  all.push(...problemsFor(post))
}

if (!all.length) {
  console.log(
    `last-updated: ${population}; ${carrying} carry the sentence` +
      (live ? ` (${carryingLive} on live pages)` : '') +
      `, every one agrees with its row (tolerance 1 day, no future dates)`
  )
  process.exit(0)
}

console.log(`last-updated: ${all.length} problem${all.length === 1 ? '' : 's'} across ${population} (${carrying} carry the sentence${live ? `, ${carryingLive} of them live` : ''})`)
for (const p of all) console.log(`STALE  ${p.slug}\n       ${p.reason}`)
process.exit(1)
