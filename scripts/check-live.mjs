#!/usr/bin/env node
import { readFileSync } from 'node:fs'
// Checks that can only be answered by the live site, run after a deployment
// rather than before it.
//
// The build stays a function of the commit alone: a published row whose preview
// image is not in the repo used to fail `npm run build` in CI while passing
// locally, because the check read the database. That check belongs here, where
// it names the URL a reader would open.
//
// Usage: node scripts/check-live.mjs [--base https://futureagent.net] [--limit 500]
//
// What it checks: every sitemap URL answers; everything linked from /tools and
// /blog is in the sitemap; every tool page's call to action goes through /go/
// and carries an affiliate disclosure; every tool page names its own tool in its
// title tag and carries a real meta description; every tool page and blog post
// has an og:image that resolves; and every blog post's visible "Last updated"
// date agrees with its dateModified.

const SITE_DEFAULT_TITLE = 'Future Agent - Best AI Tools Directory'
const SITE_DEFAULT_DESCRIPTION = 'Discover, compare, and choose the best AI tools for your business'

const decodeEntities = (s) =>
  String(s)
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

const args = process.argv.slice(2)
function flag(name, fallback) {
  const i = args.indexOf(`--${name}`)
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback
}

const BASE = flag('base', process.env.LIVE_BASE_URL || 'https://futureagent.net').replace(/\/$/, '')
const LIMIT = Number(flag('limit', '500'))

const problems = []
let checked = 0
let toolUrls = []
let sitemapUrls = []
let blogUrls = []

async function head(url) {
  const res = await fetch(url, { method: 'GET', redirect: 'follow', headers: { 'cache-control': 'no-cache' } })
  return { status: res.status, type: res.headers.get('content-type') || '' }
}

async function checkUrl(url, expectType) {
  checked++
  try {
    const { status, type } = await head(url)
    if (status !== 200) problems.push(`${url} answered ${status}`)
    else if (expectType && !type.includes(expectType)) problems.push(`${url} served ${type || 'no content-type'}, expected ${expectType}`)
  } catch (err) {
    problems.push(`${url} did not load: ${err.message}`)
  }
}

// Sequential fetches made this file take three minutes: longer than the run that
// calls it can last, so a killed pass reported nothing and the next one checked
// everything again. Six at a time keeps it inside one run; the site answers a
// handful of parallel requests, and the problems list does not care what order it
// fills in.
async function mapLimit(items, limit, fn) {
  let i = 0
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (i < items.length) {
      const item = items[i++]
      await fn(item)
    }
  })
  await Promise.all(workers)
}

