import { chromium } from 'playwright'
const b = await chromium.launch()
for (const w of [390, 768, 1280]) {
  const p = await b.newPage({ viewport: { width: w, height: 900 }, deviceScaleFactor: 1 })
  await p.goto('https://futureagent.net/?cb=' + Date.now(), { waitUntil: 'domcontentloaded', timeout: 45000 })
  await p.waitForTimeout(2000)
  const before = await p.evaluate(() => {
    const card = Array.from(document.querySelectorAll('div')).find(d => (d.className||'').toString().includes('rounded-[2.5rem]'))
    const r = card.getBoundingClientRect()
    const panel = card.querySelector('.aspect-square')?.getBoundingClientRect()
    const inner = card.querySelector('.absolute.inset-4')?.getBoundingClientRect()
    return { cardH: Math.round(r.height), panelW: Math.round(panel?.width||0), innerBottom: Math.round(inner?.bottom||0), cardBottom: Math.round(r.bottom) }
  })
  await p.addStyleTag({ content: '.aspect-square{width:100%!important}' })
  await p.waitForTimeout(400)
  const after = await p.evaluate(() => {
    const card = Array.from(document.querySelectorAll('div')).find(d => (d.className||'').toString().includes('rounded-[2.5rem]'))
    const r = card.getBoundingClientRect()
    const panel = card.querySelector('.aspect-square')?.getBoundingClientRect()
    const inner = card.querySelector('.absolute.inset-4')?.getBoundingClientRect()
    return { cardH: Math.round(r.height), panelW: Math.round(panel?.width||0), innerBottom: Math.round(inner?.bottom||0), cardBottom: Math.round(r.bottom) }
  })
  console.log(w, 'before', JSON.stringify(before), 'after', JSON.stringify(after))
  await p.close()
}
await b.close()
