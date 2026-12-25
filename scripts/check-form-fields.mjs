#!/usr/bin/env node
/**
 * Every post and tool must be savable from its own admin form.
 *
 * Why this exists: a record that cannot be saved is a record that cannot be
 * corrected, and the failure is silent. The browser blocks the submit on its own
 * form validation - no request is sent, no error is shown, the button simply does
 * nothing - so a wrong figure on that page could not have been fixed at all.
 *
 * Two cases reached the database before this guard existed:
 *   - featured_image is <input type="url">, and posts stored a relative path such
 *     as /figures/heroes/<slug>.png. The browser refuses any submit with
 *     "Please enter a URL".
 *   - meta_description is maxlength=160, and posts were stored over it, so the
 *     field is too long and the form will not submit.
 *
 * The limits below are read from the admin forms themselves:
 *   src/app/admin/blog/BlogPostForm.tsx  - featured_image type=url,
 *     excerpt maxLength 200, meta_title maxLength 60, meta_description maxLength 160
 *   src/app/admin/tools/ToolForm.tsx     - website_url, affiliate_url and og_image
 *     are all type=url
 * If a form gains a constraint, add it here in the same commit: a guard checking
 * last month's limits certifies a page you cannot save.
 *
 * Checked across every record, published or draft, not only the ones that broke.
 *
 * Usage:
 *   node scripts/check-form-fields.mjs
 *   node scripts/check-form-fields.mjs --self-test          prove the checks catch both classes
 *   node scripts/check-form-fields.mjs --from-file dump.json  { posts: [...], tools: [...] }
 *   node scripts/check-form-fields.mjs --allow-skip         no-op when the build has no credentials
 *
 * Exit: 0 every record savable; 1 at least one would be blocked by its own form;
 *       2 the records could not be read (tooling, nothing was checked).
 */

import { readFileSync } from 'node:fs'

// From BlogPostForm.tsx.
const POST_LIMITS = {
  excerpt: 200,
  meta_title: 60,
  meta_description: 160,
}
// type="url" inputs: an empty value is allowed, a relative one is not.
const POST_URL_FIELDS = ['featured_image']
const TOOL_URL_FIELDS = ['website_url', 'affiliate_url', 'og_image']
// ToolForm.tsx puts no maxlength on its meta fields, so the browser will happily
// save a paragraph where a search-result snippet belongs. A tool page whose meta
// description runs to thousands of characters is not a style problem: it is a
// body pasted into the wrong field, and the body is then rendered nowhere.
// Warned, not failed, while the existing pages are cleaned up; the band above
// BODY_IN_META is the one that must become a failure once they are.
const TOOL_META = { meta_title: 60, meta_description: 160 }
const BODY_IN_META = 1000

const args = process.argv.slice(2)
const SELF_TEST = args.includes('--self-test')
const ALLOW_SKIP = args.includes('--allow-skip')
const fromFileIdx = args.indexOf('--from-file')
const FROM_FILE = fromFileIdx > -1 ? args[fromFileIdx + 1] : null

function urlViolations(record, fields, label) {
  const out = []
  const name = record.slug || record.name || '(no slug)'
  for (const field of fields) {
    const value = (record[field] || '').trim()
    if (!value) continue
    if (!/^https?:\/\/\S+$/i.test(value)) {
      out.push({
        slug: name,
        field,
        reason: `must be an absolute http(s) URL - the ${label} form is <input type="url"> and will refuse to submit "${value}"`,
      })
    }
  }
  return out
}

function postViolations(post) {
  const out = urlViolations(post, POST_URL_FIELDS, 'post')
  const slug = post.slug || '(no slug)'
  for (const [field, limit] of Object.entries(POST_LIMITS)) {
    const value = post[field]
    if (typeof value !== 'string') continue
    if (value.length > limit) {
      out.push({
        slug,
        field,
        reason: `${value.length} characters, over the form's maxlength of ${limit} - the browser blocks the submit`,
      })
    }
  }
  return out
}

const toolViolations = (tool) => urlViolations(tool, TOOL_URL_FIELDS, 'tool')

