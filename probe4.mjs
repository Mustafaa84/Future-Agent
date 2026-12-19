import { chromium } from 'playwright'
const b = await chromium.launch()
const p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3 })
await p.goto('https://futureagent.net/?cb=' + Date.now(), { waitUntil: 'domcontentloaded', timeout: 45000 })
await p.waitForTimeout(2500)
const res = await p.evaluate(() => {
  const cards = Array.from(document.querySelectorAll('div')).filter(d => (d.className || '').toString().includes('rounded-[2.5rem]'))
  const info = cards.map((card, i) => {
    const r = card.getBoundingClientRect()
    const cs = getComputedStyle(card)
    return { i, cls: card.className.toString().slice(0, 120), rect: { t: Math.round(r.top), b: Math.round(r.bottom), l: Math.round(r.left), w: Math.round(r.width), h: Math.round(r.height) }, overflow: cs.overflow, position: cs.position }
  })
  // the escaping inner panel
  const card = cards[0]
  const panel = card?.querySelector('.aspect-square')
  const pr = panel?.getBoundingClientRect()
  const pcs = panel ? getComputedStyle(panel) : null
  const inner = card?.querySelector('.absolute.inset-4')
  const ir = inner?.getBoundingClientRect()
  const parentOfPanel = panel?.parentElement
  const ppr = parentOfPanel?.getBoundingClientRect()
  return { cards: info, panel: pr && { t: Math.round(pr.top), b: Math.round(pr.bottom), w: Math.round(pr.width), h: Math.round(pr.height) }, panelCls: panel?.className, panelDisplay: pcs?.display, panelAspect: pcs?.aspectRatio, parentOfPanel: parentOfPanel?.className?.toString().slice(0,120), parentRect: ppr && { t: Math.round(ppr.top), b: Math.round(ppr.bottom), w: Math.round(ppr.width), h: Math.round(ppr.height) }, inner: ir && { t: Math.round(ir.top), b: Math.round(ir.bottom), w: Math.round(ir.width), h: Math.round(ir.height), l: Math.round(ir.left) } }
})
console.log(JSON.stringify(res, null, 1))
// zoomed screenshot of the card bottom area
const card = p.locator('div.group.relative.overflow-hidden').first()
await card.scrollIntoViewIfNeeded()
const bb = await card.boundingBox()
await p.screenshot({ path: '/downloads/home390-zoom.png', clip: { x: bb.x, y: bb.y + bb.height - 120, width: bb.width, height: 200 } })
await b.close()
