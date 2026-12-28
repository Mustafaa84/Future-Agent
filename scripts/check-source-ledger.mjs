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
 *   GONE         the page answered 404 or 410: the source no longer exists. This is
 *                publish-side, not tooling - no re-read brings it back, so the claim
 *                needs another source or the sentence needs to change - and it has
 *                its own exit code (4) so it cannot sit in the tooling bucket forever
 *   UNKNOWN      the entry names an interaction this script does not implement, so
 *                nothing was read there. Never a pass: an instruction the checker
 *                cannot carry out must not quietly become a plain render.
 *
 * What the numbers in the summary mean, because they count different things and
 * two people have already compared them as if they did not: the ledger holds N
 * entries in total. Each one resolves to exactly one of: matched (a token was
 * found on the page), by eye (the entry has no tokens and was read by a person),
 * missing (a token is not on the page), unreadable (the page could not be
 * loaded), not rendered (the page loaded without the text), or unknown (the
 * method names an interaction the script does not implement). "Entries checked"
 * means every entry in the file; "clean" means matched or by eye.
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
 * The rule for adding a source, which is what keeps this file from becoming a
 * list of domains we vouch for when all we mean is "this page said this on this
 * date":
 *   1. you add a page, never a host. One entry, one URL, the tokens a machine
 *      should find on that page, where the claim appears, and the date it was read;
 *   2. every row carries a token that identifies the page, not only the figure, so
 *      a different article at the same URL cannot satisfy the row;
 *   3. the note says what kind of page it is - a vendor's own statement, or a report
 *      by someone else - so nobody reads a news report as the vendor's word.
 * src/lib/known-sources.ts is generated from these URLs and exists only so a bare
 * URL in review prose becomes a link; it is a list of hosts we cite, not of hosts
 * we vouch for.
 *
 * seededCapture lives on the URL, not on the entry. Flagging one entry flags
 * every entry that cites the same page, because there is one capture per URL and
 * it either is the read or it is not. That is right for a page a headless render
 * cannot see, and it means an entry cannot opt out of a flag another entry set on
 * the same page - so flag a page only when every claim on it needs the same
 * treatment.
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
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'
// The "is this page finished" test lives on its own so it can be tested with
// fixtures: the retry decision is a predicate, and a predicate can be proven
// without waiting for a slow vendor to load.
import { looksUnfinished } from './lib/page-readiness.mjs'

const args = process.argv.slice(2)
const JSON_OUT = args.includes('--json')
const onlyIdx = args.indexOf('--only')
const ONLY = onlyIdx > -1 ? new Set(args[onlyIdx + 1].split(',').map((x) => x.trim()).filter(Boolean)) : null
// A cached page is a page nobody re-read. Without an age limit a sweep keeps
// comparing the site against text rendered days ago and calls it verification.
const FRESH = args.includes('--fresh')
const MAX_CACHE_AGE_HOURS = Number(process.env.SL_CACHE_HOURS ?? 12)
let renderedPages = 0
let cachedPages = 0
// Pages whose load event never fired and were read at domcontentloaded instead.
let lateLoadPages = 0
// Chromium deaths mid-run, each followed by one relaunch and one retry.
let browserRestarts = 0
// Extra reads bought by a page that looked half-painted on the first one.
let slowPages = 0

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
// A page that prints a currency symbol and its number as separate elements
// ("$\n0.01\nUSD") has not changed its price; it has changed its markup. The
// space between a currency symbol and a digit is layout, so it is closed on
// both sides before matching. It cannot merge two words, because it only ever
// removes space that sits directly between a symbol and a number.
const squash = (v) =>
  v
    .replace(/[\s\u00a0]+/g, ' ')
    .replace(/([$\u20ac\u00a3])\s+(?=\d)/g, '$1')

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