function runSelfTest() {
  const long = (n) => 'x'.repeat(n)
  const cases = [
    ['relative featured_image is caught', () => postViolations({ slug: 'a', featured_image: '/figures/heroes/a.png' }), 1],
    ['absolute featured_image passes', () => postViolations({ slug: 'b', featured_image: 'https://example.supabase.co/x.png' }), 0],
    ['empty featured_image passes', () => postViolations({ slug: 'c', featured_image: '' }), 0],
    ['meta_description at the limit passes', () => postViolations({ slug: 'd', meta_description: long(160) }), 0],
    ['meta_description over the limit is caught', () => postViolations({ slug: 'e', meta_description: long(161) }), 1],
    ['meta_title over the limit is caught', () => postViolations({ slug: 'f', meta_title: long(61) }), 1],
    ['excerpt over the limit is caught', () => postViolations({ slug: 'g', excerpt: long(201) }), 1],
    ['a clean post passes', () => postViolations({ slug: 'h', featured_image: 'https://x.test/a.png', meta_description: long(150), meta_title: long(50), excerpt: long(150) }), 0],
    ['relative tool affiliate_url is caught', () => toolViolations({ slug: 'i', affiliate_url: '/go/i' }), 1],
    ['absolute tool urls pass', () => toolViolations({ slug: 'j', website_url: 'https://j.test', affiliate_url: 'https://j.test/?ref=1', og_image: 'https://j.test/og.png' }), 0],
    ['empty tool urls pass', () => toolViolations({ slug: 'k' }), 0],
  ]
  let failed = 0
  for (const [name, run, want] of cases) {
    const got = run().length
    const ok = got === want
    if (!ok) failed++
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${name} (expected ${want} violation(s), got ${got})`)
  }
  console.log(failed ? `form fields self-test: FAILED ${failed}` : `form fields self-test: OK, ${cases.length} cases`)
  process.exit(failed ? 1 : 0)
}

async function fetchRows(table, fields) {
  const URL_BASE = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL
  const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!URL_BASE || !KEY) return null
  const res = await fetch(`${URL_BASE}/rest/v1/${table}?select=${fields.join(',')}`, {
    headers: { apikey: KEY, Authorization: `Bearer ${KEY}` },
  })
  if (!res.ok) {
    console.error(`form fields check: could not read ${table} (HTTP ${res.status})`)
    process.exit(2)
  }
  return res.json()
}

async function load() {
  if (FROM_FILE) {
    const parsed = JSON.parse(readFileSync(FROM_FILE, 'utf8'))
    return { posts: parsed.posts || [], tools: parsed.tools || [] }
  }
  const posts = await fetchRows('blog_posts', ['slug', 'title', 'published', 'featured_image', ...Object.keys(POST_LIMITS)])
  const tools = await fetchRows('ai_tools', ['slug', 'name', ...TOOL_URL_FIELDS, ...Object.keys(TOOL_META)])
  if (posts === null || tools === null) {
    if (ALLOW_SKIP) return null
    console.error('form fields check: NOT READ - NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY are not set.')
    process.exit(2)
  }
  return { posts, tools }
}

if (SELF_TEST) runSelfTest()

const data = await load()
if (data === null) {
  console.log('form fields check: skipped (no database credentials in this environment)')
  process.exit(0)
}

const problems = []
for (const post of data.posts) problems.push(...postViolations(post))
for (const tool of data.tools) problems.push(...toolViolations(tool))

// Tool meta lengths: printed every run so the list cannot be forgotten, and so a
// body in a meta field is visible even on a green build.
const toolMeta = []
for (const tool of data.tools) {
  for (const [field, limit] of Object.entries(TOOL_META)) {
    const value = (tool[field] || '').trim()
    if (value.length <= limit) continue
    toolMeta.push({ slug: tool.slug, field, length: value.length, body: value.length > BODY_IN_META })
  }
}
// A meta field holding a body is a failure, not a warning: the text is rendered
// nowhere, so a page ships with content nobody can read. The band just over the
// snippet length stays a warning while the older pages are trimmed - it costs a
// truncated search result, not a lost paragraph.
const bodyInMeta = toolMeta.filter((m) => m.body)
for (const m of bodyInMeta) {
  problems.push({
    slug: m.slug,
    field: m.field,
    reason: `${m.length} characters - this is a body in a meta field, not a description, so nothing renders it`,
  })
}
if (toolMeta.length) {
  const trimmed = toolMeta.filter((m) => !m.body)
  console.log(`tool meta: ${toolMeta.length} field(s) over the search-snippet length across ${data.tools.length} tools` +
    (bodyInMeta.length ? `, ${bodyInMeta.length} of them long enough to be a body in the wrong field` : ''))
  for (const m of trimmed) {
    console.log(`WARN     /tools/${m.slug}  ${m.field} is ${m.length} characters (search results truncate around ${m.field === 'meta_title' ? 60 : 160})`)
  }
}

const limitsLine = `featured_image and tool URLs absolute, ${Object.entries(POST_LIMITS).map(([f, n]) => `${f} <= ${n}`).join(', ')}`
if (!problems.length) {
  console.log(`form fields: ${data.posts.length} posts and ${data.tools.length} tools, every one savable (${limitsLine})`)
  process.exit(0)
}

console.log(`form fields: ${problems.length} problem${problems.length === 1 ? '' : 's'} across ${data.posts.length} posts and ${data.tools.length} tools - each one blocks its own save`)
for (const v of problems) console.log(`BLOCKED  ${v.slug}\n         ${v.field}: ${v.reason}`)
process.exit(1)
