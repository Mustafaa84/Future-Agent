import { chromium } from 'playwright'
const url = process.argv[2]
const b = await chromium.launch({ args: ['--no-sandbox'] })
const p = await b.newPage({ viewport: { width: 390, height: 844 } })
await p.goto(url, { waitUntil: 'domcontentloaded', timeout: 40000 })
await p.waitForTimeout(2500)
const info = await p.evaluate(() => {
  const winW = window.innerWidth
  const clipped = (el) => {
    let a = el.parentElement
    while (a && a !== document.documentElement) {
      const ox = getComputedStyle(a).overflowX
      if (ox === 'hidden' || ox === 'auto' || ox === 'scroll' || ox === 'clip') return true
      a = a.parentElement
    }
    return false
  }
  const rows = []
  document.querySelectorAll('*').forEach((el) => {
    const r = el.getBoundingClientRect()
    if (r.right > winW + 0.5 && r.width > 0 && !clipped(el)) {
      rows.push({ tag: el.tagName, cls: (el.className || '').toString().slice(0, 60), w: Math.round(r.width), right: Math.round(r.right), text: (el.textContent || '').trim().slice(0, 60) })
    }
  })
  const urlP = Array.from(document.querySelectorAll('p')).find((x) => /1021145227643680/.test(x.textContent || ''))
  const urlInfo = urlP ? { w: Math.round(urlP.getBoundingClientRect().width), scrollW: urlP.scrollWidth, clientW: urlP.clientWidth, overflowWrap: getComputedStyle(urlP).overflowWrap, wordBreak: getComputedStyle(urlP).wordBreak } : null
  return { winW, docW: document.documentElement.scrollWidth, unclipped: rows.slice(0, 10), urlInfo }
})
console.log(JSON.stringify(info, null, 1))
await b.close()
