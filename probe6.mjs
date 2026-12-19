import { chromium } from 'playwright'
const b = await chromium.launch()
const p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 })
await p.goto('https://futureagent.net/?cb=' + Date.now(), { waitUntil: 'domcontentloaded', timeout: 45000 })
await p.waitForTimeout(2000)
await p.addStyleTag({ content: '.group.relative.overflow-hidden .flex-1.relative{width:100%!important}' })
await p.waitForTimeout(500)
const m = await p.evaluate(() => {
  const card = Array.from(document.querySelectorAll('div')).find(d => (d.className||'').toString().includes('rounded-[2.5rem]'))
  const r = card.getBoundingClientRect()
  const panel = card.querySelector('.aspect-square')?.getBoundingClientRect()
  const inner = card.querySelector('.absolute.inset-4')?.getBoundingClientRect()
  return { cardH: Math.round(r.height), panelW: Math.round(panel?.width||0), panelH: Math.round(panel?.height||0), innerBottom: Math.round(inner?.bottom||0), cardBottom: Math.round(r.bottom) }
})
console.log(JSON.stringify(m))
await p.evaluate(() => { const c = Array.from(document.querySelectorAll('div')).find(d => (d.className||'').toString().includes('rounded-[2.5rem]')); c.scrollIntoView() })
await p.waitForTimeout(600)
await p.screenshot({ path: '/downloads/home390-sized.png' })
await b.close()