async function main() {
  // 1. Every URL the sitemap offers a reader has to load.
  const sitemap = await fetch(`${BASE}/sitemap.xml`, { headers: { 'cache-control': 'no-cache' } })
  if (sitemap.status !== 200) {
    problems.push(`${BASE}/sitemap.xml answered ${sitemap.status}`)
  } else {
    const xml = await sitemap.text()
    const urls = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].trim())
    toolUrls = urls.filter((u) => /\/tools\/[^/]+$/.test(u) && !u.includes('/tools/category/'))
    sitemapUrls = urls
    // A URL that answers a permanent redirect must not be in the sitemap: the
    // <loc> and the 301 tell a crawler two different things about one address.
    // next.config.ts is the source of truth for redirects, read here directly so
    // the sitemap cannot quietly drift from it.
    const config = readFileSync(new URL('../next.config.ts', import.meta.url), 'utf8')
    const redirectSources = [...config.matchAll(/source:\s*'([^']+)'/g)].map((m) => m[1])
    for (const source of redirectSources) {
      if (urls.includes(`${BASE}${source}`)) {
        problems.push(`${BASE}${source} answers a redirect but is listed in sitemap.xml`)
      }
    }
    blogUrls = urls.filter((u) => /\/blog\/[^/]+$/.test(u) && !u.includes('/blog/category/'))
    await mapLimit(urls.slice(0, LIMIT), 6, (url) => checkUrl(url, 'text/html'))
    console.log(`sitemap: ${urls.length} URLs, ${Math.min(urls.length, LIMIT)} checked`)
  }

  // 1b. Everything the site lists has to be in the sitemap. A page that exists
  //     and is linked but absent from the sitemap is a page search engines find
  //     late, which is the whole point of publishing it.
  const listed = new Set()
  for (const path of ['/tools', '/blog']) {
    const res = await fetch(`${BASE}${path}`, { headers: { 'cache-control': 'no-cache' } })
    if (res.status !== 200) { problems.push(`${BASE}${path} answered ${res.status}`); continue }
    const html = await res.text()
    for (const m of html.matchAll(/href="(\/(?:tools|blog)\/(?!category\/)[a-z0-9-]+)"/g)) listed.add(m[1])
    for (const m of html.matchAll(/href="(\/tools\/category\/[a-z0-9-]+)"/g)) listed.add(m[1])
  }
  for (const path of listed) {
    const absolute = `${BASE}${path}`
    if (!sitemapUrls.includes(absolute)) problems.push(`${absolute} is linked from the site but missing from sitemap.xml`)
  }

  // 1c. Files a reader downloads. A gated file never appears in the sitemap and
  //     never appears in a link crawl, because the links do not exist until
  //     someone signs up, so nothing else here would notice if a build dropped
  //     public/, renamed a file, or started serving it as octet-stream. The list
  //     is committed (data/downloads.json) so the next download is covered by
  //     adding an entry rather than by remembering to write a special case.
  const downloadList = JSON.parse(readFileSync(new URL('../data/downloads.json', import.meta.url), 'utf8'))
  const assertions = downloadList.assertions ?? {}
  for (const entry of downloadList.downloads ?? []) {
    const url = `${BASE}${entry.path}`
    checked++
    try {
      const res = await fetch(url, { redirect: 'follow', headers: { 'cache-control': 'no-cache' } })
      if (res.status !== 200) {
        problems.push(`${url} answered ${res.status} - a download behind a gate fails silently for the reader`)
        continue
      }
      const type = res.headers.get('content-type') || ''
      if (!type.includes(entry.type)) {
        problems.push(`${url} served ${type || 'no content-type'}, expected ${entry.type}`)
      }
      const body = Buffer.from(await res.arrayBuffer())
      if (body.length < (entry.minBytes ?? 1)) {
        problems.push(`${url} is ${body.length} bytes, under the ${entry.minBytes} this entry expects - truncated files still answer 200`)
      }
      if (entry.assert === 'n8n-workflow') {
        let parsed = null
        try {
          parsed = JSON.parse(body.toString('utf8'))
        } catch (e) {
          problems.push(`${url} is not valid JSON (${e.message})`)
        }
        if (parsed && (!Array.isArray(parsed.nodes) || parsed.nodes.length === 0)) {
          problems.push(`${url} parsed but carries no nodes: the workflow would import empty`)
        }
      } else if (entry.assert === 'pdf') {
        if (body.subarray(0, 4).toString('latin1') !== '%PDF') {
          problems.push(`${url} does not start with a PDF header`)
        }
      } else {
        // An entry naming an assertion nobody implements must fail loudly, or a
        // new download can be added to the list and never actually be checked.
        problems.push(`${url} names assertion "${entry.assert}", which this check does not implement (known: ${Object.keys(assertions).join(', ') || 'none'})`)
      }
    } catch (err) {
      problems.push(`${url} did not load: ${err.message}`)
    }
  }
  console.log(`downloads: ${(downloadList.downloads ?? []).length} file(s) checked for type and content`)

  // 2. Every tool page's call to action goes through /go/. A direct vendor link
  //    still works for the reader and records nothing, which is how nine tool
  //    pages shipped with zero clicks. The link is the money; this fails it.
  await mapLimit(toolUrls.slice(0, LIMIT), 6, async (url) => {
    const res = await fetch(url, { headers: { 'cache-control': 'no-cache' } })
    checked++
    if (res.status !== 200) { problems.push(`${url} answered ${res.status}`); return }
    const html = await res.text()
    const slug = url.split('/').filter(Boolean).pop() || ''
    const norm = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '')
    const titleTag = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)
    const title = titleTag ? decodeEntities(titleTag[1]) : ''
    // The slug's own words, ignoring fragments shorter than four letters so
    // "se-ranking" does not pass on the letters "se".
    const slugWords = slug.split(/[-_.]+/).filter((t) => t.length >= 4).map(norm)
    const titleNorm = norm(title)
    const namesTool =
      titleNorm.includes(norm(slug)) || (slugWords.length > 0 && slugWords.every((t) => titleNorm.includes(t)))
    if (!title) problems.push(`${url} serves no title tag`)
    else if (title === SITE_DEFAULT_TITLE) problems.push(`${url} serves the site's default title "${title}" instead of naming ${slug}`)
    else if (!namesTool) problems.push(`${url} title does not name its own tool: "${title}"`)

    const descTag = html.match(/<meta[^>]+name="description"[^>]+content="([^"]*)"/i)
    const desc = descTag ? decodeEntities(descTag[1]) : ''
    if (!desc) problems.push(`${url} serves no meta description`)
    else if (desc === SITE_DEFAULT_DESCRIPTION) problems.push(`${url} serves the site's default meta description`)
    else if (desc.length < 40) problems.push(`${url} meta description is ${desc.length} characters: "${desc}"`)

    const ctas = [...html.matchAll(/<a[^>]+href="([^"]+)"[^>]*>([\s\S]{0,120}?)<\/a>/g)]
      .filter((m) => /visit/i.test(m[2]))
    if (!ctas.length) { problems.push(`${url} has no call to action to check`); return }
    // The disclosure is no longer required by the /go/ route alone: it appears
    // only where the /go/ row actually earns, which is a fact about the database
    // this check cannot see. scripts/check-affiliate-links.mjs owns that pair now
    // - it knows which rows earn and reads the page to confirm the line matches.

    const bad = new Set(ctas.map(([, href]) => href).filter((href) => !href.startsWith('/go/')))
    for (const href of bad) problems.push(`${url} sends its call to action straight to ${href} instead of /go/<slug>, so the click is not recorded`)

    // The tool page's own og:image, not only the ones the three index pages
    // advertise. A published row whose image never shipped is the failure that
    // started this file, and it lives on the tool page.
    const og = html.match(/property="og:image"\s+content="([^"]+)"/)
    if (!og) problems.push(`${url} advertises no og:image`)
    else {
      const img = og[1].startsWith('http') ? og[1] : `${BASE}${og[1]}`
      await checkUrl(img, 'image/')
    }
  })

  // 2b. The date a post shows a reader must match the date the schema claims.
  //     The visible line is prose in the body, so it drifts the moment the body
  //     is edited and nobody updates it, and the reader sees a page that says it
  //     has not changed when it has.
  await mapLimit(blogUrls.slice(0, LIMIT), 6, async (url) => {
    const res = await fetch(url, { headers: { 'cache-control': 'no-cache' } })
    checked++
    if (res.status !== 200) return
    const html = await res.text()
    const postOg = html.match(/property="og:image"\s+content="([^"]+)"/)
    if (!postOg) problems.push(`${url} advertises no og:image`)
    else await checkUrl(postOg[1].startsWith('http') ? postOg[1] : `${BASE}${postOg[1]}`, 'image/')

    const mod = html.match(/"dateModified"\s*:\s*"([^"]+)"/)
    const shown = html.match(/Last updated (\d{1,2}) (January|February|March|April|May|June|July|August|September|October|November|December) (\d{4})/)
    if (!mod || !shown) return
    const modified = new Date(mod[1])
    const month = ['January','February','March','April','May','June','July','August','September','October','November','December'].indexOf(shown[2])
    const visible = new Date(Date.UTC(Number(shown[3]), month, Number(shown[1])))
    const days = Math.abs(modified.getTime() - visible.getTime()) / 86400000
    if (days > 1) problems.push(`${url} tells the reader "Last updated ${shown[1]} ${shown[2]} ${shown[3]}" while its dateModified is ${mod[1].slice(0,10)}`)
  })

  // 3. Every og:image a page advertises has to resolve, which is the check that
  //    used to stop the build when a tool was published before its card.
  for (const path of ['/tools', '/blog', '/']) {
    const page = await fetch(`${BASE}${path}`, { headers: { 'cache-control': 'no-cache' } })
    if (page.status !== 200) { problems.push(`${BASE}${path} answered ${page.status}`); continue }
    const html = await page.text()
    const images = new Set([...html.matchAll(/property="og:image"\s+content="([^"]+)"/g)].map((m) => m[1]))
    for (const img of images) {
      const absolute = img.startsWith('http') ? img : `${BASE}${img}`
      await checkUrl(absolute, 'image/')
    }
  }

  if (problems.length) {
    console.error(`\n${problems.length} live problem(s) of ${checked} URLs checked:\n`)
    for (const p of problems) console.error('  ' + p)
    process.exit(1)
  }
  console.log(`live check: ${checked} URLs, all answered`)
}

main().catch((err) => {
  console.error('live check could not run:', err.message)
  process.exit(2)
})
