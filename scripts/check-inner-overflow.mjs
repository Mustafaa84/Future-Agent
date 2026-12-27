#!/usr/bin/env node
/**
 * Inside a figure: does its content fit the box that holds it?
 *
 * Why this exists. /tools/se-ranking drew three figures at 390 where the figure's
 * own headline was cut mid-sentence and the figure scrolled sideways. The 390
 * screenshot pass was clean on that page, because check-overflow asks whether a
 * child escapes its parent - and nothing escaped: the article clips, the figure
 * box clips, and the document never grows. The defect lives one level lower, in
 * the container that holds the svg, img or table. This measures that container.
 *
 * What it measures, per page and per width:
 *   For every element that holds an svg, an img or a table (the "figure
 *   container": the element whose box the figure is drawn inside), compare
 *   scrollWidth with clientWidth. scrollWidth > clientWidth + tolerance means the
 *   figure is wider than the box a reader can see.
 *   It also records the document's own scrollWidth against the viewport, so a page
 *   that scrolls sideways is named separately from a figure that scrolls inside
 *   its box.
 *
 * What it does not decide: whether that is wrong. A container with overflow-x
 * auto is a deliberate swipe area, and a container without one is clipping. Both
 * fail the same measurement, and each line says which one it is (`swipeable` or
 * `CLIPPED`), because the fix is different: one needs a smaller figure, the other
 * needs the figure to be swipeable at all.
 *
 * Usage:
 *   node scripts/check-inner-overflow.mjs                  # every sitemap page, 390 and 768
 *   node scripts/check-inner-overflow.mjs --only /tools/se-ranking
 *   node scripts/check-inner-overflow.mjs --widths 390     # one width
 *   node scripts/check-inner-overflow.mjs --prefix /tools   # one section
 *   node scripts/check-inner-overflow.mjs --self-test      # prove it can fail
 * What fails the run: a figure - an svg or an img - wider than its box, at any
 * size, because an image can always be drawn to fit. A table wrapper that scrolls
 * is reported and does not fail: a pricing table has columns, and the site's
 * pattern for it is a swipe box, which is what the blog tables use too. A table
 * wrapper that clips without scrolling does fail, because then the columns are
 * simply gone.
 *
 * Exit: 0 every figure fits and no table is clipped; 1 one does not; 2 nothing checked.
 */
import { chromium } from 'playwright'

const args = process.argv.slice(2)
const argOf = (name, fallback) => {
  const i = args.indexOf(name)
  return i === -1 ? fallback : args[i + 1]
}
const BASE = argOf('--base', process.env.BASE_URL || 'https://futureagent.net').replace(/\/$/, '')
const ONLY = (argOf('--only', '') || '').split(',').map((s) => s.trim()).filter(Boolean)
const PREFIX = argOf('--prefix', '')
const LIMIT = Number(argOf('--limit', '0')) || 0
const WIDTHS = (argOf('--widths', '390,768')).split(',').map((w) => Number(w.trim())).filter(Boolean)
const TOLERANCE = Number(argOf('--tolerance', '1'))

const MEASURE = ({ tolerance }) => {
  const visible = (el) => {
    let node = el
    while (node && node !== document.body) {
      const cs = getComputedStyle(node)
      if (cs.display === 'none' || cs.visibility === 'hidden') return false
      node = node.parentElement
    }
    return true
  }
  const describe = (el) => {
    const tag = el.tagName.toLowerCase()
    const cls = el.className && typeof el.className === 'string' ? el.className.trim().split(/\s+/).slice(0, 3).join('.') : ''
    return tag + (cls ? `.${cls}` : '')
  }
  const childOf = (el) => {
    const img = el.querySelector('img')
    if (img) return `img ${(img.getAttribute('src') || '').replace(/^https?:\/\/[^/]+/, '')}`.trim()
    const svg = el.querySelector('svg')
    if (svg) return 'svg'
    const table = el.querySelector('table')
    if (table) return 'table'
    return ''
  }
  const containers = []
  const seen = new Set()
  for (const child of document.querySelectorAll('svg, img, table')) {
    if (!visible(child)) continue
    // The box that clips a figure is not always its direct parent: a tool page
    // wraps the img in min-w-[680px] and puts the scroller one level above, so the
    // parent measures clean and the box above it overflows. Walk up until the
    // first ancestor that actually overflows, and record how far up it was.
    const figRect = child.getBoundingClientRect()
    let node = child.parentElement
    let depth = 1
    while (node && node !== document.body && depth <= 8) {
      // Only blame a box this figure actually overflows: an ancestor can overflow
      // because of a different child, and counting that would put a clean figure in
      // the report.
      const causedByThisFigure = figRect.width > node.clientWidth + tolerance
      if (causedByThisFigure && node.scrollWidth - node.clientWidth > tolerance) break
      node = node.parentElement
      depth++
    }
    if (!node || node === document.body || depth > 8) continue
    if (seen.has(node)) continue
    seen.add(node)
    const cs = getComputedStyle(node)
    containers.push({
      selector: describe(node),
      holds: childOf(node),
      isFigure: Boolean(node.querySelector('svg, img')),
      scrollWidth: node.scrollWidth,
      clientWidth: node.clientWidth,
      overflow: node.scrollWidth - node.clientWidth,
      depth,
      scrollable: /auto|scroll/.test(cs.overflowX),
    })
  }
  return {
    doc: { scrollWidth: document.documentElement.scrollWidth, clientWidth: document.documentElement.clientWidth },
    containers,
  }
}

