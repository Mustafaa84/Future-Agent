import { chromium } from 'playwright'
const url = process.argv[2]
const b = await chromium.launch({ args: ['--no-sandbox'] })
const p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 })
await p.goto(url, { waitUntil: 'domcontentloaded', timeout: 40000 })
await p.waitForTimeout(2500)
const info = await p.evaluate(() => {
  const docW = document.documentElement.scrollWidth
  const winW = window.innerWidth
  const offenders = []
  document.querySelectorAll('*').forEach((el) => {
    const r = el.getBoundingClientRect()
    if (r.width > winW + 1 || r.right > winW + 1) {
      const text = (el.textContent || '').trim().slice(0, 60)
      if (r.width > winW + 1) offenders.push({ tag: el.tagName, cls: (el.className || '').toString().slice(0, 60), w: Math.round(r.width), right: Math.round(r.right), text })
    }
  })
  offenders.sort((a, b) => b.w - a.w)
  return { docW, winW, count: offenders.length, top: offenders.slice(0, 8) }
})
console.log(JSON.stringify(info, null, 1))
await b.close()
