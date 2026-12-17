#!/usr/bin/env node
import { readdirSync, readFileSync } from 'node:fs'
/**
 * No live credential may be published as content.
 *
 * The repository guards cannot see this. A post is written straight to the
 * database from the admin form, so a key pasted into an n8n walkthrough never
 * appears in a commit, a diff or a review. It is public the moment the post is
 * published, and the repository stays clean.
 *
 * This is the backstop. The publish-time gates live in the admin forms
 * (src/app/admin/blog/actions.ts and src/app/admin/tools/ToolForm.tsx) and use
 * the same detector, src/lib/secret-scan.mjs.
 *
 * What it scans:
 *   - data/*.json, the local content the build reads (always, no credentials)
 *   - every published blog post and tool, and the rows that make up their pages
 *     (features, pros, cons, plans, FAQs, review sections, alternatives,
 *     comparisons, integrations), plus categories and tags
 *   - approved visitor comments and reviews, because they are rendered too
 *
 * Exit codes, matching scripts/guards.sh:
 *   0  nothing found
 *   1  a credential or a key-shaped value is in published content: fix the
 *      content, then rebuild. Publish-side.
 *   2  nothing was checked (no credentials, or the database could not be read).
 *      Tooling-side, not a pass.
 *
 * Usage: node scripts/check-content-secrets.mjs
 *   --from-file dump.json   { posts: [{slug, content}], tools: [{slug, ...}] } (offline test)
 *   --allow-skip            no-op when the build has no database credentials
 *   --quiet                 only print on failure
 */

import { scanRecord, formatFindings } from '../src/lib/secret-scan.mjs'

const FROM_FILE = (() => {
  const i = process.argv.indexOf('--from-file')
  return i > -1 ? process.argv[i + 1] : null
})()
const ALLOW_SKIP = process.argv.includes('--allow-skip')
const QUIET = process.argv.includes('--quiet')

const URL_BASE = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY

// Content tables, and the filter that makes a row public. A draft is not
// published, so it is the publish gate's job, not the build's.
const PUBLIC_TABLES = [
  { table: 'blog_posts', filter: 'published=eq.true', label: (r) => `blog/${r.slug}` },
  { table: 'ai_tools', filter: 'published=eq.true', label: (r) => `tool/${r.slug}` },
  { table: 'categories', filter: '', label: (r) => `category/${r.slug || r.name}` },
  { table: 'tags', filter: '', label: (r) => `tag/${r.slug || r.name}` },
  { table: 'tool_comments', filter: 'approved=eq.true', label: (r) => `tool-comment/${r.id}` },
  { table: 'blog_comments', filter: 'approved=eq.true', label: (r) => `blog-comment/${r.id}` },
  // The older visitor-comment table, from before blog_comments. Nothing in the
  // app reads it today, but "nothing reads it" is a claim that can stop being
  // true without anyone touching this file, so it is scanned rather than
  // assumed dead. It has no approved column: every row is treated as public.
  { table: 'comments', filter: '', label: (r) => `comment/${r.id}` },
  // Rendered as the buttons under a tool's offer. A tracking URL is fine; a
  // webhook or a key pasted into one would be public the same way.
  { table: 'affiliate_links', filter: '', label: (r) => `affiliate-link/${r.id}` },
]

// Rows that belong to a tool page. They are public exactly when their tool is.
const TOOL_CHILD_TABLES = [
  'tool_features',
  'tool_pros',
  'tool_cons',
  'tool_pricing_plans',
  'tool_faqs',
  'tool_reviews',
  'tool_review_sections',
  'tool_alternatives',
  'tool_comparisons',
  'tool_integrations',
]

const findings = []
const unresolved = []
let records = 0
let chars = 0

function scanRow(row, where) {
  records++
  const text = JSON.stringify(row)
  chars += text.length
  for (const f of scanRecord(row, where)) findings.push(f)
}

// ---------------------------------------------------------------- local data

function scanLocalData() {
  const dir = new URL('../data/', import.meta.url)
  let names = []
  try {
    names = readdirSync(dir).filter((n) => n.endsWith('.json'))
  } catch {
    return 0
  }
  for (const name of names) {
    const raw = readFileSync(new URL(name, dir), 'utf8')
    records++
    chars += raw.length
    for (const f of scanRecord(raw, `data/${name}`)) findings.push(f)
  }
  return names.length
}

// ---------------------------------------------------------------- database

