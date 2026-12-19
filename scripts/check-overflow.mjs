#!/usr/bin/env node
/**
 * Phone-width layout check: does anything break out of the box it lives in?
 *
 * Why this exists: the homepage's "battle" promo card shipped with an
 * illustration column that measured 0 by 0 below lg, so its inner card fell
 * back to a minimum content box and sat 49px outside the card's bottom edge -
 * a fragment of an emoji tile poking through the border on every phone. Nothing
 * in the build could see it: the HTML was valid, the build passed, and it was
 * only visible at a width nobody's test looked at. This looks.
 *
 * It is geometric, not pixel-diffing, so it does not care about fonts, emoji
 * rendering or antialiasing: for every rendered element it compares the
 * element's box with its parent's box and reports a child that extends past the
 * parent by more than --tolerance pixels on any side.
 *
 * What it deliberately ignores, and why each one is not a bug:
 *   - anything invisible: opacity 0, visibility hidden, aria-hidden, or
 *     pointer-events:none. That covers the decorative glows and the duplicated
 *     marquee track, which are meant to bleed and are clipped by an ancestor.
 *   - anything inside a known scroller: the category chip row, the marquee rail
 *     and any element marked data-overflow-ok. These scroll on purpose; the
 *     list is an allowlist of places, not a rule that teaches the check to
 *     ignore overflow.
 *   - fixed-position elements: they are placed against the viewport.
 *   - escapes smaller than the tolerance. Half of a 20px timeline dot sits
 *     outside its parent on purpose (9px each side); a real break-out is tens
 *     of pixels, which is what the tolerance is for.
 *
 * Exit codes, the same language as the other guards:
 *   0  every checked element sits inside its parent
 *   1  an element breaks out of its parent, or the page scrolls sideways
 *   2  nothing was checked: no browser, or a page could not be loaded
 *
 * Usage:
 *   node scripts/check-overflow.mjs                      # the live site
 *   node scripts/check-overflow.mjs --base http://localhost:3000
 *   node scripts/check-overflow.mjs --self-test          # prove it can fail
 *   node scripts/check-overflow.mjs --widths 390,768,1024
 */

import { chromium } from 'playwright'

const args = process.argv.slice(2)
const argOf = (name, fallback) => {
  const i = args.indexOf(name)
  return i === -1 ? fallback : args[i + 1]
}
const BASE = argOf('--base', process.env.BASE_URL || 'https://futureagent.net').replace(/\/$/, '')
const WIDTHS = argOf('--widths', '390,768').split(',').map((w) => Number(w.trim())).filter(Boolean)
const TOLERANCE = Number(argOf('--tolerance', '12'))
const SELF_TEST = args.includes('--self-test')
const VERBOSE = args.includes('--verbose')