async function selfTest(browser) {
  const page = await browser.newPage({ viewport: { width: 390, height: 800 } })
  const svg = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='760' height='470'/%3E"
  await page.setContent(`<!doctype html><html><body style="margin:0">
    <div id="article" style="width:310px;overflow:hidden">
      <div id="clipped" style="width:310px"><img src="${svg}" style="width:760px;display:block"></div>
      <div id="swipe" style="width:310px;overflow-x:auto"><div style="min-width:680px"><img src="${svg}" style="width:100%;display:block"></div></div>
      <div id="fine" style="width:310px"><img src="${svg}" style="width:100%;display:block"></div>
    </div>
  </body></html>`)
  await page.waitForTimeout(150)
  const { doc, containers } = await page.evaluate(MEASURE, { tolerance: 1 })
  await page.close()
  const clipped = containers.find((c) => !c.scrollable)
  const swipe = containers.find((c) => c.scrollable)
  const ok = Boolean(clipped && swipe) && containers.length === 2 && doc.scrollWidth === doc.clientWidth
  console.log(`self-test: containers=${containers.length} (expected 2: the clipped one and the swipe one)`)
  console.log(`  clipped: ${clipped ? `${clipped.scrollWidth}/${clipped.clientWidth} overflow ${clipped.overflow} at depth ${clipped.depth}` : 'MISSED'}`)
  console.log(`  swipe:   ${swipe ? `${swipe.scrollWidth}/${swipe.clientWidth} overflow ${swipe.overflow} at depth ${swipe.depth}` : 'MISSED'}`)
  console.log(`  fluid:   ${containers.length === 2 ? 'quiet, as it should be' : 'WRONG'}`)
  console.log(ok ? 'self-test PASS: it finds a figure wider than its box, tells a swipe from a clip, and stays quiet on a fluid figure' : 'self-test FAIL')
  return ok
}

let browser
try {
  browser = await chromium.launch({ args: ['--no-sandbox'] })
} catch (err) {
  console.log(`inner-overflow: NOT READ - no browser could be started (${String(err.message).split('\n')[0]})`)
  process.exit(2)
}

if (args.includes('--self-test')) {
  const ok = await selfTest(browser)
  await browser.close()
  process.exit(ok ? 0 : 1)
}

async function targets() {
  if (ONLY.length) return ONLY
  try {
    const res = await fetch(`${BASE}/sitemap.xml`)
    const xml = await res.text()
    return [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)]
      .map((m) => m[1].trim().replace(/^https?:\/\/[^/]+/, ''))
      .filter(Boolean)
      .filter((p) => !PREFIX || p.startsWith(PREFIX))
      .slice(0, LIMIT || undefined)
  } catch {
    console.log('inner-overflow: could not read the sitemap; nothing was checked')
    process.exit(2)
  }
}

const list = await targets()
const context = await browser.newContext({
  viewport: { width: WIDTHS[0], height: 900 },
  isMobile: true,
  hasTouch: true,
  extraHTTPHeaders: { 'x-futureagent-internal': '1' },
})
const page = await context.newPage()
const unreadable = []
let checked = 0
let measured = 0
let failing = 0
const pageScrolls = []

for (const width of WIDTHS) {
  await page.setViewportSize({ width, height: 900 })
  for (const path of list) {
    try {
      await page.goto(`${BASE}${path}${path.includes('?') ? '&' : '?'}inner=${Date.now()}`, {
        waitUntil: 'domcontentloaded',
        timeout: 45000,
      })
    } catch (err) {
      unreadable.push(`${width} ${path} (${String(err.message).split('\n')[0].slice(0, 50)})`)
      continue
    }
    await page.waitForTimeout(700)
    const { doc, containers } = await page.evaluate(MEASURE, { tolerance: TOLERANCE })
    checked++
    measured += containers.length
    if (doc.scrollWidth > doc.clientWidth + TOLERANCE) {
      pageScrolls.push(`${width} ${path} document ${doc.scrollWidth}/${doc.clientWidth}`)
    }
    if (containers.length) {
      const bad = containers.filter((c) => c.isFigure || !c.scrollable)
      if (bad.length) failing++
      console.log(`${bad.length ? 'FIGURES' : 'TABLES '} ${width} ${path}`)
      for (const c of containers) {
        console.log(
          `  ${c.selector} holds ${c.holds} (${c.depth} level(s) up): scrollWidth ${c.scrollWidth} vs ` +
            `clientWidth ${c.clientWidth} (${c.overflow}px over, ${c.scrollable ? 'swipeable' : 'CLIPPED - no scroll'})`
        )
      }
    }
  }
}

await browser.close()
console.log(
  `inner-overflow: ${checked} page-width(s) checked, ${failing} with a figure (or a clipped table) wider than its box, ` +
    `${measured} overflowing container(s), ${pageScrolls.length} page(s) scrolling sideways, ${unreadable.length} unreadable`
)
for (const p of pageScrolls) console.log(`  PAGE SCROLLS ${p}`)
for (const u of unreadable) console.log(`  unreadable: ${u}`)
if (unreadable.length) {
  console.log('  Nothing was checked on those pages.')
  process.exit(2)
}
process.exit(failing > 0 ? 1 : 0)
