#!/usr/bin/env node
/**
 * Does the source-ledger's "verified" mean anything?
 *
 * data/source-ledger.json records, for each claim, the page it came from and the
 * tokens a machine should find on that page. Nothing in this repo ever read
 * those tokens, so an entry could say "verified" while the page had moved on.
 * This script is the check: it fetches every entry's source and looks for the
 * tokens.
 *
 * The matching rule, which is what makes a money token meaningful: a token
 * matches only when the matched text is not immediately followed by another
 * digit. So "$20" does not match inside "$200", and "$9.99" does not match
 * inside "$19.99". Without that rule a short token passes on the strength of a
 * longer number that means something else.
 *
 * Pages are rendered in a headless browser, not fetched as HTML: several
 * pricing pages (chatgpt.com, n8n.io, zapier.com) build their prices in the
 * browser, so raw HTML contains no price at all and a raw fetch would report a
 * page as wrong when it is only client-rendered. What gets checked is the text
 * a reader sees.
 *
 * A token is either a string, checked against the entry's own source URL, or an
 * object { token, url } for a figure the vendor prints on a different page of
 * its own site: a list price can sit on the marketing page while the pricing
 * page prints only the promotional price. Without that per-token page the
 * second figure could go stale while the entry still passed on its first.
 *
 * Four outcomes, and they are not the same fact:
 *   FOUND        the token is on the page
 *   MISSING      the page was read in full and does not contain the token: DRIFT,
 *                the vendor changed the number or the wording
 *   NOT RENDERED the page loaded, but its text never carried the claim: the
 *                plan cards or the price block had not arrived when we read it.
 *                A tooling problem, not a drift, and reported as its own word
 *   UNREADABLE   the page could not be loaded (blocked, timed out), so nothing was checked
 * An entry with no tokens is SKIPped: it was read by eye, and the note says what
 * the page says. A denial cannot be confirmed by absence, so those are not
 * machine-decidable.
 *
 * Patience, and why it is deliberate. Several pricing pages paint their plan
 * cards after the HTML lands (manus.im animates each digit and fetches the
 * plan list), so a capture taken too early is a skeleton that contains none of
 * the claims. Before this, that skeleton was reported as DRIFT, which sent
 * someone to re-read a page that had not changed. So a token that is missing
 * from a capture buys the page exactly one more render, after
 * RETRY_WAIT_MS, never the same capture replayed. The retry is cheap (one page
 * render) and bounded (one per URL, not one per token), and a page that has
 * really changed still reports DRIFT after it.
 *
 * Telling the two apart after the retry is a page-level judgement, not a guess
 * about the vendor: if the page's text carries none of the claims this ledger
 * makes about that URL, and the text is short enough to be a skeleton, nothing
 * was seen and the verdict is NOT RENDERED. If any other claim from that page
 * is present, the page was read and the missing token is a real change, so it
 * stays DRIFT.
 *
 * Not in the build chain on purpose: a network hiccup must never fail a deploy.
 *
 * Usage: node scripts/check-source-ledger.mjs [--json] [--only <entry-id>] [--fresh]
 * Env:   SL_CACHE_HOURS (default 12), SL_RETRY_WAIT_MS (default 2500)
 * Exit:  0 every token found; 1 at least one MISSING (drift, publish-side);
 *        2 nothing missing but a page was UNREADABLE; 3 nothing missing or
 *        unreadable but a page was NOT RENDERED (tooling-side).
 */
