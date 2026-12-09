#!/usr/bin/env node
import { existsSync, readFileSync } from 'node:fs'
/**
 * Content and pricing data checks.
 *
 * Three classes of error this catches, all of which shipped to the live site
 * before it existed:
 *
 *  1. Quote-only tiers stored with a price of 0, which makes an Enterprise or
 *     "contact sales" plan render as a free plan.
 *  2. A starting_price that contradicts the tool's own plan rows.
 *  3. A blog post tagged into a category that holds no published post. The
 *     category route 404s for those on purpose, so any link to it is dead.
 *  4. A published tool whose social preview image is missing from public/,
 *     which renders every share of that page as a broken card.
 *
 * Usage: node scripts/check-data.mjs
 *   needs NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in the env
 */

const URL_BASE = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY
if (!URL_BASE || !KEY) {
  // In a build we pass --allow-skip: the key is not always exposed to the
  // build step, and a missing key must not look like a data problem. Everywhere
  // else the checks stay strict.
  if (process.argv.includes('--allow-skip')) {
    console.warn('data check skipped: NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY not in this environment')
    process.exit(0)
  }
  console.error('NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required')
  process.exit(1)
}

const QUOTE_ONLY = /contact|quote|custom|enterprise|talk to|book a demo/i
const failures = []

// Links inside published posts must point at a tool page that exists. This is
// how /tools/cursor survived after the tool became /tools/grok-build: the
// content was in the database and nothing read it.


async function rest(path) {
  const res = await fetch(`${URL_BASE}/rest/v1${path}`, {
    headers: { apikey: KEY, authorization: `Bearer ${KEY}` },
  })
  if (!res.ok) throw new Error(`${path} -> ${res.status} ${await res.text()}`)
  return res.json()
}

// 1. No plan may be stored at 0 while its label says it is a quote.
const plans = await rest('/tool_pricing_plans?select=id,tool_id,plan_name,price,price_label')
for (const p of plans) {
  const label = `${p.plan_name || ''} ${p.price_label || ''}`
  if (p.price === 0 && QUOTE_ONLY.test(label)) {
    failures.push(`plan ${p.plan_name} (tool ${p.tool_id}) is stored at 0 but reads as quote-only: set price to null`)
  }
}

// 2. starting_price must agree with a plan row, or say Free / self-hosted.
const tools = await rest('/ai_tools?select=id,slug,name,starting_price,website_url')
for (const t of tools) {
  const own = plans.filter((p) => p.tool_id === t.id)
  const sp = (t.starting_price || '').trim()
  if (!t.website_url || !/^https:\/\//.test(t.website_url)) {
    failures.push(`tool ${t.slug}: website_url is missing or not https`)
  }
  if (!sp) continue
  // Free and non-numeric descriptors are legitimate starting prices.
  if (/^(free|invite only|contact sales|waitlist|coming soon)/i.test(sp)) continue
  const amount = Number((sp.match(/(\d+(?:\.\d+)?)/) || [])[1])
  if (!Number.isFinite(amount)) {
    failures.push(`tool ${t.slug}: starting_price "${sp}" carries no readable amount`)
    continue
  }
  const matches = own.some((p) => Number(p.price) === amount)
  if (!matches) {
    failures.push(
      `tool ${t.slug}: starting_price "${sp}" does not match any plan row (${own
        .map((p) => p.price)
        .join(', ')}). Either fix the record or clear it so the tile derives from the plans.`
    )
  }
}

// 3. Every published post's category must hold at least one published post.
const posts = await rest('/blog_posts?select=slug,category_slug,published,published_date')
const liveCategories = new Set(
  posts
    .filter((p) => p.published && (!p.published_date || new Date(p.published_date) <= new Date()))
    .map((p) => p.category_slug)
)
for (const p of posts) {
  if (p.published && p.category_slug && !liveCategories.has(p.category_slug)) {
    failures.push(`post ${p.slug}: category "${p.category_slug}" has no live published post, so its category link 404s`)
  }
}

// 4. Links inside published posts must point at a tool page that exists.
// This is how /tools/cursor survived after the tool moved to /tools/grok-build:
// the links live in the database and nothing read them.
const toolSlugs = new Set((tools || []).map((t) => t.slug))
const postsWithContent = await rest('/blog_posts?select=slug,content')
for (const post of postsWithContent) {
  const found = new Set((post.content || '').match(/\/tools\/[a-z0-9-]+/g) || [])
  for (const href of found) {
    const slug = href.replace('/tools/', '')
    if (slug === 'category') continue
    if (!toolSlugs.has(slug)) {
      failures.push(`post ${post.slug}: links to ${href}, which is not a tool page`)
    }
  }
}

// 5. A URL that has been public must keep resolving: either the tool still has
// that slug, or next.config.ts redirects it. This is the pin. The Cursor page
// became Grok Build and the old URL only survived because a redirect was added
// by hand; nothing would have caught it if that had been forgotten.
const liveSlugs = JSON.parse(readFileSync(new URL('./live-slugs.json', import.meta.url), 'utf8')).slugs
const nextConfig = readFileSync(new URL('../next.config.ts', import.meta.url), 'utf8')
const redirectSources = new Set(
  [...nextConfig.matchAll(/source:\s*['"]\/tools\/([a-z0-9-]+)['"]/g)].map((m) => m[1])
)
for (const slug of Object.keys(liveSlugs)) {
  if (!toolSlugs.has(slug) && !redirectSources.has(slug)) {
    failures.push(`/tools/${slug} was public and now resolves to nothing: restore the slug or add a redirect in next.config.ts`)
  }
}

// 6. Every published tool needs a social preview image that actually exists.
// The tool page emits /images/tools/<slug>.jpg as its og:image (and as the
// image in its structured data) when the database has no og_image, and nothing
// used to check that the file was there: all 15 published tools pointed at a
// 404 for weeks, so every share rendered without an image.
const previewTools = await rest('/ai_tools?select=slug,og_image&published=eq.true')
const publicDir = new URL('../public/', import.meta.url)
for (const t of previewTools) {
  const fallback = `images/tools/${t.slug}.jpg`
  if (!existsSync(new URL(fallback, publicDir))) {
    failures.push(`tool ${t.slug}: no preview image at public/${fallback}, so its og:image 404s. Run scripts/make-og-images.py`)
  }
  const own = (t.og_image || '').trim()
  if (own && !own.startsWith('http')) {
    const local = own.replace(/^\//, '')
    if (!existsSync(new URL(local, publicDir))) {
      failures.push(`tool ${t.slug}: og_image is set to /${local}, which is not in public/`)
    }
  }
  if (own.startsWith('http') && !own.startsWith('https://')) {
    failures.push(`tool ${t.slug}: og_image is not https (${own})`)
  }
}

if (failures.length) {
  console.error(`${failures.length} data problem(s):`)
  for (const f of failures) console.error(`  ${f}`)
  process.exit(1)
}
console.log(
  `checked ${plans.length} plans, ${tools.length} tools, ${posts.length} posts, ${previewTools.length} preview images: no problems`
)