// Runs in the page.
function findBreaks(tolerance) {
  const allowlist = [
    /(^|\s)overflow-x-auto(\s|$)/,
    /(^|\s)overflow-y-auto(\s|$)/,
    /(^|\s)overflow-auto(\s|$)/,
    /(^|\s)no-scrollbar(\s|$)/,
    /(^|\s)animate-marquee/,
  ]
  // A place that scrolls on purpose, in either of the two ways the site says
  // so: an ancestor whose computed overflow is auto or scroll (the chip row,
  // the marquee rail), or one of the named classes below, or an explicit
  // data-overflow-ok marker for a rail that is none of those.
  const scroller = (el) => {
    const cs = getComputedStyle(el)
    if (/auto|scroll/.test(cs.overflowX) || /auto|scroll/.test(cs.overflowY)) return true
    const cls = typeof el.className === 'string' ? el.className : ''
    return allowlist.some((re) => re.test(cls)) || el.hasAttribute('data-overflow-ok')
  }
  const label = (el) => {
    const cls = typeof el.className === 'string' ? el.className.trim().split(/\s+/).filter(Boolean).slice(0, 4).join('.') : ''
    const id = el.id ? '#' + el.id : ''
    return el.tagName.toLowerCase() + id + (cls ? '.' + cls : '')
  }
  const hidden = (el) => {
    const cs = getComputedStyle(el)
    if (cs.display === 'none' || cs.visibility === 'hidden') return true
    if (Number(cs.opacity) === 0) return true
    if (cs.pointerEvents === 'none') return true
    if (el.getAttribute('aria-hidden') === 'true') return true
    if (cs.position === 'fixed') return true
    // Inside a closed <details> the answer is not on screen: Chrome keeps it
    // laid out with content-visibility, so its box still overflows the summary.
    if (el.closest('details:not([open])')) return true
    return false
  }
  // Table rows, cells and sections are laid out by the table algorithm, not by
  // their parent's box: a <th> legitimately sits outside its <tr>'s rect. The
  // site also restyles them to display:block for phones, so the tag is the
  // reliable test, not the computed display. The table itself is still checked,
  // and so is whatever wraps it.
  const TABLE_TAGS = new Set(['TABLE', 'THEAD', 'TBODY', 'TFOOT', 'TR', 'TH', 'TD', 'CAPTION', 'COLGROUP', 'COL'])
  const tablePart = (el) =>
    TABLE_TAGS.has(el.tagName) ||
    /^table-(row|row-group|header-group|footer-group|cell|column|column-group|caption)$/.test(getComputedStyle(el).display)
  // Decorative motion that is meant to grow past its parent: the pulsing ring
  // behind the VS badge scales to twice its size on every beat.
  const decorative = (el) => {
    const cls = typeof el.className === 'string' ? el.className : ''
    return /(^|\s)animate-(ping|pulse|bounce)(\s|$)/.test(cls)
  }
  const insideScroller = (el) => {
    if (scroller(el)) return true
    let a = el.parentElement
    while (a && a !== document.body) {
      if (scroller(a)) return true
      a = a.parentElement
    }
    return false
  }

  const breaks = []
  const all = document.querySelectorAll('body *')
  for (const el of all) {
    const b = el.getBoundingClientRect()
    if (b.width < 1 || b.height < 1) continue
    if (hidden(el) || decorative(el)) continue
    const parent = el.parentElement
    if (!parent || parent === document.body || parent === document.documentElement) continue
    if (hidden(parent)) continue
    if (tablePart(el) || tablePart(parent)) continue
    if (insideScroller(el)) continue
    const p = parent.getBoundingClientRect()
    const sides = {
      bottom: Math.round(b.bottom - p.bottom),
      right: Math.round(b.right - p.right),
      left: Math.round(p.left - b.left),
      top: Math.round(p.top - b.top),
    }
    const worst = Object.entries(sides).sort((x, y) => y[1] - x[1])[0]
    if (worst[1] > tolerance) {
      breaks.push({
        el: label(el),
        parent: label(parent),
        side: worst[0],
        px: worst[1],
        parentBox: { w: Math.round(p.width), h: Math.round(p.height) },
      })
    }
  }
  // A page that scrolls sideways on a phone is its own defect.
  const doc = document.documentElement
  const sideways = doc.scrollWidth - window.innerWidth
  return { breaks, sideways: Math.round(sideways), scrollWidth: doc.scrollWidth, innerWidth: window.innerWidth }
}

async function checkPage(page, url) {
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 })
  // Let client components settle: the directory grid and the plan cards render
  // after hydration, and a box that has not been laid out yet is not a verdict.
  await page.waitForTimeout(2500)
  return page.evaluate(findBreaks, TOLERANCE)
}

async function selfTest(browser) {
  // A page with one real break, one scroller and one decorative glow. The
  // check must flag the first and only the first: a guard that cannot fail on
  // the bug it was written for is decoration.
  const fixture = `<!doctype html><html><body style="margin:0">
    <div id="card" style="position:relative;width:320px;height:200px;margin:20px auto;border:1px solid #333">
      <div id="ghost" style="position:absolute;inset:0;pointer-events:none;width:0;height:0">
        <div id="glow" style="position:absolute;top:-40px;left:-40px;width:120px;height:120px;border-radius:9999px;background:#0ff;opacity:.2"></div>
      </div>
      <div id="collapsed" style="position:relative;width:0;height:0">
        <div id="escapee" style="position:absolute;inset:16px;min-width:66px;min-height:66px;background:#f00"></div>
      </div>
    </div>
    <div id="rail" style="overflow-x:auto;width:320px;margin:0 auto">
      <div id="wide" style="width:1200px;height:40px;background:#222"></div>
    </div>
  </body></html>`
  const page = await browser.newPage({ viewport: { width: 390, height: 800 } })
  await page.setContent(fixture)
  await page.waitForTimeout(200)
  const { breaks } = await page.evaluate(findBreaks, TOLERANCE)
  const caught = breaks.some((b) => b.el.startsWith('div#escapee') || b.el.includes('escapee'))
  const flaggedGlow = breaks.some((b) => b.el.includes('glow') || b.el.includes('ghost'))
  const flaggedRail = breaks.some((b) => b.el.includes('wide'))
  await page.close()
  const ok = caught && !flaggedGlow && !flaggedRail
  console.log(`self-test: escapee caught=${caught} glow flagged=${flaggedGlow} rail flagged=${flaggedRail}`)
  console.log(ok ? 'self-test PASS: the check fails on a real break and stays quiet on a scroller' : 'self-test FAIL')
  return ok ? 0 : 1
}

