import { chromium } from 'playwright'
const b = await chromium.launch()
const p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 })
await p.goto('https://futureagent.net/?cb=' + Date.now(), { waitUntil: 'domcontentloaded', timeout: 45000 })
await p.waitForTimeout(3000)
const res = await p.evaluate(() => {
  const card = Array.from(document.querySelectorAll('div')).find(d => d.className.includes('rounded-[2.5rem]'))
  const r = card.getBoundingClientRect()
  const pts = []
  for (const dx of [-60, 0, 40, 80, 120]) {
    for (const dy of [6, 20, 40]) {
      const x = Math.round(r.left + r.width / 2 + dx), y = Math.round(r.bottom + dy)
      const el = document.elementFromPoint(x, y)
      if (!el) { pts.push({ dx, dy, el: 'none' }); continue }
      const chain = []
      let e = el
      for (let i = 0; i < 3 && e; i++) { chain.push(e.tagName + '|' + (e.className || '').toString().slice(0, 80)); e = e.parentElement }
      pts.push({ dx, dy, chain })
    }
  }
  const panel = card.querySelector('.aspect-square')
  const pr = panel ? panel.getBoundingClientRect() : null
  const inner = card.querySelector('.absolute.inset-4')
  const ir = inner ? inner.getBoundingClientRect() : null
  return {
    card: { t: Math.round(r.top), b: Math.round(r.bottom), h: Math.round(r.height), l: Math.round(r.left), w: Math.round(r.width) },
    panel: pr && { t: Math.round(pr.top), b: Math.round(pr.bottom), w: Math.round(pr.width), h: Math.round(pr.height) },
    inner: ir && { t: Math.round(ir.top), b: Math.round(ir.bottom), w: Math.round(ir.width), h: Math.round(ir.height), l: Math.round(ir.left) },
    pts,
  }
})
console.log(JSON.stringify(res, null, 1).slice(0, 6000))
await b.close()
