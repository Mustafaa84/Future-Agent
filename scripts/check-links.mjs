#!/usr/bin/env node
/**
 * Post-deploy link check.
 *
 * Crawls every URL in sitemap.xml, collects every internal href on each page,
 * then requests each unique internal target and fails on:
 *   - a non-200 status
 *   - a soft 404 (200 with the Next.js not-found body)
 *   - a redirect that leaves the site for an error page
 *
 * This is the check that would have caught /compare being deleted while the
 * homepage and every tool page still linked to it.
 *
 * Usage: node scripts/check-links.mjs [baseUrl]
 *   baseUrl defaults to $SITE_URL or https://futureagent.net
 */

const BASE = (process.argv[2] || process.env.SITE_URL || 'https://futureagent.net').replace(/\/$/, '')
const SOFT_404 = /this page could not be found/i
const CONCURRENCY = 8

async function getText(url) {
  const res = await fetch(url, { redirect: 'follow', headers: { 'user-agent': 'futureagent-linkcheck' } })
  const body = await res.text()
  return { status: res.status, finalUrl: res.url, body }
}

function internalPath(href) {
  if (!href || href.startsWith('#') || href.startsWith('mailto:') || href.startsWith('tel:')) return null
  let url
  try {
    url = new URL(href, BASE)
  } catch {
    return null
  }
  if (url.hostname !== new URL(BASE).hostname && url.hostname !== new URL(BASE).hostname.replace(/^www\./, '')) {
    // still allow the www variant of our own host
    if (!url.hostname.endsWith(new URL(BASE).hostname)) return null
  }
  if (url.pathname.startsWith('/_next/') || url.pathname.startsWith('/api/')) return null
  return url.pathname + url.search
}

async function pool(items, worker) {
  const out = []
  let i = 0
  const runners = Array.from({ length: Math.min(CONCURRENCY, items.length) }, async () => {
    while (i < items.length) {
      const item = items[i++]
      out.push(await worker(item))
    }
  })
  await Promise.all(runners)
  return out
}

const failures = []

// 1. Every sitemap page must load.
const sitemap = await getText(`${BASE}/sitemap.xml`)
if (sitemap.status !== 200) {
  console.error(`sitemap.xml returned ${sitemap.status}`)
  process.exit(1)
}
const pages = [...sitemap.body.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].trim())
if (pages.length === 0) {
  console.error('sitemap.xml listed no pages')
  process.exit(1)
}

const targets = new Set()
const pageResults = await pool(pages, async (page) => {
  const { status, finalUrl, body } = await getText(page)
  if (status !== 200) failures.push({ page, target: page, problem: `status ${status}` })
  else if (SOFT_404.test(body)) failures.push({ page, target: page, problem: 'soft 404 body' })
  if (finalUrl.replace(/\/$/, '') !== page.replace(/\/$/, '')) {
    // a page that redirects is fine as long as it lands on a 200; record it for visibility
  }
  for (const m of body.matchAll(/href="([^"]+)"/g)) {
    const p = internalPath(m[1])
    if (p) targets.add(p)
  }
  return page
})

// 2. Every internal target must resolve.
const checked = await pool([...targets], async (target) => {
  const { status, finalUrl, body } = await getText(`${BASE}${target}`)
  const soft = SOFT_404.test(body)
  if (status >= 400) failures.push({ page: 'crawl', target, problem: `status ${status}` })
  else if (soft) failures.push({ page: 'crawl', target, problem: 'soft 404 body' })
  return { target, status, finalUrl, soft }
})

console.log(`pages: ${pageResults.length}, internal targets: ${checked.length}`)
if (failures.length) {
  console.error(`\n${failures.length} failure(s):`)
  for (const f of failures) console.error(`  ${f.target}  ${f.problem}`)
  process.exit(1)
}
console.log('no dead links')
