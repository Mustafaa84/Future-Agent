#!/usr/bin/env node
/**
 * Tables on a phone: can the reader actually read the columns?
 *
 * Why this exists. /blog/n8n-hosting-cost shipped a pricing table with rows
 * hundreds of pixels tall and its last column clipped at 390, and nothing in the
 * build could see it. check-overflow could not: the table sat inside the article,
 * which clips, so the document never grew wider than the viewport. The defect was
 * invisible to a document-width test and obvious to a reader.
 *
 * What it measures, per visible table, at phone width:
 *   1. the table is treated for small screens - it carries the reflow treatment
 *      (labelled cards) or sits in a horizontal scroll container; a table that is
 *      neither is being clipped by whatever holds it;
 *   2. its right edge is inside the viewport;
 *   3. no row is taller than MAX_ROW_HEIGHT, which is what "the content floats in
 *      the middle of empty space" looks like as a number.
 *
 * What it ignores: a table inside a display:none ancestor. Comparison posts keep a
 * desktop matrix in `hidden lg:block` beside the mobile cards; it is not on screen
 * at 390 and is not a defect.
 *
 * What it counts separately: a fallback. The defect class here is "a table our
 * parser refuses" - a colspan produced it on 26 Dec, a rowspan produces it today,
 * a cell shape we have not seen yet will produce it later. When parseTable gives
 * up, the page wraps the table in .table-scroll.table-fallback: the reader can
 * swipe it, so it is readable, but they get a raw table where every other table
 * gets labelled cards. That is a signal worth counting, so FALLBACK lines are
 * printed on every run. They do not set the exit code - a fallback is readable,
 * and a guard that goes red on a shape we accept on purpose gets switched off.
 *
 * Usage:
 *   node scripts/check-tables.mjs                 # every page in the sitemap
 *   node scripts/check-tables.mjs --only /blog/x  # one page
 * Exit: 0 every visible table is readable; 1 at least one is not; 2 nothing checked.
 */
import { chromium } from 'playwright'

const args = process.argv.slice(2)
const argOf = (name, fallback) => {
  const i = args.indexOf(name)
  return i === -1 ? fallback : args[i + 1]
}
const BASE = argOf('--base', process.env.BASE_URL || 'https://futureagent.net').replace(/\/$/, '')
const ONLY = (argOf('--only', '') || '').split(',').map((s) => s.trim()).filter(Boolean)
const LIMIT = Number(argOf('--limit', '0')) || 0
const WIDTH = Number(argOf('--width', '390'))
const MAX_ROW_HEIGHT = Number(argOf('--max-row', '200'))

async function targets() {
  if (ONLY.length) return ONLY
  try {
    const res = await fetch(`${BASE}/sitemap.xml`)
    const xml = await res.text()
    return [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)]
      .map((m) => m[1].trim().replace(/^https?:\/\/[^/]+/, ''))
      .filter(Boolean)
      .slice(0, LIMIT || undefined)
  } catch {
    console.log('tables: could not read the sitemap; nothing was checked')
    process.exit(2)
  }
}

const MEASURE = ({ maxRow }) => {
  const visible = (el) => {
    let node = el
    while (node && node !== document.body) {
      const cs = getComputedStyle(node)
      if (cs.display === 'none' || cs.visibility === 'hidden') return false
      node = node.parentElement
    }
    return true
  }
  const inScroller = (el) => {
    let node = el.parentElement
    while (node && node !== document.body) {
      const cs = getComputedStyle(node)
      if (/auto|scroll/.test(cs.overflowX) || node.classList.contains('table-scroll')) return true
      node = node.parentElement
    }
    return false
  }
  return [...document.querySelectorAll('table')]
    .filter(visible)
    .map((t) => {
      const rect = t.getBoundingClientRect()
      const row = t.querySelector('tr')
      const rowH = row ? Math.round(row.getBoundingClientRect().height) : 0
      return {
        width: Math.round(rect.width),
        tallestRow: rowH,
        // the page marks a table it could not parse; see the header
        fallback: !!t.closest('.table-fallback'),
        problems: [
          !t.className.includes('reflow-table') && !inScroller(t) ? 'no mobile treatment and not in a scroller' : null,
          // Only a table that is NOT in a scroller has to fit: inside one, being
          // wider than the viewport is the point, and the reader can swipe.
          !inScroller(t) && Math.round(rect.right) > window.innerWidth + 1
            ? `right edge at ${Math.round(rect.right)} past the ${window.innerWidth} viewport`
            : null,
          rowH > maxRow ? `a row is ${rowH}px tall` : null,
        ].filter(Boolean),
      }
    })
}

