#!/usr/bin/env node
import { readFileSync } from 'node:fs'
/**
 * Every hard fact in a published article must be one we read from a primary
 * source, and the sentence that carries it must still say what was read.
 *
 * The tool-page guards check cells against data/vendor-facts.json. Articles are
 * prose, so they need a different shape of check. data/article-facts.json is the
 * ledger: for each article, the sentences that carry a price, a percentage, a
 * limit or a model name, plus the URL each one was read on and the date.
 *
 * Four rules, all build failures:
 *
 *   1. A retired model name (data/vendor-facts.json `retired`) may not appear in
 *      an article. Same rule the tool pages already live under.
 *   2. A model name that is neither in a vendor's verified `models` list nor
 *      covered by a ledger entry is unverified, and fails.
 *   3. A money amount, percentage or K/M limit figure that no ledger entry
 *      covers fails. A number cannot enter an article without a source.
 *   4. A ledger entry whose quoted text no longer appears in the article fails,
 *      because that sentence was edited and nobody re-read the source.
 *
 * The scan covers the title, excerpt, meta title and meta description as well as
 * the body: those are published sentences too, and they drift the same way.
 *
 * It also covers everything else the page renders to a reader, because a price in
 * a table cell is as visible as one in a sentence and used to be invisible here:
 * the page's own structured fields (content_sections, faqs, cta_blocks,
 * content_blocks), the comparison-data blob the page turns into its side-by-side
 * cards, and the pros, cons, features and plans of the tools a comparison page
 * names.
 *
 * Before this widening, a figure that lived only in a cons row, a plan row or a
 * comparison card could not be claimed at all: the claim's find string had to appear in
 * the article text, and that text did not include those rows. The workaround was a claim
 * pointing at whatever body sentence carried the figure, such as a source line. With
 * those fields scanned, a claim can quote the row itself, which is what it should have
 * been doing.
 *
 * A rewritten page is a re-derivation, not an edit: the claims quote the page's
 * own sentences, so when the prose moves the claims have to be re-read against
 * the new text. Retire the ones whose sentence is gone rather than patching the
 * survivors, and record the new ones with their own sources and read dates. This
 * guard only names the first few stale claims it finds; on 30 December a rewrite
 * left fourteen, and the six printed here were the ones nobody had looked past.
 *
 * Anything volatile in the ledger is printed with its source and read date on
 * every build, so the re-check list is the same list the guard uses.
 *
 * Usage: node scripts/check-article-facts.mjs
 *   --from-file dump.json   { posts: [{ slug, content }] }  (offline test)
 *   --allow-skip            no-op when the build has no database credentials
 */

const FROM_FILE = (() => {
  const i = process.argv.indexOf('--from-file')
  return i > -1 ? process.argv[i + 1] : null
})()

const FACTS = JSON.parse(readFileSync(new URL('../data/vendor-facts.json', import.meta.url), 'utf8')).tools
const LEDGER = JSON.parse(readFileSync(new URL('../data/article-facts.json', import.meta.url), 'utf8')).articles

const norm = (s) => String(s || '').replace(/\s+/g, ' ').trim()

// Markup out, text in. An article is stored as an HTML fragment; the claims are
// about what a reader sees, so the check runs on the text.
function toText(html) {
  return norm(
    String(html || '')
      .replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/gi, ' ')
      .replace(/<\/(p|div|h[1-6]|li|tr|td|th|blockquote)>/gi, ' ')
      .replace(/<br\s*\/?>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&nbsp;/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/&#39;|&apos;/g, "'")
      .replace(/&quot;/g, '"')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/[ \t]+/g, ' ')
      .trim()
  )
}

// Every string inside a stored JSON field is text the page may render: the
// comparison-data blob becomes the side-by-side cards, content_sections and faqs
// become sections and accordions. Collect them so a figure in a card counts the
// same as a figure in a sentence.
function stringsOf(value, out = []) {
  if (typeof value === 'string') out.push(value)
  else if (Array.isArray(value)) for (const v of value) stringsOf(v, out)
  else if (value && typeof value === 'object') for (const v of Object.values(value)) stringsOf(v, out)
  return out
}

