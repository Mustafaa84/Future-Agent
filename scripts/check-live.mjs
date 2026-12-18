#!/usr/bin/env node
// Checks that can only be answered by the live site, run after a deployment
// rather than before it.
//
// The build stays a function of the commit alone: a published row whose preview
// image is not in the repo used to fail `npm run build` in CI while passing
// locally, because the check read the database. That check belongs here, where
// it names the URL a reader would open.
//
// Usage: node scripts/check-live.mjs [--base https://futureagent.net] [--limit 60]

const args = process.argv.slice(2)
function flag(name, fallback) {
  const i = args.indexOf(`--${name}`)
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback
}

const BASE = flag('base', process.env.LIVE_BASE_URL || 'https://futureagent.net').replace(/\/$/, '')
const LIMIT = Number(flag('limit', '60'))

const problems = []
let checked = 0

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

async function main() {
  // 1. Every URL the sitemap offers a reader has to load.
  const sitemap = await fetch(`${BASE}/sitemap.xml`, { headers: { 'cache-control': 'no-cache' } })
  if (sitemap.status !== 200) {
    problems.push(`${BASE}/sitemap.xml answered ${sitemap.status}`)
  } else {
    const xml = await sitemap.text()
    const urls = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].trim())
    for (const url of urls.slice(0, LIMIT)) await checkUrl(url, 'text/html')
    console.log(`sitemap: ${urls.length} URLs, ${Math.min(urls.length, LIMIT)} checked`)
  }

  // 2. Every og:image a page advertises has to resolve, which is the check that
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