async function main() {
  let browser
  try {
    browser = await chromium.launch()
  } catch (err) {
    console.log(`overflow: NOT READ - no browser could be started (${String(err.message).split('\n')[0]})`)
    console.log('  Run `npx playwright install chromium` in this checkout. Nothing was checked.')
    process.exit(2)
  }

  if (SELF_TEST) {
    const code = await selfTest(browser)
    await browser.close()
    process.exit(code)
  }

  const page = await browser.newPage({ viewport: { width: WIDTHS[0], height: 900 } })
  const targets = ['/', '/tools', '/tools/category/marketing', '/blog', '/compare?tools=chatgpt,claude-ai']

  // One real tool page and one real post, taken from the live pages so the
  // list does not rot the moment a slug changes.
  try {
    await page.goto(`${BASE}/tools`, { waitUntil: 'domcontentloaded', timeout: 45000 })
    const slug = await page.evaluate(() => {
      const a = Array.from(document.querySelectorAll('a[href^="/tools/"]')).find((el) => !el.getAttribute('href').includes('category'))
      return a ? a.getAttribute('href') : null
    })
    if (slug) targets.push(slug)
  } catch { /* the /tools page itself is already in the list and will report */ }
  try {
    await page.goto(`${BASE}/blog`, { waitUntil: 'domcontentloaded', timeout: 45000 })
    const post = await page.evaluate(() => {
      const a = Array.from(document.querySelectorAll('a[href^="/blog/"]')).find((el) => {
        const h = el.getAttribute('href')
        return h && !h.includes('/category/') && h.split('/').filter(Boolean).length === 2
      })
      return a ? a.getAttribute('href') : null
    })
    if (post) targets.push(post)
  } catch { /* /blog is already in the list */ }

  let checked = 0
  let broken = 0
  const unreadable = []

  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 900 })
    for (const path of targets) {
      const url = `${BASE}${path}${path.includes('?') ? '&' : '?'}overflow-check=${Date.now()}`
      let res
      try {
        res = await checkPage(page, url)
      } catch (err) {
        unreadable.push(`${width} ${path} (${String(err.message).split('\n')[0].slice(0, 80)})`)
        continue
      }
      checked += 1
      const problems = []
      if (res.breaks.length) problems.push(...res.breaks.map((b) => `${b.el} escapes ${b.parent} by ${b.px}px (${b.side}); parent ${b.parentBox.w}x${b.parentBox.h}`))
      if (res.sideways > 1) problems.push(`the page scrolls sideways by ${res.sideways}px (document ${res.scrollWidth} vs viewport ${res.innerWidth})`)
      if (problems.length) {
        broken += 1
        console.log(`BREAK ${width} ${path}`)
        for (const p of problems.slice(0, 8)) console.log(`  ${p}`)
        if (problems.length > 8) console.log(`  ... and ${problems.length - 8} more`)
      } else if (VERBOSE) {
        console.log(`ok    ${width} ${path}`)
      }
    }
  }

  await page.close()
  await browser.close()

  if (unreadable.length) {
    for (const u of unreadable) console.log(`unreadable: ${u}`)
  }
  console.log(
    `overflow: ${checked} page-width(s) checked at ${WIDTHS.join('/')}px, tolerance ${TOLERANCE}px, ` +
      `${broken} with something breaking out, ${unreadable.length} unreadable`
  )
  if (broken > 0) {
    console.log('  A child outside its parent at phone width is a layout defect: give the parent a size,')
    console.log('  or mark the scrolling rail with data-overflow-ok if it is meant to scroll.')
    process.exit(1)
  }
  if (unreadable.length) {
    console.log('  Nothing was checked on those pages. Re-run once the site answers.')
    process.exit(2)
  }
  process.exit(0)
}

main().catch((err) => {
  console.log(`overflow: NOT READ - ${err && err.message ? err.message.split('\n')[0] : err}`)
  process.exit(2)
})
