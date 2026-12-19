import { chromium } from 'playwright'
const b = await chromium.launch()
const p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 })
await p.goto('https://futureagent.net/?cb=' + Date.now(), { waitUntil: 'domcontentloaded', timeout: 45000 })
await p.waitForTimeout(3000)
const info = await p.evaluate(() => {
  const card = Array.from(document.querySelectorAll('div')).find(d => d.className.includes('rounded-[2.5rem]'))
  if (!card) return 'no card'
  const r = card.getBoundingClientRect()
  const out = []
  document.querySelectorAll('*').forEach(el => {
    const cs = getComputedStyle(el)
    if (cs.position !== 'absolute' && cs.position !== 'fixed') return
    const b = el.getBoundingClientRect()
    if (b.height === 0 || b.width === 0) return
    if (b.top < r.bottom + 60 && b.bottom > r.bottom - 60) {
      out.push({ tag: el.tagName, cls: (el.className || '').toString().slice(0, 150), top: Math.round(b.top), bottom: Math.round(b.bottom), left: Math.round(b.left), w: Math.round(b.width), h: Math.round(b.height), z: cs.zIndex, parent: (el.parentElement?.className||'').toString().slice(0,90) })
    }
  })
  return { cardRect: { top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right) }, count: out.length, out }
})
console.log(JSON.stringify(info, null, 1).slice(0, 5000))
await p.screenshot({ path: '/downloads/home390-before.png' })
await b.close()