// A guard that cannot fail on the bug it was written for is decoration. The
// fixture is the shape of the n8n defect: a four-column table with no mobile
// treatment inside a clipping parent, beside the two shapes that must stay quiet -
// a reflow table, and a desktop matrix inside display:none.
async function selfTest(browser) {
  const page = await browser.newPage({ viewport: { width: WIDTH, height: 800 } })
  await page.setContent(`<!doctype html><html><body style="margin:0">
    <div id="article" style="width:358px;overflow:hidden">
      <table id="raw" style="width:430px"><thead><tr><th>Plan</th><th>Monthly</th><th>Annual</th><th>Includes</th></tr></thead>
        <tbody><tr><td>Pro</td><td>$60</td><td>50</td><td>Long description that wraps</td></tr></tbody></table>
    </div>
    <table id="reflow" class="reflow-table" style="width:356px"><tbody><tr><td>fine</td><td>x</td></tr></tbody></table>
    <div class="table-scroll table-fallback"><table id="fallback" style="width:700px"><tbody><tr><td>a</td><td>b</td></tr></tbody></table></div>
    <div style="display:none"><table id="hidden" style="width:900px"><tbody><tr><td>desktop only</td></tr></tbody></table></div>
  </body></html>`)
  await page.waitForTimeout(100)
  const rows = await page.evaluate(MEASURE, { maxRow: MAX_ROW_HEIGHT })
  await page.close()
  const flagged = rows.filter((r) => r.problems.length).length
  const fallbacks = rows.filter((r) => r.fallback).length
  const ok = flagged === 1 && fallbacks === 1
  console.log(
    `self-test: visible tables=${rows.length} flagged=${flagged} fallbacks=${fallbacks} ` +
      '(expected 1 flagged: the raw wide table; 1 fallback: the wrapped one)'
  )
  console.log(
    ok
      ? 'self-test PASS: it fails on a raw wide table, counts a wrapped fallback, and stays quiet on a reflow table and a hidden one'
      : 'self-test FAIL'
  )
  return ok
}

let browser
try {
  browser = await chromium.launch({ args: ['--no-sandbox'] })
} catch (err) {
  console.log(`tables: NOT READ - no browser could be started (${String(err.message).split('\n')[0]})`)
  process.exit(2)
}

if (args.includes('--self-test')) {
  const ok = await selfTest(browser)
  await browser.close()
  process.exit(ok ? 0 : 1)
}

const context = await browser.newContext({
  viewport: { width: WIDTH, height: 900 },
  isMobile: true,
  hasTouch: true,
  extraHTTPHeaders: { 'x-futureagent-internal': '1' },
})
const page = await context.newPage()
const list = await targets()
let checked = 0
let withTables = 0
let broken = 0
let fallbacks = 0
const unreadable = []

for (const path of list) {
  try {
    await page.goto(`${BASE}${path}${path.includes('?') ? '&' : '?'}table-check=${Date.now()}`, {
      waitUntil: 'domcontentloaded',
      timeout: 45000,
    })
  } catch (err) {
    unreadable.push(`${path} (${String(err.message).split('\n')[0].slice(0, 60)})`)
    continue
  }
  await page.waitForTimeout(900)
  const tables = await page.evaluate(MEASURE, { maxRow: MAX_ROW_HEIGHT })
  checked++
  if (!tables.length) continue
  withTables++
  const fell = tables.filter((t) => t.fallback).length
  if (fell) {
    fallbacks += fell
    console.log(`FALLBACK ${path} - ${fell} table(s) our parser refused: scrollable, but cards would be better`)
  }
  const bad = tables.filter((t) => t.problems.length)
  if (bad.length) {
    broken++
    console.log(`TABLE ${WIDTH} ${path}`)
    for (const t of bad) console.log(`  ${t.width}px wide, tallest row ${t.tallestRow}px: ${t.problems.join('; ')}`)
  }
}

await browser.close()
console.log(
  `tables: ${checked} page(s) checked at ${WIDTH}px, ${withTables} with a visible table, ` +
    `${broken} with a table a reader cannot read, ${fallbacks} fallen back to a scroll container, ` +
    `${unreadable.length} unreadable`
)
if (unreadable.length) {
  for (const u of unreadable) console.log(`unreadable: ${u}`)
  console.log('  Nothing was checked on those pages.')
  process.exit(2)
}
process.exit(broken > 0 ? 1 : 0)
