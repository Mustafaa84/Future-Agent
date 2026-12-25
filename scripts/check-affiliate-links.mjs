#!/usr/bin/env node
// A published tool page whose /go/ link has no affiliate row earns nothing, and
// looks identical to one that does: the redirect works, the reader lands on the
// vendor's site, and only the commission is missing. That is the gap that let
// nine pages ship believing they were tracked.
//
// This is a WARNING, not a failure. A tool can legitimately be published before
// its program exists (AutoGPT and Replit have no affiliate program on record),
// and the review is worth having without one. Failing would block the page for
// a business fact nobody has yet; warning names every such page on every run,
// so it cannot be forgotten, and it never blocks a deploy.
//
// Usage: node scripts/check-affiliate-links.mjs
// Env: NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY
// Exit: 0 always when it could read the data, 2 when it could not.

const BASE = process.env.NEXT_PUBLIC_SUPABASE_URL
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY
if (!BASE || !KEY) {
  console.error('NOT READ  check-affiliate-links: no database credentials')
  process.exit(2)
}
const headers = { apikey: KEY, Authorization: `Bearer ${KEY}` }

async function rest(path) {
  const res = await fetch(`${BASE}/rest/v1${path}`, { headers })
  if (!res.ok) throw new Error(`${path}: ${res.status} ${await res.text()}`)
  return res.json()
}

try {
  const tools = await rest('/ai_tools?select=id,slug,name,website_url&published=eq.true&order=slug&limit=500')
  const links = await rest('/affiliate_links?select=tool_id,slug,target_url&limit=500')
  const byTool = new Map(links.map((l) => [l.tool_id, l]))

  const earning = []
  const notEarning = []
  for (const tool of tools) {
    const link = byTool.get(tool.id)
    // A referral code can live in the path (try.zapier.com/1c5vmpes22dp,
    // lovable.dev/invite/5NJRKZ4), so "has a query string" is the wrong test.
    // The honest test is whether the row goes somewhere other than the plain
    // website the page would have sent the reader to anyway.
    const plain = (u) => (u || '').replace(/\/$/, '').toLowerCase()
    const carriesCode = (u) => /\?|\/invite\/|\/ref\/|\/referral/i.test(u || '')
    const differs = link && link.target_url && plain(link.target_url) !== plain(tool.website_url)
    if (link && link.target_url && (carriesCode(link.target_url) || differs)) earning.push([tool, link])
    else if (link) notEarning.push([tool, `row "${link.slug}" points at the plain website, ${link.target_url}, so nothing is attributable`])
    else notEarning.push([tool, 'no program link yet: /go/ resolves to the plain website and records the click; the affiliate row waits for a link the vendor issues'])
  }

  // The disclosure on a tool page is a claim about money, and the page now prints
  // it only where a commission can arise. That is a pairing between the affiliate
  // row and the served page, so it is checked here, where both are visible: a page
  // that earns without the line is a compliance gap, and a page that prints the
  // line without earning is the false claim this replaced.
  const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36'
  const disclosure = /links on this page are tracked/i
  const earningSlugs = new Set(earning.map(([t]) => t.slug))
  const mismatches = []
  let i = 0
  await Promise.all(Array.from({ length: 6 }, async () => {
    while (i < tools.length) {
      const tool = tools[i++]
      let html = ''
      try {
        const res = await fetch('https://futureagent.net/tools/' + tool.slug, { headers: { 'user-agent': UA } })
        if (!res.ok) continue
        html = await res.text()
      } catch { continue }
      const printed = disclosure.test(html)
      const earns = earningSlugs.has(tool.slug)
      if (earns && !printed) mismatches.push(tool.slug + ': earns, but the page prints no disclosure')
      if (!earns && printed) mismatches.push(tool.slug + ': prints the disclosure, but its /go/ row earns nothing')
    }
  }))
  if (mismatches.length) {
    console.log('affiliate links: ' + mismatches.length + ' page(s) whose disclosure does not match what the link earns')
    for (const m of mismatches) console.log('WARN      /tools/' + m.split(':')[0] + '  ' + m.slice(m.indexOf(':') + 2))
  }

  console.log(`affiliate links: ${earning.length} of ${tools.length} published tool pages earn`)
  for (const [tool, reason] of notEarning) console.log(`WARN      /tools/${tool.slug}  ${reason}`)
  if (notEarning.length) {
    console.log(`  ${notEarning.length} page(s) with no commission row yet. That is a state, not a fault: a`)
    console.log('  program link that has not been issued cannot be constructed. Each page is listed here')
    console.log('  on every run until its row exists, so none of them quietly stops earning.')
  }
  process.exit(0)
} catch (err) {
  console.error(`NOT READ  check-affiliate-links: ${err.message}`)
  process.exit(2)
}