async function get(path) {
  const res = await fetch(`${URL_BASE}/rest/v1/${path}`, {
    headers: { apikey: KEY, Authorization: `Bearer ${KEY}` },
  })
  if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`)
  return res.json()
}

async function scanDatabase() {
  const publishedTools = await get('ai_tools?select=id,slug&published=eq.true')
  const publishedIds = new Set(publishedTools.map((t) => t.id))

  for (const { table, filter, label } of PUBLIC_TABLES) {
    const rows = await get(`${table}?select=*${filter ? `&${filter}` : ''}`)
    for (const row of rows) scanRow(row, label(row))
  }

  // tool_review_sections carries no tool_id: a section belongs to a review and
  // the review belongs to the tool. Without that hop every section was skipped
  // while the run still reported a clean pass, which is how 92 rows of
  // article-shaped content sat outside the scan.
  const reviewTool = new Map()
  if (TOOL_CHILD_TABLES.includes('tool_review_sections')) {
    const reviews = await get('tool_reviews?select=id,tool_id')
    for (const r of reviews) reviewTool.set(r.id, r.tool_id)
  }
  const toolIdOf = (table, row) =>
    table === 'tool_review_sections' ? reviewTool.get(row.review_id) : row.tool_id

  for (const table of TOOL_CHILD_TABLES) {
    const rows = await get(`${table}?select=*`)
    for (const row of rows) {
      const toolId = toolIdOf(table, row)
      if (toolId === undefined) {
        // A row with no tool cannot be called public or private. Say so rather
        // than skip it quietly: that is the failure this whole file exists for.
        unresolved.push(`${table}/${row.id}`)
        continue
      }
      if (!publishedIds.has(toolId)) continue
      const tool = publishedTools.find((t) => t.id === toolId)
      scanRow(row, `tool/${tool ? tool.slug : toolId}/${table}`)
    }
  }
  return publishedTools.length
}

// ---------------------------------------------------------------- run

const dataFiles = scanLocalData()

let checked = 'local data only'
if (FROM_FILE) {
  const dump = JSON.parse(readFileSync(FROM_FILE, 'utf8'))
  const rows = []
  for (const p of dump.posts || []) rows.push([`blog/${p.slug || 'post'}`, p])
  for (const t of dump.tools || []) rows.push([`tool/${t.slug || 'tool'}`, t])
  for (const r of dump.rows || []) rows.push([r.where || r.table || 'row', r.row])
  for (const [where, row] of rows) scanRow(row, where)
  checked = `${rows.length} rows from ${FROM_FILE}`
} else if (URL_BASE && KEY) {
  try {
    const tools = await scanDatabase()
    checked = `database (${tools} published tools) and ${dataFiles} data files`
  } catch (error) {
    console.error(`content secrets: NOT CHECKED - ${error instanceof Error ? error.message : error}`)
    console.error('  Nothing was scanned, so nothing is known about published content.')
    process.exit(2)
  }
} else if (!ALLOW_SKIP) {
  console.error('content secrets: NOT CHECKED - no NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY')
  console.error('  Pass --allow-skip only for a build that has no database on purpose.')
  process.exit(2)
} else {
  checked = `local data only (${dataFiles} files; no database credentials in this build)`
}

if (unresolved.length) {
  console.error(`content secrets: NOT CHECKED - ${unresolved.length} row(s) in tool tables have no tool to belong to`)
  console.error(`  ${unresolved.slice(0, 10).join(', ')}${unresolved.length > 10 ? ' ...' : ''}`)
  console.error('  Nothing is known about those rows, so this is not a pass. Fix the join, not the exit code.')
  process.exit(2)
}

if (findings.length) {
  console.error(`content secrets: FAILED - ${findings.length} finding${findings.length === 1 ? '' : 's'} in published content`)
  console.error(formatFindings(findings))
  console.error(
    '\nA published credential is a bill, an outage or a takeover, and the repository will not show it.\n' +
      'Replace it with a placeholder (sk-proj-your-key, {{ $json.webhookUrl }}) or revoke it and\n' +
      'rewrite the section, then rebuild. If a line is a deliberate example, make it obviously\n' +
      'fake: the scanner passes anything containing ... or xxxx, an env reference, or a doc host.'
  )
  process.exit(1)
}

if (!QUIET) {
  console.log(
    `content secrets: ${records} records, ${(chars / 1024).toFixed(0)} KB scanned in ${checked}, no credential found, exit 0`
  )
}
