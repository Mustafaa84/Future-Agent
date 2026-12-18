#!/usr/bin/env node
// Move a published review from its blog post onto the tool page.
//
// The review body lives in the tool page's review sections, not in a second
// copy on /blog. This reads the post once, splits it on its <h2> headings, and
// writes the sections for the tool. It exists because doing it by hand is how
// a flattened table ("What one unit isOne action step") reaches a page: the
// post renders some wide tables as grids, and plain text has no grid.
//
// Usage:
//   node scripts/move-review-to-tool.mjs --post pabbly-connect-review --tool pabbly-connect --dry-run
//   node scripts/move-review-to-tool.mjs --post pabbly-connect-review --tool pabbly-connect --write
//
// Needs NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.

const { readFileSync } = await import('node:fs')

const args = process.argv.slice(2)
const opt = (name, fallback) => {
  const i = args.indexOf(`--${name}`)
  return i >= 0 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : fallback
}
const POST = opt('post')
const FILE = opt('file')
const TOOL = opt('tool')
const WRITE = args.includes('--write')
if ((!POST && !FILE) || !TOOL) {
  console.error('need --post <slug> or --file <path>, and --tool <slug>')
  process.exit(2)
}

const BASE = process.env.NEXT_PUBLIC_SUPABASE_URL
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY
if (!BASE || !KEY) {
  console.error('need NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY')
  process.exit(2)
}
const headers = { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' }

async function rest(path, init = {}) {
  // Always ask for the row back: a POST without this answers 201 with an empty
  // body, and the caller then has no id to write the sections against.
  const res = await fetch(`${BASE}/rest/v1${path}`, {
    headers: { ...headers, Prefer: 'return=representation' },
    ...init,
  })
  if (!res.ok) throw new Error(`${path}: ${res.status} ${await res.text()}`)
  if (res.status === 204) return null
  // A POST without return=representation answers 201 with an empty body.
  const text = await res.text()
  return text ? JSON.parse(text) : null
}

const decode = (s) => s
  .replace(/&#x27;/g, "'").replace(/&#39;/g, "'").replace(/&quot;/g, '"')
  .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')

function toText(chunk) {
  let s = chunk.replace(/<table[\s\S]*?<\/table>/g, '\n')
  s = s.replace(/<(script|style)[\s\S]*?<\/\1>/g, '')
  s = s.replace(/<\/?(ul|ol)[^>]*>/g, '\n').replace(/<li[^>]*>/g, '• ').replace(/<\/li>/g, '\n')
  s = s.replace(/<br\s*\/?>/g, '\n').replace(/<\/(p|div|h3|h4|blockquote)>/g, '\n\n')
  s = s.replace(/<img[^>]*>/g, '').replace(/<[^>]+>/g, '')
  const lines = decode(s).split('\n').map((l) => l.replace(/[ \t]+/g, ' ').trim())
  const out = []
  for (const line of lines) {
    // A stripped table leaves its row labels behind as bare short lines.
    if (!line) { if (out.length && out[out.length - 1] !== '') out.push(''); continue }
    if (line.length < 28 && !line.startsWith('•') && !line.trim().endsWith('?')) continue
    // A post renders some wide tables as a grid of divs, so those cells arrive
    // glued together ("What one unit isOne action step"). They are not prose
    // and the page's own plan and comparison blocks carry the numbers.
    if (/[a-z]{2}[A-Z][a-z]/.test(line) && line.length < 240) continue
    // The same glue with an acronym as the second cell ("LicenceSSO, translation…").
    if (/[a-z][A-Z]{2}/.test(line) && line.length < 240) continue
    if (/^(What one unit|What does not count|What else you get|Plan that covers|Price\$|Annual\$|Monthly\$|Year one\$|Tasks\$|Storage\d)/.test(line)) continue
    out.push(line)
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim()
}

const post = FILE
  ? { content: readFileSync(FILE, 'utf8') }
  : (await rest(`/blog_posts?select=content&slug=eq.${POST}`))[0]
if (!post) throw new Error(`no post ${POST}`)
const [tool] = await rest(`/ai_tools?select=id,name&slug=eq.${TOOL}`)
if (!tool) throw new Error(`no tool ${TOOL}`)

const parts = post.content.split(/<h2[^>]*>([\s\S]*?)<\/h2>/)
const introMatch = parts[0].match(/<p[^>]*>\s*<strong>Short answer\.?<\/strong>[\s\S]*?<\/p>/)
const intro = (introMatch ? toText(introMatch[0]) : toText(parts[0].slice(0, 800))).replace(/^Short answer\.?\s*/, '')

const sections = []
for (let i = 1; i < parts.length; i += 2) {
  const title = decode(parts[i].replace(/<[^>]+>/g, '')).trim()
  const body = parts[i + 1] || ''
  const images = [...body.matchAll(/<img[^>]*src="(\/figures\/[a-z0-9-]+\.svg)"/g)].map((m) => m[1])
  sections.push({ title, content: toText(body), image_url: images[0] || null })
}

const [review] = await rest(`/tool_reviews?select=id&tool_id=eq.${tool.id}`)
console.log(`${POST || FILE} -> /tools/${TOOL}: ${sections.length} sections, intro ${intro.length} chars`)
for (const s of sections) console.log(`  ${s.title}  (${s.content.length} chars${s.image_url ? ', ' + s.image_url : ''})`)

if (!WRITE) {
  console.log('\ndry run; pass --write to replace the sections')
  process.exit(0)
}

let reviewId = review?.id
if (!reviewId) {
  const [created] = await rest('/tool_reviews', { method: 'POST', body: JSON.stringify([{ tool_id: tool.id, intro }]) })
  reviewId = created.id
} else {
  await rest(`/tool_reviews?id=eq.${reviewId}`, { method: 'PATCH', body: JSON.stringify({ intro }) })
}
await rest(`/tool_review_sections?review_id=eq.${reviewId}`, { method: 'DELETE' })
await rest('/tool_review_sections', {
  method: 'POST',
  body: JSON.stringify(sections.map((s, i) => ({ review_id: reviewId, title: s.title, content: s.content, sort_order: i + 1, image_url: s.image_url }))),
})
console.log(`written: ${sections.length} sections on review ${reviewId}`)
