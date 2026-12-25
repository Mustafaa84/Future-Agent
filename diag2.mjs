import { chromium } from 'playwright'
const url = process.argv[2]
const b = await chromium.launch({ args: ['--no-sandbox'] })
const p = await b.newPage({ viewport: { width: 390, height: 844 } })
await p.goto(url, { waitUntil: 'domcontentloaded', timeout: 40000 })
await p.waitForTimeout(2500)
const info = await p.evaluate(() => {
  const winW = window.innerWidth
  const rows = []
  document.querySelectorAll('*').forEach((el) => {
    const r = el.getBoundingClientRect()
    if (r.right > winW + 0.5 && r.width > 0) {
      rows.push({
        tag: el.tagName,
        cls: (el.className || '').toString().slice(0, 70),
        w: Math.round(r.width), right: Math.round(r.right),
        scrollW: el.scrollWidth, clientW: el.clientWidth,
        overflowX: getComputedStyle(el).overflowX,
        text: (el.textContent || '').trim().slice(0, 50),
      })
    }
  })
  return { winW, docW: document.documentElement.scrollWidth, bodyScrollW: document.body.scrollWidth, rows: rows.slice(0, 12) }
})
console.log(JSON.stringify(info, null, 1))
await b.close()
