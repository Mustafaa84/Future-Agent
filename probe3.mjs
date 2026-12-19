import { chromium } from 'playwright'
const b = await chromium.launch()
const p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 })
await p.goto('https://futureagent.net/?cb=' + Date.now(), { waitUntil: 'domcontentloaded', timeout: 45000 })
await p.waitForTimeout(2500)
const out = await p.evaluate(() => {
  const card = Array.from(document.querySelectorAll('div')).find(d => d.className.includes('rounded-[2.5rem]'))
  const r = card.getBoundingClientRect()
  window.scrollBy(0, r.bottom - 600)
  return true
})
await p.waitForTimeout(1200)
const res = await p.evaluate(() => {
  const card = Array.from(document.querySelectorAll('div')).find(d => d.className.includes('rounded-[2.5rem]'))
  const r = card.getBoundingClientRect()
  const pts = []
  for (const dx of [-60, 0, 40, 80, 120]) {
    for (const dy of [8, 24, 40]) {
      const x = Math.round(r.left + r.width / 2 + dx), y = Math.round(r.bottom + dy)
      const el = document.elementFromPoint(x, y)
      const chain = []
      let e = el
      for (let i = 0; i < 3 && e; i++) { chain.push(e.tagName + '|' + (e.className || '').toString().slice(0, 90)); e = e.parentElement }
      pts.push({ dx, dy, chain })
    }
  }
  return { cardBottomViewport: Math.round(r.bottom), pts }
})
console.log(JSON.stringify(res, null, 1).slice(0, 6000))
await p.screenshot({ path: '/downloads/home390-cardbottom.png' })
await b.close()
