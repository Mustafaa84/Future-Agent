import { chromium } from 'playwright'
const url = process.argv[2]
const browser = await chromium.launch({ headless: true })
const ctx = await browser.newContext({
  userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
  locale: 'en-US', viewport: { width: 1280, height: 900 },
})
const page = await ctx.newPage()
await page.goto(url, { waitUntil: 'load', timeout: 60000 })
await page.waitForTimeout(6000)
const probe = await page.evaluate(() => {
  const short = (el) => (el.innerText || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 60)
  const vis = (el) => el.offsetParent !== null
  return {
    ranges: Array.from(document.querySelectorAll('input[type="range"]')).map((el) => ({ min: el.min, max: el.max, value: el.value, vis: vis(el), label: el.getAttribute('aria-label') || el.id || '' })),
    selects: Array.from(document.querySelectorAll('select')).map((el) => ({ label: el.getAttribute('aria-label') || el.name || el.id, vis: vis(el), options: Array.from(el.options).map((o) => o.text.trim()).slice(0, 30) })),
    roles: Array.from(document.querySelectorAll('[role="combobox"],[role="listbox"],[role="slider"],[role="tab"],[role="radio"]')).map((el) => ({ role: el.getAttribute('role'), text: short(el), label: el.getAttribute('aria-label') || '', vis: vis(el) })).filter((x) => x.vis).slice(0, 25),
    buttons: Array.from(document.querySelectorAll('button')).filter(vis).map(short).filter((t) => t && t.length < 40).slice(0, 40),
    around: (() => { const t = document.body.innerText; const i = t.search(/tasks/i); return i < 0 ? t.slice(0, 800) : t.slice(Math.max(0, i - 300), i + 700) })(),
  }
})
console.log(JSON.stringify(probe, null, 1))
await browser.close()
