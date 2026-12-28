#!/usr/bin/env node
/**
 * Does an article carry a hand-built mobile copy of a table?
 *
 * Why this exists. On 28 December /blog/n8n-vs-zapier shipped two `lg:hidden`
 * card blocks sitting beside their desktop tables. The page's own renderer
 * already reflows every table into cards at phone width, so the reader got the
 * table twice - the second time with labels running into values. The content
 * agent deleted both blocks by hand, and the same thing will reappear the next
 * time someone hand-builds a phone layout, so it fails the build now.
 *
 * Why a check and not a sanitiser: a rule that drops an `lg:hidden` block next
 * to a table would delete content silently, and silent deletion is what cost us
 * the morning. This names the page and the block and refuses the build, so a
 * person looks at it. If the same two blocks turn up every time, a sanitiser can
 * follow with evidence.
 *
 * What counts as a copy: a `lg:hidden` or `md:hidden` block whose words are
 * mostly the words of a sibling table. "Mostly" is a set comparison, not a
 * sequence comparison, because the copy that broke this page had its cells
 * reordered. Coverage is measured from the hidden block towards the table: if
 * 60% or more of the block's words appear in the table, it is a copy of it.
 *
 * Usage:
 *   node scripts/check-mobile-table-copies.mjs
 *   node scripts/check-mobile-table-copies.mjs --self-test
 *   node scripts/check-mobile-table-copies.mjs --from-file dump.json   { posts: [...] }
 */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const args = process.argv.slice(2)
const SELF_TEST = args.includes('--self-test')
const ALLOW_SKIP = args.includes('--allow-skip')
const fromFileIdx = args.indexOf('--from-file')
const FROM_FILE = fromFileIdx > -1 ? args[fromFileIdx + 1] : null
const THRESHOLD = 0.6
const MIN_WORDS = 8

const FIXTURE = fileURLToPath(new URL('./fixtures/mobile-table-copy-n8n-vs-zapier.html', import.meta.url))

/** Text of an HTML fragment, entities decoded, whitespace collapsed. */
function textOf(html) {
  return String(html)
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&[a-z]+;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/** The words that carry meaning: numbers, money and words of two letters or more. */
function tokens(text) {
  return (text.toLowerCase().match(/[$€£]?\d[\d,.]*%?|[a-z]{2,}/g) || []).filter(Boolean)
}

/** Every <div> whose class list hides it on small screens, with its own text. */
function hiddenBlocks(html) {
  const blocks = []
  const re = /<div[^>]*class="[^"]*\b(?:lg|md):hidden\b[^"]*"[^>]*>/gi
  let m
  while ((m = re.exec(html)) !== null) {
    const start = m.index
    const inner = html.slice(start)
    // Walk nested divs to find this block's own closing tag.
    let depth = 0
    let i = 0
    const tagRe = /<\/?div\b[^>]*>/gi
    let t
    let end = inner.length
    while ((t = tagRe.exec(inner)) !== null) {
      depth += t[0][1] === '/' ? -1 : 1
      if (depth === 0) { end = t.index + t[0].length; break }
      i++
    }
    const fragment = inner.slice(0, end)
    const cls = /class="([^"]*)"/i.exec(m[0])[1]
    blocks.push({ start, fragment, cls, text: textOf(fragment) })
  }
  return blocks
}

/** Every <table> in the body, with its own text. */
function tables(html) {
  const out = []
  const re = /<table[\s\S]*?<\/table>/gi
  let m
  while ((m = re.exec(html)) !== null) {
    out.push({ start: m.index, text: textOf(m[0]) })
  }
  return out
}

function coverage(blockText, tableText) {
  const b = tokens(blockText)
  if (b.length < MIN_WORDS) return { coverage: 0, words: b.length }
  const t = new Set(tokens(tableText))
  let hit = 0
  for (const w of b) if (t.has(w)) hit++
  return { coverage: hit / b.length, words: b.length }
}

/** Copies of a table, per article. */
export function findMobileTableCopies(html) {
  const found = []
  const tbls = tables(html)
  for (const block of hiddenBlocks(html)) {
    let best = { coverage: 0, index: -1, words: 0 }
    tbls.forEach((tbl, index) => {
      const c = coverage(block.text, tbl.text)
      if (c.coverage > best.coverage) best = { ...c, index }
    })
    if (best.index >= 0 && best.coverage >= THRESHOLD) {
      found.push({
        coverage: best.coverage,
        words: best.words,
        tableIndex: best.index,
        className: block.cls,
        preview: block.text.slice(0, 90),
      })
    }
  }
  return found
}

function problemsFor(post) {
  return findMobileTableCopies(post.content || '').map((f) => ({ slug: post.slug, ...f }))
}

