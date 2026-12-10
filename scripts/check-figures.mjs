#!/usr/bin/env node
import { readFileSync, existsSync } from 'node:fs'
/**
 * Every dollar value drawn in an article chart must still be backed by the
 * article that shows it, or by a dated vendor read.
 *
 * The charts in public/figures are static SVGs: nothing recomputes them when a
 * post body or a vendor page changes, so a price can drift out of a chart and
 * the chart keeps looking authoritative. This guard reads each chart, pulls the
 * money out of it, and checks it against a declared source:
 *
 *   body      every $ value must appear in that post's own content
 *   vendor    every $ value must appear in the post content AND in the dated
 *             vendor read under public/figures/sources/<figure>.json
 *   computed  the values are ratios, so they cannot appear verbatim; each one
 *             must be a division of two numbers the post states
 *   diagram   no money in the drawing, nothing to check
 *
 * A chart that is the only home for a price is the failure this exists for: the
 * reader cannot check it and nothing on the page disagrees with it.
 *
 * Usage: node scripts/check-figures.mjs
 *   --from-file dump.json   [{ slug, content }] or { posts: [...] }  (offline)
 *   --allow-skip            no-op when the build has no database credentials
 */

const FROM_FILE = (() => {
  const i = process.argv.indexOf('--from-file')
  return i > -1 ? process.argv[i + 1] : null
})()

const FIG = new URL('../public/figures/', import.meta.url)
const CHARTS = [
  { slug: 'what-is-grok-build', file: 'grok-build-plan-prices-per-month.svg', from: 'body' },
  { slug: 'what-is-grok-build', file: 'grok-build-plan-picker-by-user-type.svg', from: 'body' },
  { slug: 'what-is-grok-build', file: 'grok-build-cursor-to-grok-build-timeline.svg', from: 'diagram' },
  { slug: 'best-ai-chatbot-small-business', file: 'chatbot-cost-300.svg', from: 'body' },
  { slug: 'best-ai-chatbot-small-business', file: 'chatbot-cost-1500.svg', from: 'body' },
  { slug: 'best-ai-chatbot-small-business', file: 'chatbot-cost-per-conversation.svg', from: 'computed' },
  { slug: 'zapier-alternatives-small-business', file: 'cost-2500-runs.svg', from: 'body' },
  { slug: 'zapier-alternatives-small-business', file: 'zapier-ladder.svg', from: 'vendor' },
  { slug: 'zapier-alternatives-small-business', file: 'billing-units.svg', from: 'diagram' },
  { slug: 'zapier-alternatives-small-business', file: 'app-counts.svg', from: 'diagram' },
  { slug: 'the-complete-guide-to-ai-assisted-coding-tools-techniques-best-practices', file: 'ai-coding-prompt-anatomy.svg', from: 'diagram' },
  { slug: 'the-complete-guide-to-ai-assisted-coding-tools-techniques-best-practices', file: 'ai-coding-task-breakdown.svg', from: 'diagram' },
  { slug: 'the-complete-guide-to-ai-assisted-coding-tools-techniques-best-practices', file: 'ai-coding-agentic-vs-judgment.svg', from: 'diagram' },
  { slug: 'how-to-use-n8n-to-automate-basic-daily-tasks', file: 'n8n-first-workflow-flow.svg', from: 'diagram' },
  { slug: 'how-to-use-n8n-to-automate-basic-daily-tasks', file: 'n8n-five-automations.svg', from: 'diagram' },
  { slug: 'how-to-build-professional-automation-with-n8n', file: 'n8n-lead-capture-workflow.svg', from: 'diagram' },
]

const money = (s) => [...new Set((s.match(/\$[0-9][0-9,]*(?:\.[0-9]+)?/g) || []))]
const toNum = (v) => Number(String(v).replace(/[$,]/g, ''))
const variants = (v) => {
  const n = toNum(v)
  const plain = Number.isInteger(n) ? String(n) : n.toFixed(2)
  return [plain, plain.replace(/\B(?=(\d{3})+(?!\d))/g, ','), n.toFixed(2)]
}
const states = (text, v) =>
  variants(v).some((f) => new RegExp(`(?<![\\d.])${f.replace('.', '\\.')}(?![\\d])`).test(text))