// src/lib/known-sources.ts is generated from this ledger, and review text only
// links a URL whose host is in it. If the file falls behind, a source we cite
// stops being linkable and - worse - the set of domains a reader can be sent to
// is no longer the set we have vetted. Fail loudly rather than serve that.
{
  const hosts = new Set()
  for (const entry of ledger.entries || []) {
    const url = entry?.source?.url
    if (!url) continue
    try {
      hosts.add(new URL(url).hostname.replace(/^www\./, '').toLowerCase())
    } catch {}
  }
  const file = readFileSync(new URL('../src/lib/known-sources.ts', import.meta.url), 'utf8')
  const listed = new Set([...file.matchAll(/'([^']+)'/g)].map((m) => m[1]))
  const missing = [...hosts].filter((h) => !listed.has(h))
  const extra = [...listed].filter((h) => !hosts.has(h))
  if (missing.length || extra.length) {
    console.error(
      'known sources: STALE - src/lib/known-sources.ts does not match data/source-ledger.json' +
        (missing.length ? ` (missing ${missing.slice(0, 5).join(', ')}${missing.length > 5 ? ', ...' : ''})` : '') +
        (extra.length ? ` (no longer cited: ${extra.slice(0, 5).join(', ')}${extra.length > 5 ? ', ...' : ''})` : '') +
        ' - run node scripts/sync-known-sources.mjs'
    )
    process.exit(1)
  }
}

// A guard that cannot fail on the bug it was written for is decoration. The bug
// here is a method string that reads as an instruction and parses as none: an
// empty clause, or a note appended after the steps ("billing=\"monthly\"; US price
// list" made six entries unreadable on 28 December). Fixtures, because the
// vocabulary is the part that goes wrong, not the reading of any page.
if (process.argv.includes('--self-test')) {
  const cases = [
    { method: 'vendor pricing page, browser: none', want: 'none' },
    { method: 'vendor pricing page', want: 'none' },
    { method: 'vendor pricing page, browser:', want: 'unknown' },
    { method: 'vendor pricing page, browser: billing="monthly"', want: 'chain' },
    { method: 'vendor pricing page, browser: tab="Teams"', want: 'chain' },
    { method: 'vendor pricing page, browser: billing="monthly"; US price list', want: 'unknown' },
    { method: 'vendor pricing page, browser: slider=2000; slider=5000', want: 'chain' },
  ]
  let failed = 0
  for (const c of cases) {
    const got = parseInteraction(c.method).kind
    const ok = got === c.want
    if (!ok) failed += 1
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${JSON.stringify(c.method)} -> ${got} (expected ${c.want})`)
  }
  console.log(
    failed
      ? `interaction self-test: ${failed} of ${cases.length} wrong`
      : `interaction self-test: OK, ${cases.length} cases - "none" means none, an empty clause and a note after the steps are unknown`
  )
  process.exit(failed ? 1 : 0)
}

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
// Pages that render on some days and not others are marked alwaysFresh on their
// entry: the cache is skipped for them, so a claim on such a page is either read
// from the vendor today or reported as unreadable. A cached capture of a page
// that half-renders is how a stale price passes for a fresh one.
const ALWAYS_FRESH = new Set(
  (ledger.entries || [])
    .filter((e) => e?.alwaysFresh && e?.source?.url)
    .map((e) => String(e.source.url).replace(/\/+$/, ''))
)

// The page cache lives in the repo's working tree, not /tmp: a sandbox restart
// wipes /tmp, and a verdict that depends on a wiped capture turns red for a
// reason that has nothing to do with the site. It is gitignored, so it survives
// a restart without ever entering a commit.
const CACHE_DIR = process.env.SL_CACHE_DIR || fileURLToPath(new URL('../.page-cache', import.meta.url))
mkdirSync(CACHE_DIR, { recursive: true })

// Pages whose capture was seeded from a cloud-browser read (scripts/seed-page-cache.sh
// writes PROVENANCE.log). A headless re-render of one of these is the render that
// could not read the page in the first place, so a missing token there must not
// replace the deliberate capture with a worse one.
const SEEDED = new Set()
try {
  const prov = readFileSync(`${CACHE_DIR}/PROVENANCE.log`, 'utf8')
  for (const line of prov.split('\n')) {
    const url = line.split('\t')[1]
    if (url) SEEDED.add(url.replace(/\/+$/, ''))
  }
} catch {}

// Entries that say "the seeded capture is the read", for pages a headless render
// can never verify: muse.ai/business keeps its market list inside a collapsed
// <details>, so a fresh render misses it and the row reports DRIFT that nobody
// caused. Those entries name seededCapture: true, the capture is served at any
// age, and its age is printed in the summary. The flag does not make a capture
// immortal: past SEED_MAX_AGE_DAYS the entry reports NOT READ with the re-seed
// command, so a flagged row cannot drift into a month-old capture and pass.
const SEED_MAX_AGE_DAYS = 7
const CAPTURE_IS_THE_READ = new Set(
  (ledger.entries || [])
    .filter((e) => e?.seededCapture && e?.source?.url)
    .map((e) => String(e.source.url).replace(/\/+$/, ''))
)
let flaggedCapturePages = 0
let oldestFlaggedCaptureHours = 0

const cache = new Map()
let browser = null
let context = null

// Rendered pages are cached on disk: a full pass renders sixty-odd pricing
// pages, which takes longer than one command, and re-rendering them on a second
// run would make the check tedious to repeat.
const interactionKey = (interaction) =>
  !interaction || interaction.kind === 'none'
    ? ''
    : `|${interaction.kind}:${JSON.stringify(interaction.steps || interaction.arg)}`
const cachePath = (url, interaction) =>
  `${CACHE_DIR}/${createHash('sha1').update(url + interactionKey(interaction)).digest('hex')}.txt`

// Render the page and return the text a reader would see. A page that blocks
// the browser (Cloudflare, a login wall) is unreadable, not wrong.
//
// waitMs is the pause between the load event and reading the text. The default
// is the everyday one; the retry path waits longer, because a page that paints
// its plan cards late needs time rather than a second attempt at the same speed.
// What a page needs before its figure exists.
//
// Some prices only appear after a click: a billing toggle, a plan tab, a task
// slider. The method string records what was done to read the figure, but prose
// cannot be executed, so the part after "browser:" is a small vocabulary this
// parses and performs. Anything it does not recognise is an UNKNOWN
// INTERACTION and fails loudly: an instruction nobody implemented must never
// quietly become a plain render that passes.
//
//   browser: none                 take the page as it renders
//   browser: tab="Teams"          click the tab or button carrying that text
//   browser: billing="yearly"     click the yearly or monthly billing toggle
//   browser: slider=2000          move the range slider to that value
//   browser: select="Seats"="25"  open the dropdown labelled Seats, pick 25
//
// Steps chain with ";". Two slider steps mean the page is read at each of those
// positions and the readings joined, for a claim that names two tiers:
//   browser: billing="yearly"; slider=5000; slider=10000
function parseInteraction(method) {
  const raw = String(method || '')
  const at = raw.indexOf('browser:')
  if (at === -1) return { kind: 'none', steps: [] }
  const spec = raw
    .slice(at + 'browser:'.length)
    .split(/\.\s|\n/)[0]
    .trim()
  // "browser: none" is a deliberate instruction: this page needs no interaction.
  // "browser:" with nothing after it is a typo, and treating a typo as "no
  // interaction" is how an entry ends up looking verified and never being read.
  // It returns unknown, which the run reports by id and exits non-zero on.
  if (/^none$/i.test(spec)) return { kind: 'none', steps: [] }
  if (!spec) return { kind: 'unknown', arg: 'empty browser: clause - write browser: none if no interaction is needed' }
  const steps = []
  for (const part of spec.split(';').map((x) => x.trim()).filter(Boolean)) {
    let m
    if ((m = part.match(/^tab\s*=\s*"([^"]+)"$/i))) steps.push({ kind: 'tab', arg: m[1] })
    else if ((m = part.match(/^billing\s*=\s*"(yearly|monthly)"$/i))) steps.push({ kind: 'billing', arg: m[1].toLowerCase() })
    else if ((m = part.match(/^slider\s*=\s*(\d+)$/i))) steps.push({ kind: 'slider', arg: Number(m[1]) })
    else if ((m = part.match(/^select\s*=\s*"([^"]+)"\s*=\s*"([^"]+)"$/i))) steps.push({ kind: 'select', arg: [m[1], m[2]] })
    else return { kind: 'unknown', arg: part }
  }
  const positions = steps.filter((x) => x.kind === 'slider').map((x) => x.arg)
  return { kind: 'chain', steps, positions }
}

async function applyInteraction(page, interaction) {
  const clickByText = (pattern) =>
    page.evaluate((p) => {
      const rx = new RegExp(p, 'i')
      const nodes = Array.from(document.querySelectorAll('button, a, [role="tab"], [role="button"], label, li, div'))
      // Shortest match wins: a fieldset wrapping both toggles also contains the
      // words "Pay yearly", and clicking it picks whichever radio comes first -
      // which is how "Pay yearly" once selected "Pay monthly" and the checker
      // reported an annual price as drift.
      const hits = nodes
        .filter((el) => {
          const t = (el.innerText || el.textContent || '').trim()
          return t && t.length < 40 && rx.test(t) && el.offsetParent !== null
        })
        .sort((a, b) => (a.innerText || '').trim().length - (b.innerText || '').trim().length)
      const hit = hits[0]
      if (!hit) return false
      // If the match wraps several controls, take the one whose own label matches.
      const ownInput = Array.from(hit.querySelectorAll('input')).find((i) => {
        const l = i.closest('label')
        return l && rx.test((l.innerText || '').trim())
      })
      if (ownInput) {
        ownInput.click()
        return true
      }
      // A toggle is often a radio inside a <label>. Clicking the wrapper div does
      // nothing, which reads as "the page did not change" and is really a missed
      // click. Aim at the control itself.
      const label = hit.closest('label')
      const input = hit.querySelector('input') || (label && label.querySelector('input'))
      if (input && /^(radio|checkbox)$/i.test(input.type || '')) {
        input.click()
        return true
      }
      if (label) {
        label.click()
        return true
      }
      hit.click()
      return true
    }, pattern)

  if (interaction.kind === 'none') return { ok: true }

  if (interaction.kind === 'chain') {
    // Billing and tab steps first, sliders last: a slider moved before the page
    // has finished wiring itself up reads its starting value as zero.
    const ordered = [
      ...interaction.steps.filter((x) => x.kind !== 'slider'),
      ...interaction.steps.filter((x) => x.kind === 'slider'),
    ]
    for (const step of ordered) {
      const r = await applyInteraction(page, step)
      if (!r.ok) return r
      await page.waitForTimeout(900)
    }
    return { ok: true }
  }

  if (interaction.kind === 'tab') {
    const escaped = interaction.arg.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    const ok = await clickByText('^\\s*' + escaped + '\\s*$')
    return ok ? { ok: true } : { ok: false, reason: 'tab "' + interaction.arg + '" not found' }
  }

  if (interaction.kind === 'billing') {
    const ok = await clickByText(
      interaction.arg === 'yearly' ? 'pay yearly|billed yearly|annual' : 'pay monthly|billed monthly|monthly'
    )
    return ok ? { ok: true } : { ok: false, reason: 'billing toggle "' + interaction.arg + '" not found' }
  }

  if (interaction.kind === 'slider') {
    const value = interaction.arg
    // Sites build the same control three ways, and a checker that only knows the
    // first reports the other two as "no slider", which is a tooling lie. Try the
    // native range input, then a tier dropdown, then an ARIA slider the keyboard
    // steps through. Zapier is the third kind: a div with role="slider" and an
    // aria-valuetext of "2K", beside a hidden <select> of the same tiers.
    const parseTier = (t) => {
      const m = String(t || '').match(/([\d.]+)\s*([KkMm])?/)
      if (!m) return null
      let n = parseFloat(m[1])
      const u = (m[2] || '').toLowerCase()
      if (u === 'k') n *= 1e3
      if (u === 'm') n *= 1e6
      return Math.round(n)
    }

    const native = await page.evaluate((v) => {
      const el = document.querySelector('input[type="range"]')
      if (!el) return false
      el.value = String(v)
      el.dispatchEvent(new Event('input', { bubbles: true }))
      el.dispatchEvent(new Event('change', { bubbles: true }))
      return true
    }, value)
    if (native) return { ok: true }

    const viaSelect = await page.evaluate(
      ({ v, src }) => {
        const parse = new Function('t', src)
        const selects = Array.from(document.querySelectorAll('select'))
        for (const sel of selects) {
          const opts = Array.from(sel.options)
          if (!opts.some((o) => parse(o.text) !== null && /task|record|contact|lead|conversation|subscriber|email|request|credit|visit/i.test(o.text))) continue
          const opt = opts.find((o) => parse(o.text) === v)
          if (!opt) continue
          sel.value = opt.value
          sel.dispatchEvent(new Event('input', { bubbles: true }))
          sel.dispatchEvent(new Event('change', { bubbles: true }))
          return true
        }
        return false
      },
      { v: value, src: `const m = String(t || '').match(/([\d.]+)\s*([KkMm])?/); if (!m) return null; let n = parseFloat(m[1]); const u = (m[2] || '').toLowerCase(); if (u === 'k') n *= 1e3; if (u === 'm') n *= 1e6; return Math.round(n)` }
    )
    // A control that was set but did not move is a missed interaction, not a
    // price change. Read the control back before believing it: if it still shows
    // another tier, wait and look again, then fail as a tooling problem so the
    // run cannot report drift that is really a click that landed nowhere.
    const readBack = () =>
      page.evaluate(() => {
        const range = document.querySelector('input[type="range"]')
        if (range) return range.value
        const el = document.querySelector('[role="slider"]')
        return el ? el.getAttribute('aria-valuetext') || el.getAttribute('aria-valuenow') || '' : null
      })
    if (viaSelect) {
      let okNow = parseTier(await readBack()) === value
      for (let attempt = 0; attempt < 2 && !okNow; attempt++) {
        await page.waitForTimeout(1200)
        okNow = parseTier(await readBack()) === value
      }
      if (!okNow) return { ok: false, reason: `tier control did not move to ${value} (reads ${await readBack()})` }
      return { ok: true }
    }

    const readTier = () =>
      page.evaluate(() => {
        const el = document.querySelector('[role="slider"]')
        if (!el) return null
        return el.getAttribute('aria-valuetext') || el.getAttribute('aria-valuenow') || ''
      })
    const first = await page.evaluate(() => {
      const el = document.querySelector('[role="slider"]')
      if (!el) return false
      el.focus()
      return true
    })
    if (!first) return { ok: false, reason: 'no range input, tier dropdown or ARIA slider on the page' }
    let current = parseTier(await readTier())
    for (let i = 0; i < 40 && current !== value; i++) {
      const back = current !== null && current > value
      await page.keyboard.press(back ? 'ArrowLeft' : 'ArrowRight')
      await page.waitForTimeout(350)
      current = parseTier(await readTier())
    }
    return current === value
      ? { ok: true }
      : { ok: false, reason: `tier control did not move to ${value} (reads ${await readTier()})` }
  }

  if (interaction.kind === 'select') {
    const label = interaction.arg[0]
    const option = interaction.arg[1]
    const ok = await page.evaluate(
      ({ label, option }) => {
        const selects = Array.from(document.querySelectorAll('select'))
        const s = selects.find(
          (el) => new RegExp(label, 'i').test(el.name || '') || new RegExp(label, 'i').test(el.getAttribute('aria-label') || '')
        )
        if (!s) return false
        const opt = Array.from(s.options).find((o) => new RegExp(option, 'i').test(o.textContent || ''))
        if (!opt) return false
        s.value = opt.value
        s.dispatchEvent(new Event('change', { bubbles: true }))
        return true
      },
      { label, option }
    )
    if (ok) return { ok: true }

    // A custom combobox: a div with role="combobox" and an aria-label, whose
    // options only exist after it is opened. Tidio's conversation quota is this.
    const opened = await page.evaluate((lab) => {
      const rx = new RegExp(lab, 'i')
      const el = Array.from(document.querySelectorAll('[role="combobox"]')).find(
        (e) => rx.test(e.getAttribute('aria-label') || '') && e.offsetParent !== null
      )
      if (!el) return false
      el.click()
      return true
    }, label)
    if (!opened) return { ok: false, reason: 'dropdown "' + label + '" / option "' + option + '" not found' }
    await page.waitForTimeout(900)
    const picked = await page.evaluate((opt) => {
      // A thousands separator is formatting, not a different number: a claim that
      // says 1,000 must find the option a site prints as "1000".
      const bare = (v) => v.replace(/,/g, '')
      const rx = new RegExp('^\\s*' + bare(opt).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
      const nodes = [
        ...Array.from(document.querySelectorAll('[role="option"], [role="menuitem"], [role="menuitemradio"]')),
        ...Array.from(document.querySelectorAll('li, button, div, span')),
      ]
      const hit = nodes.find((el) => {
        const t = (el.innerText || el.textContent || '').trim()
        return t && t.length < 60 && rx.test(bare(t)) && el.offsetParent !== null
      })
      if (!hit) return false
      hit.click()
      return true
    }, option)
    return picked ? { ok: true } : { ok: false, reason: 'option "' + option + '" not found under "' + label + '"' }
  }

  return { ok: false, reason: 'unknown interaction "' + interaction.arg + '"' }
}

// A chromium process that dies mid-run used to poison everything after it:
// every later page answered "Target page, context or browser has been closed",
// which was recorded as "could not be read", so one crash turned ninety verified
// claims into NOT CHECKED and read like a tooling hiccup rather than a lost
// verdict. The browser is relaunched once, the page is retried once, and the
// summary counts how many pages needed it. Bounded: one relaunch attempt per
// page, never a loop.
const BROWSER_DEAD = /browser has been closed|Target closed|Target\.createTarget|crash/i

async function restartBrowser() {
  try { if (context) await context.close().catch(() => {}) } catch {}
  try { if (browser) await browser.close().catch(() => {}) } catch {}
  browser = null
  context = null
}

async function renderPage(url, { waitMs = 1200, writeCache = true, interaction = { kind: 'none' }, isRetry = false, previousText = '' } = {}) {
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
    // `load` first, because that is the reading this checker has always taken.
    //
    // Some pages never fire it. A news article with ad and beacon requests open
    // keeps the load event pending indefinitely: TechCrunch answers 200, prints
    // its headline and date in under a second, and still times out at 60s on
    // `load`. Waiting for an event that will not arrive is not a stricter read,
    // it is no read at all, and it filed a source we cite under "could not be
    // read" forever. So a load timeout falls back to domcontentloaded and the
    // page is judged by exactly the same tokens afterwards. Nothing is loosened:
    // a blocked page still fails on its status or its challenge title, and a body
    // carrying none of our claims is still NOT RENDERED rather than a pass.
    let res
    try {
      res = await page.goto(url, { waitUntil: 'load', timeout: TIMEOUT_MS })
    } catch (err) {
      if (err?.name !== 'TimeoutError') throw err
      lateLoadPages++
      res = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: TIMEOUT_MS })
      await page.waitForTimeout(Math.max(waitMs, 1500))
    }
    // 404 and 410 are not a tooling problem and not a drift in the figure: the
    // page we cited is gone. The claim behind it needs a new source, or the
    // sentence needs to change, and no amount of re-reading will fix it. It gets
    // its own state and its own exit code so it cannot sit in the tooling bucket
    // every sweep for the rest of the year.
    if (res && (res.status() === 404 || res.status() === 410)) {
      return { ok: false, gone: true, reason: `HTTP ${res.status()}: the source page no longer exists` }
    }
    if (res && res.status() >= 400) return { ok: false, reason: `HTTP ${res.status()}` }
    await page.waitForTimeout(waitMs)
    let text = ''
    if (interaction && interaction.kind !== 'none') {
      // A claim can name two tiers ("$89 at 5,000 tasks and $129 at 10,000"). One
      // slider position only ever shows one of them, so the page is read once at
      // each position named and the readings are joined. Anything else would
      // report the second figure as drift when it is simply not on screen.
      // Positions are the steps that pick one tier out of many: a slider value or
      // a dropdown option. A claim that names several tiers is read once at each,
      // because one position only ever shows its own figure, and reporting the
      // rest as drift would be the checker's fault rather than the page's.
      const positions = (interaction.steps || []).filter((x) => x.kind === 'slider' || x.kind === 'select')
      if (positions.length > 1) {
        const pre = (interaction.steps || []).filter((x) => x.kind !== 'slider' && x.kind !== 'select')
        for (const step of pre) {
          const r = await applyInteraction(page, step)
          if (!r.ok) return { ok: false, reason: r.reason, interactionFailed: true }
          await page.waitForTimeout(900)
        }
        if (pre.length) await page.waitForTimeout(1200)
        const reads = []
        for (const step of positions) {
          const r = await applyInteraction(page, step)
          if (!r.ok) return { ok: false, reason: r.reason, interactionFailed: true }
          await page.waitForTimeout(2500)
          reads.push(await page.evaluate(() => document.body?.innerText || ''))
        }
        text = reads.join('\n')
      } else {
        const applied = await applyInteraction(page, interaction)
        if (!applied.ok) return { ok: false, reason: applied.reason, interactionFailed: true }
        await page.waitForTimeout(2500)
        text = await page.evaluate(() => document.body?.innerText || '')
      }
    } else {
      text = await page.evaluate(() => document.body?.innerText || '')
      // Patience that costs nothing on a fast page: the first read is unchanged,
      // and only a page that looks half-painted buys two more, at five seconds and
      // ten. Each is a read of the same page, never a reload of a block page.
      for (const wait of [5000, 10000]) {
        if (!looksUnfinished(text, previousText)) break
        await page.waitForTimeout(wait - waitMs)
        text = await page.evaluate(() => document.body?.innerText || '')
        slowPages++
      }
    }
    const title = await page.title()
    if (/just a moment|attention required|access denied|verify you are human/i.test(title)) {
      return { ok: false, reason: `blocked by the site (${title})` }
    }
    if (text.trim().length < 40) return { ok: false, reason: 'page rendered no readable text' }
    if (process.env.SL_DEBUG_TEXT) writeFileSync(`/tmp/sl-debug-${Date.now()}.txt`, text)
    if (writeCache) writeFileSync(cachePath(url, interaction), text)
    return { ok: true, body: text }
  } catch (err) {
    const reason = err?.name === 'TimeoutError' ? `timed out after ${TIMEOUT_MS / 1000}s` : String(err?.message || err).split('\n')[0]
    if (!isRetry && BROWSER_DEAD.test(reason)) {
      // The browser is gone, not the page. Put a new one up and read this page
      // once more; a page that really cannot be read still reports unreadable.
      browserRestarts++
      await restartBrowser()
      return renderPage(url, { waitMs, writeCache, interaction, isRetry: true })
    }
    return { ok: false, reason }
  } finally {
    if (context) {
      try {
        for (const pg of context.pages()) await pg.close().catch(() => {})
      } catch {}
    }
  }
}

async function getPage(url, interaction = { kind: 'none' }) {
  const key = url + interactionKey(interaction)
  if (cache.has(key)) return cache.get(key)
  const promise = (async () => {
    const cached = cachePath(url, interaction)
    // A seeded capture exists because a headless render could not be trusted to
    // produce this view: make.com answers with its annual prices whatever the
    // toggle says. Re-rendering it after the cache ages out replaces a real
    // browser read with a wrong one, and the claim then reports as drift that
    // nobody caused. So for a seeded page read through an interaction, the seed
    // is the read: it is served at any age and its age is reported, never
    // silently overwritten.
    const bare = String(url).replace(/\/+$/, '')
    if (CAPTURE_IS_THE_READ.has(bare)) {
      if (!existsSync(cached)) {
        return {
          ok: false,
          reason: `this entry says its seeded capture is the read, and there is none - seed it: scripts/seed-page-cache.sh ${url} <text-file>`,
        }
      }
      const ageHours = (Date.now() - statSync(cached).mtimeMs) / 3_600_000
      if (ageHours > SEED_MAX_AGE_DAYS * 24) {
        // Not a pass and not a drift: the capture is stale and has to be taken
        // again, so the entry reports NOT READ rather than answering from it.
        return {
          ok: false,
          reason:
            `seeded capture is ${Math.round(ageHours / 24)} days old (limit ${SEED_MAX_AGE_DAYS}) - ` +
            `re-seed it: scripts/seed-page-cache.sh ${url} <text-file>`,
        }
      }
      flaggedCapturePages++
      if (ageHours > oldestFlaggedCaptureHours) oldestFlaggedCaptureHours = ageHours
      return { ok: true, body: readFileSync(cached, 'utf8') }
    }
    if (SEEDED.has(bare) && interaction && interaction.kind !== 'none') {
      if (existsSync(cached)) {
        const ageHours = (Date.now() - statSync(cached).mtimeMs) / 3_600_000
        seededPages++
        if (ageHours > oldestSeedHours) oldestSeedHours = ageHours
        return { ok: true, body: readFileSync(cached, 'utf8') }
      }
      return {
        ok: false,
        reason:
          `no seeded capture for this view, and a headless render cannot set ${interaction.arg}` +
          ` - seed it: scripts/seed-page-cache.sh ${url} <text-file> '${interaction.arg}'`,
      }
    }
    if (!ALWAYS_FRESH.has(String(url).replace(/\/+$/, '')) && existsSync(cached)) {
      const ageHours = (Date.now() - statSync(cached).mtimeMs) / 3_600_000
      if (!FRESH && ageHours < MAX_CACHE_AGE_HOURS) {
        cachedPages++
        return { ok: true, body: readFileSync(cached, 'utf8') }
      }
    }
    // The last capture we hold for this URL is the yardstick for "is this page
    // finished": a render much shorter than it is a skeleton, not a change.
    let previousText = ''
    if (existsSync(cached)) {
      try {
        previousText = readFileSync(cached, 'utf8')
      } catch {}
    }
    return renderPage(url, { interaction, previousText })
  })()
  cache.set(key, promise)
  return promise
}

// One more render of a page whose capture did not carry the claim, never the
// same capture replayed. Bounded by the caller to one per URL per run.
async function retryPage(url, interaction = { kind: 'none' }) {
  if (SEEDED.has(String(url).replace(/\/+$/, ''))) {
    // The seeded capture is the read we trust; report the token as missing
    // rather than replacing it with a render that a 403 or an annual view
    // would answer.
    return { ok: false, seeded: true, reason: 'seeded capture did not carry the token; re-render skipped so the seeded read is not replaced' }
  }
  const again = await renderPage(url, { waitMs: RETRY_WAIT_MS, interaction })
  // Only a successful re-render replaces what we already have. A failed one
  // used to be cached too, so one token missing from a page turned every later
  // claim on that page into "could not be read": twelve perplexity entries
  // reported NOT READ in one run and each one was found when checked alone.
  if (again.ok) cache.set(url + interactionKey(interaction), Promise.resolve(again))
  return again
}

const results = []
let missing = 0
let unreadable = 0
let notRendered = 0
let found = 0
let skipped = 0
let retriedPages = 0
let unknownInteractions = 0
// Sources whose page no longer exists. Publish-side, like drift, with its own exit code.
let goneSources = 0
let seededPages = 0
let oldestSeedHours = 0

// Progress, one line per entry, on stderr so stdout keeps its shape (summary
// first, then the detail). A pass over 584 entries takes minutes; without this
// the run prints nothing until it ends, which means a timeout leaves no trace of
// where it got to and the pass has to be split by hand to be observed at all.
const totalEntries = (ledger.entries || []).filter((e) => !ONLY || ONLY.has(e.id)).length
let seenEntries = 0
const progress = (status, id, extra = '') => {
  seenEntries += 1
  process.stderr.write(`[${seenEntries}/${totalEntries}] ${status.padEnd(12)} ${id}${extra ? ' ' + extra : ''}\n`)
}

for (const entry of ledger.entries || []) {
  if (ONLY && !ONLY.has(entry.id)) continue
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
    progress('SKIP', entry.id)
    skipped++
    results.push({ id: entry.id, status: 'skip', url, detail: 'no tokens: read by eye' })
    continue
  }
  const interaction = parseInteraction(entry?.source?.method)
  if (interaction.kind === 'unknown') {
    unknownInteractions++
    results.push({
      id: entry.id,
      status: 'unknownInteraction',
      url,
      detail:
        `source.method says "browser: ${interaction.arg}", which is not one of the interactions this checker implements ` +
        `(none, tab="...", billing="yearly|monthly", slider=N, select="label"="option"). Nothing was read: ` +
        `an unrecognised instruction must not fall back to a plain render that passes.`,
    })
    continue
  }
  const perToken = []
  let blocked = null
  let goneSource = null
  const bodies = new Map()
  for (const t of tokens) {
    if (!t.url) {
      blocked = blocked || { url: null, reason: 'entry has tokens but no source URL' }
      perToken.push({ token: t.token, url: null, found: false, unreadable: true })
      continue
    }
    const page = await getPage(t.url, interaction)
    if (!page.ok && page.gone) {
      goneSource = { url: t.url, reason: page.reason }
      break
    }
    if (!page.ok) {
      const reason = BROWSER_ONLY.has(t.url.replace(/\/+$/, ''))
        ? `${page.reason}; known browser-only page, needs a cloud-browser read: scripts/seed-page-cache.sh ${t.url} <text-file>`
        : page.reason
      blocked = blocked || { url: t.url, reason }
      perToken.push({ token: t.token, url: t.url, found: false, unreadable: true })
      continue
    }
    bodies.set(t.url, page.body)
    perToken.push({ token: t.token, url: t.url, found: hasToken(page.body, t.token) })
  }
  if (goneSource) {
    progress('GONE', entry.id, goneSource.url)
    goneSources++
    results.push({
      id: entry.id,
      status: 'gone',
      url: goneSource.url,
      detail:
        `${goneSource.reason}. This claim now rests on a page that does not exist: find another ` +
        `source for it, or change the sentence that makes it. Re-reading will not help.`,
    })
    continue
  }
  if (blocked) {
    progress('NOT READ', entry.id, blocked.reason || '')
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
      const again = await retryPage(url, interaction)
      retriedPages++
      if (!again.ok) {
        // A skipped retry (seeded capture) is not a page that failed to render:
        // the capture we already read is the one to judge, so hand the original
        // text to the skeleton test instead of an empty string that looks short.
        if (again.seeded && bodies.has(url)) retryText.set(url, bodies.get(url))
        continue
      }
      retryText.set(url, again.body)
      for (const t of missed) if (t.url === url) t.found = hasToken(again.body, t.token)
    }
  }
  const stillMissed = perToken.filter((t) => !t.found)
  if (!stillMissed.length) progress('FOUND', entry.id)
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
      progress('NOT RENDERED', entry.id, urls[0])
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
    progress('MISSING', entry.id, stillMissed.map((t) => t.token).join(', ').slice(0, 80))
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
const seedLine = seededPages
  ? `, ${seededPages} from seeded browser captures (oldest ${Math.round(oldestSeedHours)}h)`
  : ''
const lateLine = lateLoadPages ? `, ${lateLoadPages} read after a load timeout` : ''
const restartLine = browserRestarts ? `, ${browserRestarts} browser relaunch${browserRestarts === 1 ? '' : 'es'}` : ''
const slowLine = slowPages ? `, ${slowPages} slow-paint re-read${slowPages === 1 ? '' : 's'}` : ''
const flaggedLine = flaggedCapturePages
  ? `, ${flaggedCapturePages} from flagged captures (oldest ${Math.round(oldestFlaggedCaptureHours / 24 * 10) / 10}d, limit ${SEED_MAX_AGE_DAYS}d)`
  : ''
const cacheLine = `[${renderedPages} pages rendered now, ${cachedPages} from cache under ${MAX_CACHE_AGE_HOURS}h${seedLine}, ${retriedPages} re-rendered after a missing token, ${unknownInteractions} unknown interaction${lateLine}${restartLine}${slowLine}${flaggedLine}]`
const summaryLine = unknownInteractions
  ? `source ledger: UNKNOWN INTERACTION - ${unknownInteractions} entr${unknownInteractions === 1 ? 'y' : 'ies'} name an interaction the checker does not implement, so nothing was read there` +
    ` (${found} matched, ${skipped} by eye, ${missing} missing, ${goneSources} gone, ${unreadable} unreadable, ${notRendered} not rendered) ${cacheLine}`
  : missing
  ? `source ledger: DRIFT - ${missing} token${missing === 1 ? '' : 's'} no longer on the page` +
    ` (${found} matched, ${skipped} by eye, ${unreadable} could not be read, ${notRendered} not rendered) ${cacheLine}`
  : goneSources
    ? `source ledger: SOURCE GONE - ${goneSources} claim${goneSources === 1 ? '' : 's'} rest on a page that no longer exists,` +
      ` which needs a new source or a changed sentence rather than a re-read` +
      ` (${found} matched, ${skipped} by eye, ${notRendered} not rendered) ${cacheLine}`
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
    } else if (r.status === 'gone') {
      console.log(`GONE       ${r.id}\n           ${r.url}\n           ${r.detail}`)
    } else if (r.status === 'unreadable') {
      console.log(`NOT READ   ${r.id}\n           ${r.url}\n           ${r.detail}`)
    } else if (r.status === 'notRendered') {
      console.log(`NOT RENDERED ${r.id}\n           ${r.url}\n           ${r.detail}`)
    } else if (r.status === 'unknownInteraction') {
      console.log(`UNKNOWN    ${r.id}\n           ${r.url}\n           ${r.detail}`)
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
  console.log('exit 4 = a source page no longer exists (publish-side: find a new source, or change the sentence).')
  console.log(summaryLine)
}

if (browser) await browser.close().catch(() => {})
process.exit(
  missing > 0 || unknownInteractions > 0
    ? 1
    : unreadable > 0
      ? 2
      : notRendered > 0
        ? 3
        : goneSources > 0
          ? 4
          : 0
)