function runSelfTest() {
  const real = readFileSync(FIXTURE, 'utf8')
  const cases = [
    ['the real n8n-vs-zapier body that shipped two copies today', { slug: 'n8n-vs-zapier', content: real }, 2],
    ['a body with no hidden blocks passes', { slug: 'plain', content: '<table><tr><td>$12</td></tr></table><p>Nothing else.</p>' }, 0],
    ['a hidden block that is not a table copy passes', {
      slug: 'legend',
      content: '<table><tr><td>Core $12 a month billed annually for 10000 credits</td></tr></table>' +
        '<div class="lg:hidden"><p>How to read this table: the figures are annual billing, and the note explains the toggle.</p></div>',
    }, 0],
    ['a reordered copy is still caught', {
      slug: 'reordered',
      content: '<table><tr><td>Core</td><td>$12 a month billed annually</td><td>10000 credits</td><td>2 seats</td><td>unlimited scenarios</td></tr></table>' +
        '<div class="md:hidden"><div>10000 credits</div><div>unlimited scenarios</div><div>$12 a month billed annually</div><div>2 seats</div><div>Core</div></div>',
    }, 1],
  ]
  let failed = 0
  for (const [name, post, want] of cases) {
    const got = problemsFor(post).length
    const ok = got === want
    if (!ok) failed++
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${name} (expected ${want}, got ${got})`)
  }
  console.log(failed ? `mobile-table-copies self-test: FAILED ${failed}` : `mobile-table-copies self-test: OK, ${cases.length} cases`)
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
    if (ALLOW_SKIP) {
      console.log('mobile-table-copies: skipped (no database credentials)')
      process.exit(0)
    }
    console.error('mobile-table-copies: NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set, or pass --from-file')
    process.exit(2)
  }
  const res = await fetch(
    `${url}/rest/v1/blog_posts?select=slug,published,content&order=slug`,
    { headers: { apikey: key, Authorization: `Bearer ${key}` } }
  )
  if (!res.ok) {
    console.error(`mobile-table-copies: supabase ${res.status} ${await res.text()}`)
    process.exit(2)
  }
  return res.json()
}

if (SELF_TEST) runSelfTest()

const posts = await loadPosts()
const rows = posts.filter((p) => p.published !== false)
const problems = rows.flatMap(problemsFor)

// Known debt. Fifteen blocks were already on seven pages when this check
// shipped, and removing them is a content decision per page, not something a
// build step should do silently. The baseline lets the check fail the build on a
// NEW copy while the known ones are cleared deliberately. It may only shrink:
// clear a page's blocks, lower its number. Raising one is how a baseline turns
// into an allowlist.
let baseline = { counts: {}, total: 0 }
try {
  baseline = JSON.parse(readFileSync(new URL('../data/mobile-copy-baseline.json', import.meta.url), 'utf8'))
} catch {
  // No baseline yet: every copy is new.
}

const byslug = problems.reduce((acc, p) => {
  acc[p.slug] = (acc[p.slug] || 0) + 1
  return acc
}, {})
const grown = Object.entries(byslug).filter(([slug, n]) => n > (baseline.counts[slug] || 0))
const shrank = Object.entries(baseline.counts).filter(([slug, n]) => (byslug[slug] || 0) < n)

for (const p of problems) {
  const known = (byslug[p.slug] || 0) <= (baseline.counts[p.slug] || 0)
  console.log(`${known ? 'KNOWN DEBT ' : 'MOBILE COPY'}  ${p.slug}`)
  console.log(`             a "${p.className}" block repeats table ${p.tableIndex + 1}: ${Math.round(p.coverage * 100)}% of its ${p.words} words are in that table`)
  console.log(`             starts: "${p.preview}"`)
}
for (const [slug, n] of shrank) {
  console.log(`BASELINE    ${slug} now has ${byslug[slug] || 0}, baseline says ${n}: lower data/mobile-copy-baseline.json`)
}
const knownCount = Object.entries(byslug).reduce((a, [slug, n]) => a + Math.min(n, baseline.counts[slug] || 0), 0)
console.log(
  `mobile-table-copies: ${rows.length} published articles, ${problems.length} hand-built mobile copies of a table found ` +
    `(${knownCount} known, ${problems.length - knownCount} new)`
)
console.log(
  grown.length
    ? `mobile-table-copies: FAILED - ${grown.length} page(s) carry a new copy: ${grown.map(([s, n]) => `${s} (${n}, baseline ${baseline.counts[s] || 0})`).join(', ')}`
    : `mobile-table-copies: OK - no new copies; ${baseline.total} known across ${Object.keys(baseline.counts).length} pages`
)
process.exit(grown.length ? 1 : 0)