function comparisonBlob(content) {
  const raw = String(content || '')
  const i = raw.indexOf('id="comparison-data"')
  if (i < 0) return null
  const start = raw.indexOf('>', i) + 1
  const end = raw.indexOf('</script>', start)
  if (end < 0) return null
  try {
    return JSON.parse(raw.slice(start, end))
  } catch {
    return null
  }
}

// The comparison table on a blog page is built from the compared tools' own rows,
// so those rows are text the reader sees. Keyed by tool slug.
async function loadToolText() {
  if (FROM_FILE) return new Map()
  const URL_BASE = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL
  const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!URL_BASE || !KEY) return new Map()
  const get = async (path) => {
    const res = await fetch(`${URL_BASE}/rest/v1/${path}`, { headers: { apikey: KEY, Authorization: `Bearer ${KEY}` } })
    if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`)
    return res.json()
  }
  const [tools, cons, pros, features, plans] = await Promise.all([
    get('ai_tools?select=id,slug'),
    get('tool_cons?select=tool_id,text'),
    get('tool_pros?select=tool_id,text'),
    get('tool_features?select=tool_id,title,description'),
    get('tool_pricing_plans?select=tool_id,plan_name,price_label,features'),
  ])
  const slugById = new Map(tools.map((t) => [t.id, t.slug]))
  const bySlug = new Map()
  const add = (toolId, value) => {
    const slug = slugById.get(toolId)
    if (!slug) return
    if (!bySlug.has(slug)) bySlug.set(slug, [])
    for (const s of stringsOf(value)) bySlug.get(slug).push(s)
  }
  for (const r of cons) add(r.tool_id, r.text)
  for (const r of pros) add(r.tool_id, r.text)
  for (const r of features) {
    add(r.tool_id, r.title)
    add(r.tool_id, r.description)
  }
  for (const r of plans) {
    add(r.tool_id, r.plan_name)
    add(r.tool_id, r.price_label)
    add(r.tool_id, r.features)
  }
  return bySlug
}

// A hard fact is a price, a percentage, or a figure with a K/M magnitude.
const HARD = /(\$\s?\d[\d,.]*|\d+(?:\.\d+)?\s?%|\d+(?:[.,]\d+)?\s?[KM]\b)/g
// "$25." and "$0," are the same fact as "$25" and "$0"; sentence punctuation is
// not part of the number.
const trimToken = (t) => t.replace(/[.,;:]+$/, '').trim()

const MODEL_RE = new RegExp(
  [
    'gpt(?:[- ][a-z]+)*(?:[- ][\\d.]+[a-z]*)?',
    'dall[·-]?e(?:[- ]?\\d)?',
    'claude(?:\\s+(?:code|opus|sonnet|haiku|fable|mythos)(?:\\s+[\\d.]+)?)?',
    'sonnet(?:\\s+[\\d.]+)?',
    'opus(?:\\s+[\\d.]+)?',
    'haiku(?:\\s+[\\d.]+)?',
    'gemini(?:\\s+[\\d.]+[a-z]*)?',
    'imagen(?:\\s+[\\d.]+)?',
    'veo(?:\\s+[\\d.]+)?',
    'sora(?:\\s+[\\d.]+)?',
    'nano banana(?:\\s+(?:pro|lite|\\d[\\d.]*))?',
    'muse(?:\\s+spark)?',
    'llama(?:[- ]?[\\d.]+)?',
    'kimi(?:\\s+[\\w.]+)?',
    'glm(?:\\s+[\\d.]+)?',
    'mistral(?:\\s+[\\w.]+)?',
    'qwen(?:[\\d.\\s-]*[a-z]*)?',
    'deepseek(?:[-\\s][\\w.]+)?',
    'midjourney(?:\\s+[\\d.]+)?',
  ].join('|'),
  'gi',
)

const lower = (s) => norm(s).toLowerCase()

const RETIRED = []
for (const [slug, t] of Object.entries(FACTS)) {
  for (const r of t.retired || []) RETIRED.push({ tool: slug, name: r })
}
const VERIFIED_MODELS = new Set()
for (const t of Object.values(FACTS)) {
  for (const m of t.models || []) VERIFIED_MODELS.add(lower(m))
}

async function load() {
  if (FROM_FILE) {
    const dump = JSON.parse(readFileSync(FROM_FILE, 'utf8'))
    return dump.posts || []
  }
  const URL_BASE = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL
  const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!URL_BASE || !KEY) {
    if (process.argv.includes('--allow-skip')) {
      console.warn('article facts check skipped: NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY not in this environment')
      return null
    }
    console.error('NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required')
    process.exit(1)
  }
  const res = await fetch(`${URL_BASE}/rest/v1/blog_posts?select=slug,title,excerpt,meta_title,meta_description,content,published,content_sections,faqs,cta_blocks,content_blocks&published=eq.true`, {
    headers: { apikey: KEY, Authorization: `Bearer ${KEY}` },
  })
  if (!res.ok) throw new Error(`blog_posts: HTTP ${res.status}`)
  return res.json()
}

/**
 * Every slug the database has, published or not. The orphan check needs this:
 * an unpublished draft is not an orphan, it is an article waiting, and calling
 * it an orphan would teach everyone to ignore the check.
 */
async function loadAllSlugs() {
  if (FROM_FILE) {
    const dump = JSON.parse(readFileSync(FROM_FILE, 'utf8'))
    return new Set((dump.posts || []).map((p) => p.slug))
  }
  const URL_BASE = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL
  const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!URL_BASE || !KEY) return null
  const res = await fetch(`${URL_BASE}/rest/v1/blog_posts?select=slug`, {
    headers: { apikey: KEY, Authorization: `Bearer ${KEY}` },
  })
  if (!res.ok) throw new Error(`blog_posts slugs: HTTP ${res.status}`)
  return new Set((await res.json()).map((r) => r.slug))
}

const posts = await load()
const ALL_SLUGS = posts ? await loadAllSlugs() : null
const TOOL_TEXT = posts ? await loadToolText() : new Map()

if (posts) {
  const failures = []
  const unrecorded = []
  const recheck = []
  let facts = 0
  let ledgerClaims = 0

  for (const post of posts) {
    // Everything a reader or a search result can see, not just the body: the
    // excerpt and meta description carried the same stale dates and the same
    // dead Cursor plan ladder the body did.
    const blob = comparisonBlob(post.content)
    const compared = blob
      ? [blob.toolA && blob.toolA.slug, blob.toolB && blob.toolB.slug]
          .filter(Boolean)
          .flatMap((slug) => TOOL_TEXT.get(slug) || [])
      : []
    const rendered = [
      ...stringsOf(post.content_sections),
      ...stringsOf(post.faqs),
      ...stringsOf(post.cta_blocks),
      ...stringsOf(post.content_blocks),
      ...stringsOf(blob),
      ...compared,
    ]
    const text = [post.title, post.excerpt, post.meta_title, post.meta_description, post.content]
      .map(toText)
      .filter(Boolean)
      .concat(rendered.map(norm).filter(Boolean))
      .join(' ')
    const entry = LEDGER[post.slug]
    if (!entry) {
      failures.push(`${post.slug}: published article has no entry in data/article-facts.json`)
      continue
    }

    const finds = []
    for (const claim of entry.claims || []) {
      ledgerClaims++
      const find = norm(claim.find)
      finds.push(lower(find))
      if (!text.includes(find)) {
        failures.push(`${post.slug}: ledger claim no longer appears in the article, so it was edited without a fresh read: "${find}" (source ${claim.source || claim.kind || 'none'})`)
      }
      if (claim.volatile) recheck.push({ slug: post.slug, find, source: claim.source, readOn: claim.readOn })
    }
    const covered = (token) => finds.some((f) => f.includes(lower(token)))

    // Rule 1: retired model names.
    for (const { tool, name } of RETIRED) {
      const re = new RegExp(`(^|[^a-z0-9])${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-z0-9]|$)`, 'i')
      if (re.test(text)) {
        failures.push(`${post.slug}: names "${name}", which ${tool} no longer publishes (see data/vendor-facts.json retired)`)
      }
    }

    // Rule 2: model names must be in a verified vendor list or in the ledger.
    const seen = new Set()
    for (const m of text.matchAll(MODEL_RE)) {
      const name = lower(m[0])
      if (seen.has(name)) continue
      seen.add(name)
      if (VERIFIED_MODELS.has(name)) continue
      // a longer verified name that contains this one still counts ("gpt-6" in "gpt-6.2 sol")
      if ([...VERIFIED_MODELS].some((v) => v.includes(name) || name.includes(v))) continue
      if (covered(m[0])) continue
      unrecorded.push({ slug: post.slug, text: `${post.slug}: model name "${m[0]}" is not in any vendor record and no ledger entry covers it`, token: m[0] })
    }

    // Rule 3: every price, percentage and K/M figure needs a ledger entry.
    for (const m of text.matchAll(HARD)) {
      facts++
      const token = trimToken(m[0])
      if (covered(token) || covered(m[0])) continue
      const at = Math.max(0, m.index - 70)
      unrecorded.push({ slug: post.slug, text: `${post.slug}: ${token} — no ledger entry covers it. Context: "…${text.slice(at, m.index + m[0].length + 40)}…"`, token })
    }
  }

  // The other direction, which nothing checked until 30 December: a record in
  // data/article-facts.json with no published article behind it. Three records
  // (elevenlabs-review, murf-review, se-ranking-pricing) were written for drafts
  // that went onto tool pages on 18 December and never were blog posts, and
  // nobody noticed for twelve days: the guard only ever walked posts, so an
  // orphan was invisible and quietly inflated the counts on /how-we-check.
  // A record that has moved says so with movedTo, and that is the only shape
  // allowed to have no article.
  const knownSlugs = ALL_SLUGS || new Set(posts.map((p) => p.slug))
  const orphans = []
  const movedRecords = []
  for (const [slug, entry] of Object.entries(LEDGER)) {
    if (knownSlugs.has(slug)) continue
    if (entry.movedTo) {
      movedRecords.push(`${slug} -> ${entry.movedTo}`)
      continue
    }
    orphans.push(slug)
  }
  if (movedRecords.length) {
    console.log(`\nrecords whose review now lives on a tool page (${movedRecords.length}):`)
    for (const r of movedRecords) console.log(`  ${r}`)
  }
  if (orphans.length) {
    console.error(`\n${orphans.length} record(s) in data/article-facts.json with no published article and no movedTo:`)
    for (const o of orphans) console.error(`  ${o}`)
    console.error('  Either the article exists and should be published, or the record describes content that now lives elsewhere: add "movedTo": "/tools/<slug>" to say where.')
  }

  if (unrecorded.length) {
    console.error(`\n${unrecorded.length} fact(s) with no source in data/article-facts.json:\n`)
    for (const u of unrecorded) console.error('  ' + u.text)
  }

  if (failures.length) {
    console.error(`\n${failures.length} article fact failure(s):\n`)
    for (const f of failures) console.error('  ' + f)
  }

  // The re-check list: the same volatile claims the guard knows about, minus the
  // duplicates a sentence can produce. Only claims past their re-read date are
  // printed on a normal build; --list-recheck prints the whole list, which is what
  // a scheduled re-check works from.
  const seenRecheck = new Set()
  const unique = recheck.filter((r) => {
    const k = `${r.slug}|${r.find}`
    if (seenRecheck.has(k)) return false
    seenRecheck.add(k)
    return true
  })
  const MAX_AGE_DAYS = 30
  const now = Date.now()
  const due = unique.filter((r) => {
    const t = Date.parse(r.readOn)
    return !Number.isFinite(t) || now - t > MAX_AGE_DAYS * 86400000
  })
  const show = process.argv.includes('--list-recheck') ? unique : due
  if (show.length) {
    console.log(`\n${process.argv.includes('--list-recheck') ? 'volatile facts' : 'volatile facts past their re-read date'} (${show.length} of ${unique.length}):`)
    for (const r of show) console.log(`  ${r.slug}  ${r.readOn}  ${r.source || 'no source'}\n    ${r.find.slice(0, 110)}`)
  }

  if (failures.length || unrecorded.length || orphans.length) {
    console.error(`\narticle facts: FAILED (${facts} figures checked, ${ledgerClaims} ledger claims)`)
    process.exit(1)
  }
  console.log(`article facts: ${posts.length} articles, ${facts} figures and ${ledgerClaims} ledger claims agree with their sources, exit 0`)
}