import { readFileSync, writeFileSync, existsSync, mkdirSync, statSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { chromium } from 'playwright'

const args = process.argv.slice(2)
const JSON_OUT = args.includes('--json')
const onlyIdx = args.indexOf('--only')
const ONLY = onlyIdx > -1 ? args[onlyIdx + 1] : null
// A cached page is a page nobody re-read. Without an age limit a sweep keeps
// comparing the site against text rendered days ago and calls it verification.
const FRESH = args.includes('--fresh')
const MAX_CACHE_AGE_HOURS = Number(process.env.SL_CACHE_HOURS ?? 12)
let renderedPages = 0
let cachedPages = 0

const ledger = JSON.parse(
  readFileSync(new URL('../data/source-ledger.json', import.meta.url), 'utf8')
)

// Pages a headless browser cannot read but the cloud browser can. When one of
// these comes back unreadable the fix has a name, so say it instead of leaving
// a bare 403 in the log.
const browserOnlyPath = new URL('../data/browser-only-sources.json', import.meta.url)
const BROWSER_ONLY = new Set(
  existsSync(browserOnlyPath)
    ? (JSON.parse(readFileSync(browserOnlyPath, 'utf8')).urls || []).map((u) => u.replace(/\/+$/, ''))
    : []
)

// A token matches when the text is present and the next character is not a digit.
// Rendered text breaks prices across lines ("$100\n/ month"), so layout
// whitespace is collapsed to single spaces on both sides before matching.
// That is layout, not wording: the characters either side still have to match.
const squash = (v) => v.replace(/[\s\u00a0]+/g, ' ')

function hasToken(pageText, token) {
  const escaped = squash(token).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  // Case-insensitive: a page printing "Ninety-three percent" has not changed
  // from a token that says "ninety-three percent", and capitalisation cannot
  // create a false pass because the number and words still have to match.
  return new RegExp(`${escaped}(?!\\d)`, 'i').test(squash(pageText))
}

const TIMEOUT_MS = 30000
// How long the retry waits before reading again. A page that paints its plan
// cards late needs time, so the retry is slower rather than merely repeated.
const RETRY_WAIT_MS = Number(process.env.SL_RETRY_WAIT_MS ?? 2500)
// A capture shorter than this, carrying none of the page's claims, is a
// skeleton rather than a page that changed its mind about a number.
const SKELETON_MAX_CHARS = 3000

// Every token this ledger expects from a URL. A page that carries none of them
// was not seen; a page that carries some of them was read, and the missing one
// is a real change.
const tokensByUrl = new Map()
for (const e of ledger.entries || []) {
  const base = e?.source?.url
  for (const t of e?.expect?.contains ?? []) {
    const tok = typeof t === 'string' ? t : t?.token
    const url = typeof t === 'string' ? base : t?.url || base
    if (!tok || !url) continue
    if (!tokensByUrl.has(url)) tokensByUrl.set(url, new Set())
    tokensByUrl.get(url).add(tok)
  }
}
const cache = new Map()
let browser = null
let context = null

// Rendered pages are cached on disk: a full pass renders sixty-odd pricing
// pages, which takes longer than one command, and re-rendering them on a second
// run would make the check tedious to repeat.
const CACHE_DIR = '/tmp/sl-page-cache'
mkdirSync(CACHE_DIR, { recursive: true })
const cachePath = (url) => `${CACHE_DIR}/${createHash('sha1').update(url).digest('hex')}.txt`

// Render the page and return the text a reader would see. A page that blocks
// the browser (Cloudflare, a login wall) is unreadable, not wrong.
//
// waitMs is the pause between the load event and reading the text. The default
// is the everyday one; the retry path waits longer, because a page that paints
// its plan cards late needs time rather than a second attempt at the same speed.
async function renderPage(url, { waitMs = 1200, writeCache = true } = {}) {
  renderedPages++
  try {
    if (!browser) {
      // chatgpt.com serves 403 to a default headless browser and 200 to this,
      // so the automation flag is dropped before the first request.
      browser = await chromium.launch({ args: ['--disable-blink-features=AutomationControlled', '--no-sandbox'] })
    }
    if (!context) context = await browser.newContext({
      userAgent:
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
      locale: 'en-US',
      extraHTTPHeaders: { 'accept-language': 'en-US,en;q=0.9' },
      viewport: { width: 1280, height: 900 },
    })
    const page = await context.newPage()
    const res = await page.goto(url, { waitUntil: 'load', timeout: TIMEOUT_MS })
    if (res && res.status() >= 400) return { ok: false, reason: `HTTP ${res.status()}` }
    await page.waitForTimeout(waitMs)
    const text = await page.evaluate(() => document.body?.innerText || '')
    const title = await page.title()
    if (/just a moment|attention required|access denied|verify you are human/i.test(title)) {
      return { ok: false, reason: `blocked by the site (${title})` }
    }
    if (text.trim().length < 40) return { ok: false, reason: 'page rendered no readable text' }
    if (writeCache) writeFileSync(cachePath(url), text)
    return { ok: true, body: text }
  } catch (err) {
    const reason = err?.name === 'TimeoutError' ? `timed out after ${TIMEOUT_MS / 1000}s` : String(err?.message || err).split('\n')[0]
    return { ok: false, reason }
  } finally {
    if (context) {
      try {
        for (const pg of context.pages()) await pg.close().catch(() => {})
      } catch {}
    }
  }
}

async function getPage(url) {
  if (cache.has(url)) return cache.get(url)
  const promise = (async () => {
    const cached = cachePath(url)
    if (existsSync(cached)) {
      const ageHours = (Date.now() - statSync(cached).mtimeMs) / 3_600_000
      if (!FRESH && ageHours < MAX_CACHE_AGE_HOURS) {
        cachedPages++
        return { ok: true, body: readFileSync(cached, 'utf8') }
      }
    }
    return renderPage(url)
  })()
  cache.set(url, promise)
  return promise
}

// One more render of a page whose capture did not carry the claim, never the
// same capture replayed. Bounded by the caller to one per URL per run.
async function retryPage(url) {
  const again = await renderPage(url, { waitMs: RETRY_WAIT_MS })
  // Only a successful re-render replaces what we already have. A failed one
  // used to be cached too, so one token missing from a page turned every later
  // claim on that page into "could not be read": twelve perplexity entries
  // reported NOT READ in one run and each one was found when checked alone.
  if (again.ok) cache.set(url, Promise.resolve(again))
  return again
}

const results = []
let missing = 0
let unreadable = 0
let notRendered = 0
let found = 0
let skipped = 0
let retriedPages = 0

for (const entry of ledger.entries || []) {
  if (ONLY && entry.id !== ONLY) continue
  const declared = entry?.expect?.contains ?? []
  const url = entry?.source?.url
  const tokens = declared
    .map((t) =>
      typeof t === 'string'
        ? { token: t, url }
        : { token: t?.token, url: t?.url || url }
    )
    .filter((t) => t.token)
  if (!tokens.length) {
    skipped++
    results.push({ id: entry.id, status: 'skip', url, detail: 'no tokens: read by eye' })
    continue
  }
  const perToken = []
  let blocked = null
  for (const t of tokens) {
    if (!t.url) {
      blocked = blocked || { url: null, reason: 'entry has tokens but no source URL' }
      perToken.push({ token: t.token, url: null, found: false, unreadable: true })
      continue
    }
    const page = await getPage(t.url)
    if (!page.ok) {
      const reason = BROWSER_ONLY.has(t.url.replace(/\/+$/, ''))
        ? `${page.reason}; known browser-only page, needs a cloud-browser read: scripts/seed-page-cache.sh ${t.url} <text-file>`
        : page.reason
      blocked = blocked || { url: t.url, reason }
      perToken.push({ token: t.token, url: t.url, found: false, unreadable: true })
      continue
    }
    perToken.push({ token: t.token, url: t.url, found: hasToken(page.body, t.token) })
  }
  if (blocked) {
    unreadable++
    results.push({ id: entry.id, status: 'unreadable', url: blocked.url, detail: blocked.reason })
    continue
  }
  const missed = perToken.filter((t) => !t.found)
  // A token missing from a capture buys the page one more render, never the
  // same capture replayed. One retry per URL, not one per token.
  const retryText = new Map()
  if (missed.length) {
    for (const url of [...new Set(missed.map((t) => t.url).filter(Boolean))]) {
      const again = await retryPage(url)
      retriedPages++
      if (!again.ok) continue
      retryText.set(url, again.body)
      for (const t of missed) if (t.url === url) t.found = hasToken(again.body, t.token)
    }
  }
  const stillMissed = perToken.filter((t) => !t.found)
  if (stillMissed.length) {
    // After the retry, which of the two problems is this? A page that carries
    // some other claim of ours was read, so the missing token is a real change.
    // A short page carrying none of them was never seen: its plan cards had not
    // rendered. Those get different words and different exit codes.
    const urls = [...new Set(stillMissed.map((t) => t.url).filter(Boolean))]
    const unseen = urls.filter((url) => {
      const text = retryText.get(url) ?? ''
      const anyClaim = [...(tokensByUrl.get(url) || [])].some((tok) => hasToken(text, tok))
      return !anyClaim && text.replace(/\s+/g, ' ').trim().length < SKELETON_MAX_CHARS
    })
    if (unseen.length === urls.length && urls.length > 0) {
      notRendered += stillMissed.length
      results.push({
        id: entry.id,
        status: 'notRendered',
        url: urls[0],
        tokens: perToken,
        detail:
          `page loaded but its text carried none of the ${tokensByUrl.get(urls[0])?.size ?? 1} claims` +
          ` we check on it, after a re-render with a ${RETRY_WAIT_MS}ms wait; likely the plan cards never arrived.` +
          ` Re-read it in the cloud browser and seed it: scripts/seed-page-cache.sh ${urls[0]} <text-file>`,
      })
      continue
    }
    missing += stillMissed.length
    results.push({ id: entry.id, status: 'missing', url, tokens: perToken })
  } else {
    found++
    results.push({ id: entry.id, status: 'found', url, tokens: perToken })
  }
}

// Two different problems, two different sentences, so nobody has to guess which
// one they are looking at: a claim that no longer matches its page is a
// publishing problem; a page that could not be read is a tooling problem.
const cacheLine = `[${renderedPages} pages rendered now, ${cachedPages} from cache under ${MAX_CACHE_AGE_HOURS}h, ${retriedPages} re-rendered after a missing token]`
const summaryLine = missing
  ? `source ledger: DRIFT - ${missing} token${missing === 1 ? '' : 's'} no longer on the page` +
    ` (${found} matched, ${skipped} by eye, ${unreadable} could not be read, ${notRendered} not rendered) ${cacheLine}`
  : unreadable
    ? `source ledger: NOT CHECKED - ${unreadable} claim${unreadable === 1 ? '' : 's'} could not be read,` +
      ` which is a tooling problem and not a drift (${found} matched, ${skipped} by eye, ${notRendered} not rendered) ${cacheLine}`
    : notRendered
      ? `source ledger: NOT RENDERED - ${notRendered} token${notRendered === 1 ? '' : 's'} never arrived in the page text.` +
        ` Nothing drifted; the page was not seen (${found} matched, ${skipped} by eye) ${cacheLine}`
      : `source ledger: OK - ${found} verified by token, ${skipped} by eye (no tokens), 0 could not be read ${cacheLine}`

if (JSON_OUT) {
  console.log(JSON.stringify({ summary: summaryLine, results, found, skipped, missing, unreadable, notRendered, retriedPages, renderedPages, cachedPages }, null, 1))
} else {
  // First line out: if the number verified by token shrinks week to week, that
  // is a check quietly going blind, and it should be the first thing anyone sees.
  console.log(summaryLine)
  console.log('')
  for (const r of results) {
    if (r.status === 'skip') {
      console.log(`SKIP       ${r.id}\n           ${r.detail}`)
    } else if (r.status === 'unreadable') {
      console.log(`NOT READ   ${r.id}\n           ${r.url}\n           ${r.detail}`)
    } else if (r.status === 'notRendered') {
      console.log(`NOT RENDERED ${r.id}\n           ${r.url}\n           ${r.detail}`)
    } else if (r.status === 'missing') {
      const bad = r.tokens
        .filter((t) => !t.found)
        .map((t) => (t.url && t.url !== r.url ? `${t.token} (on ${t.url})` : t.token))
      console.log(`MISSING    ${r.id}\n           ${r.url}\n           not found: ${bad.join(', ')}`)
    } else {
      console.log(`FOUND      ${r.id}  ${r.tokens.map((t) => t.token).join(' ')}`)
    }
  }
  console.log('')
  console.log('exit 1 = a claim no longer matches its page (drift, publish-side).')
  console.log('exit 2 = a page could not be read (tooling, nothing was checked).')
  console.log('exit 3 = a page loaded but its text never carried the claim (tooling, NOT RENDERED, not a drift).')
  console.log(summaryLine)
}

if (browser) await browser.close().catch(() => {})
process.exit(missing > 0 ? 1 : unreadable > 0 ? 2 : notRendered > 0 ? 3 : 0)
