#!/usr/bin/env node
/**
 * Does a page's meta description claim the same reading date as the page itself?
 *
 * The rule lives in src/lib/reading-dates.mjs, which the admin save path also
 * imports. This script runs it over the whole table, because the save path only
 * protects saves made after it shipped and the four pages that were already
 * wrong on 28 December needed a sweep to find them.
 *
 * States, per page:
 *   agrees        the meta and the body name the same day
 *   no-meta-date  the meta carries no date: a pass, never a failure
 *   disagrees     both name a day and they differ: the defect
 *   meta-only     the meta names a day and the body never does: a claim the
 *                 reader cannot see on the page
 *   vague         the body's reading sentence says "that day" or "the date
 *                 above" instead of a date: ambiguous to a reader and to a guard
 *
 * Usage:
 *   node scripts/check-meta-dates.mjs
 *   node scripts/check-meta-dates.mjs --self-test
 *   node scripts/check-meta-dates.mjs --from-file dump.json   { posts: [...] }
 *   node scripts/check-meta-dates.mjs --include-drafts
 */
import { readFileSync } from 'node:fs'
import { readingDateReport } from '../src/lib/reading-dates.mjs'

const args = process.argv.slice(2)
const SELF_TEST = args.includes('--self-test')
const INCLUDE_DRAFTS = args.includes('--include-drafts')
const fromFileIdx = args.indexOf('--from-file')
const FROM_FILE = fromFileIdx > -1 ? args[fromFileIdx + 1] : null

function problemsFor(post) {
  const report = readingDateReport({
    content: post.content || '',
    metaDescription: post.meta_description || '',
  })
  if (report.state === 'agrees' || report.state === 'no-meta-date') return []
  return [
    {
      slug: post.slug,
      state: report.state,
      meta: report.metaDate ? report.metaDate.text : null,
      body: report.bodyDate ? report.bodyDate.text : null,
      message: report.message,
    },
  ]
}

function runSelfTest() {
  const line = (date, clause = `Prices are in US dollars, read from both vendors' own pages on ${date}.`) =>
    `<p>Last updated 28 December 2026. ${clause}</p>`
  const cases = [
    ['the same day on both sides passes',
      { slug: 'a', meta_description: 'What six chatbots cost. Prices read 16 December 2026.', content: line('16 December 2026') }, 0],
    ['a meta one pass behind is caught',
      { slug: 'b', meta_description: 'Prices read 18 December 2026.', content: line('23 December 2026') }, 1],
    ['a meta with no date passes',
      { slug: 'c', meta_description: 'What six chatbots cost at 300 conversations a month.', content: line('23 December 2026') }, 0],
    ['no date line and no meta date passes',
      { slug: 'd', meta_description: 'What six chatbots cost.', content: '<p>No date here.</p>' }, 0],
    ['a meta date with no reading sentence is a problem',
      { slug: 'e', meta_description: 'What each plan includes, read 19 December 2026.', content: '<p>No date here.</p>' }, 1],
    ['"that day" is refused',
      { slug: 'f', meta_description: 'Figures read 23 December 2026.', content: line('23 December 2026', 'Every price below was read from the vendor\'s own page that day.') }, 1],
    ['a re-read after the primary date still passes when the meta matches the primary',
      { slug: 'g', meta_description: 'Execution cost. Read 18 December 2026.', content: `<p>Last updated 23 December 2026. n8n's prices were re-read on 19 December 2026; every other price below was read from n8n's own pricing page on 18 December 2026, and each entry names the page.</p>` }, 0],
    ['a citation date further down is not the page\'s claim',
      { slug: 'h', meta_description: 'Prices read 16 December 2026.', content: `<p>Last updated 28 December 2026. Prices are in US dollars, read from both vendors' own pages on 16 December 2026.</p><p>Zapier's help page on task usage, updated 10 December 2026, read 16 December 2026.</p>` }, 0],
    ['the month-first format parses',
      { slug: 'i', meta_description: 'Prices read December 16, 2026.', content: line('16 December 2026') }, 0],
  ]
  let failed = 0
  for (const [name, post, want] of cases) {
    const got = problemsFor(post).length
    const ok = got === want
    if (!ok) failed++
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${name} (expected ${want}, got ${got})`)
  }
  console.log(failed ? `meta-dates self-test: FAILED ${failed}` : `meta-dates self-test: OK, ${cases.length} cases`)
  process.exit(failed ? 1 : 0)
}

async function loadPosts() {
  if (FROM_FILE) {
    const parsed = JSON.parse(readFileSync(FROM_FILE, 'utf8'))
    return parsed.posts || parsed
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) {
    console.error('meta-dates: NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set, or pass --from-file')
    process.exit(2)
  }
  const res = await fetch(
    `${url}/rest/v1/blog_posts?select=slug,published,content,meta_description&order=slug`,
    { headers: { apikey: key, Authorization: `Bearer ${key}` } }
  )
  if (!res.ok) {
    console.error(`meta-dates: supabase ${res.status} ${await res.text()}`)
    process.exit(2)
  }
  return res.json()
}

if (SELF_TEST) runSelfTest()

const posts = await loadPosts()
const rows = INCLUDE_DRAFTS ? posts : posts.filter((p) => p.published !== false)
const problems = rows.flatMap(problemsFor)
const counts = rows.reduce((acc, p) => {
  const state = readingDateReport({ content: p.content || '', metaDescription: p.meta_description || '' }).state
  acc[state] = (acc[state] || 0) + 1
  return acc
}, {})

for (const p of problems) {
  console.log(`${p.state.toUpperCase()}  ${p.slug}`)
  console.log(`       meta ${p.meta || 'no date'} | body ${p.body || 'no date'}`)
}
const dated = rows.length - (counts['no-meta-date'] || 0)
console.log(
  `meta-dates: ${rows.length} rows (${counts['agrees'] || 0} agree, ${counts['no-meta-date'] || 0} carry no date in the meta, ` +
    `${dated - (counts['agrees'] || 0)} need attention: ${counts['disagrees'] || 0} disagree, ${counts['meta-only'] || 0} meta-only, ${counts['vague'] || 0} vague)`
)
process.exit(problems.length ? 1 : 0)