const textOf = (html) =>
  String(html || '')
    .replace(/&#36;/g, '$')
    .replace(/&nbsp;/g, ' ')
    .replace(/&#\d+;|&[a-z]+;/gi, ' ')
    .replace(/<[^>]+>/g, ' ')

const numbersIn = (text) => {
  const out = []
  for (const m of text.matchAll(/(?<![\d.,])(\d[\d,]*(?:\.\d+)?)(?![\d])/g)) out.push(toNum(m[1]))
  return out
}

async function loadPosts() {
  if (FROM_FILE) {
    const raw = JSON.parse(readFileSync(FROM_FILE, 'utf8'))
    const rows = Array.isArray(raw) ? raw : raw.posts || []
    return new Map(rows.map((r) => [r.slug, textOf(r.content)]))
  }
  const URL_BASE = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL
  const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!URL_BASE || !KEY) {
    if (process.argv.includes('--allow-skip')) {
      console.warn('figure check skipped: no NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY in this environment')
      process.exit(0)
    }
    console.error('NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required (or pass --from-file)')
    process.exit(1)
  }
  const res = await fetch(`${URL_BASE}/rest/v1/blog_posts?select=slug,content`, {
    headers: { apikey: KEY, authorization: `Bearer ${KEY}` },
  })
  if (!res.ok) {
    console.error(`blog_posts -> ${res.status} ${await res.text()}`)
    process.exit(1)
  }
  const rows = await res.json()
  return new Map(rows.map((r) => [r.slug, textOf(r.content)]))
}

const posts = await loadPosts()
let failures = 0

for (const chart of CHARTS) {
  const path = new URL(chart.file, FIG)
  if (!existsSync(path)) {
    console.log(`MISSING FILE  ${chart.file}`)
    failures++
    continue
  }
  const values = money(readFileSync(path, 'utf8'))
  if (chart.from === 'diagram' || values.length === 0) {
    console.log(`ok (no money)  ${chart.file}`)
    continue
  }

  const body = posts.get(chart.slug)
  if (body == null) {
    console.log(`NO POST        ${chart.file}  (${chart.slug} is not in the database)`)
    failures++
    continue
  }

  const problems = []

  if (chart.from === 'computed') {
    const nums = numbersIn(body)
    for (const v of values) {
      const target = toNum(v)
      let found = states(body, v)
      if (!found) {
        for (const a of nums) {
          for (const b of nums) {
            if (b > 0 && Math.abs(a / b - target) <= 0.0051) { found = true; break }
          }
          if (found) break
        }
      }
      if (!found) problems.push(`${v} is not stated or divisible from the post's numbers`)
    }
  } else {
    for (const v of values) if (!states(body, v)) problems.push(`${v} is not in the post body`)
    if (chart.from === 'vendor') {
      const snap = new URL(`sources/${chart.file.replace(/\.svg$/, '.json')}`, FIG)
      if (!existsSync(snap)) {
        problems.push(`no vendor record at ${snap.pathname.replace(process.cwd() + '/', '')}`)
      } else {
        const record = JSON.parse(readFileSync(snap, 'utf8'))
        const flat = JSON.stringify(record)
        for (const v of values) if (!states(flat, v)) problems.push(`${v} is not in the vendor record`)
      }
    }
  }

  if (problems.length) {
    console.log(`FAIL           ${chart.file}`)
    for (const p of problems) console.log(`               ${p}`)
    failures++
  } else {
    console.log(`ok             ${chart.file}  ${values.join(' ')}`)
  }
}

console.log(
  failures
    ? `\n${failures} chart(s) carry a value nothing on the page backs. A number that lives only in a picture is unverifiable and goes stale silently.`
    : '\nEvery chart matches the post that shows it.'
)
process.exit(failures ? 1 : 0)
