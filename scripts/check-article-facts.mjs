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
  const res = await fetch(`${URL_BASE}/rest/v1/blog_posts?select=slug,title,excerpt,meta_title,meta_description,content,published&published=eq.true`, {
    headers: { apikey: KEY, Authorization: `Bearer ${KEY}` },
  })
  if (!res.ok) throw new Error(`blog_posts: HTTP ${res.status}`)
  return res.json()
}

const posts = await load()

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
    const text = [post.title, post.excerpt, post.meta_title, post.meta_description, post.content]
      .map(toText)
      .filter(Boolean)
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
      unrecorded.push(`${post.slug}: model name "${m[0]}" is not in any vendor record and no ledger entry covers it`)
    }

    // Rule 3: every price, percentage and K/M figure needs a ledger entry.
    for (const m of text.matchAll(HARD)) {
      facts++
      const token = trimToken(m[0])
      if (covered(token) || covered(m[0])) continue
      const at = Math.max(0, m.index - 70)
      unrecorded.push(`${post.slug}: ${token} — no ledger entry covers it. Context: "…${text.slice(at, m.index + m[0].length + 40)}…"`)
    }
  }

  if (unrecorded.length) {
    console.error(`\n${unrecorded.length} fact(s) with no source in data/article-facts.json:\n`)
    for (const u of unrecorded) console.error('  ' + u)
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

  if (failures.length || unrecorded.length) {
    console.error(`\narticle facts: FAILED (${facts} figures checked, ${ledgerClaims} ledger claims)`)
    process.exit(1)
  }
  console.log(`article facts: ${posts.length} articles, ${facts} figures and ${ledgerClaims} ledger claims agree with their sources, exit 0`)
}
