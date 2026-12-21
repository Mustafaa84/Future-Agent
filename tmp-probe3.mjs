import { chromium } from 'playwright'
const browser = await chromium.launch({ args: ['--disable-blink-features=AutomationControlled', '--no-sandbox'] })
const ctx = await browser.newContext({
  userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
  locale: 'en-US', viewport: { width: 1280, height: 900 },
})
const click = (page, pattern) => page.evaluate((p) => {
  const rx = new RegExp(p, 'i')
  const nodes = Array.from(document.querySelectorAll('button, a, [role="tab"], [role="button"], label, li, div, span'))
  const hit = nodes.find((el) => { const t = (el.innerText || el.textContent || '').trim(); return t && t.length < 40 && rx.test(t) && el.offsetParent !== null })
  if (!hit) return false
  hit.click(); return true
}, pattern)

const p1 = await ctx.newPage()
await p1.goto('https://zapier.com/pricing', { waitUntil: 'load', timeout: 60000 })
await p1.waitForTimeout(5000)
console.log('pay monthly clicked:', await click(p1, '^pay monthly$'))
await p1.waitForTimeout(2500)
const setTier = (page, v) => page.evaluate((v) => {
  const parse = (t) => { const m = String(t||'').match(/([\d.]+)\s*([KkMm])?/); if (!m) return null; let n = parseFloat(m[1]); const u=(m[2]||'').toLowerCase(); if(u==='k')n*=1e3; if(u==='m')n*=1e6; return Math.round(n) }
  for (const sel of Array.from(document.querySelectorAll('select'))) {
    const opt = Array.from(sel.options).find((o) => parse(o.text) === v && /task/i.test(o.text))
    if (opt) { sel.value = opt.value; sel.dispatchEvent(new Event('input',{bubbles:true})); sel.dispatchEvent(new Event('change',{bubbles:true})); return opt.text.trim() }
  }
  return null
}, v)
console.log('tier 750:', await setTier(p1, 750))
await p1.waitForTimeout(2500)
console.log('--- zapier monthly 750 ---')
console.log(await p1.evaluate(() => { const t=document.body.innerText; const i=t.search(/Professional/i); return t.slice(i, i+320).replace(/\n{2,}/g,'\n') }))

const p2 = await ctx.newPage()
await p2.goto('https://grok.com/pricing', { waitUntil: 'load', timeout: 60000 })
await p2.waitForTimeout(5000)
console.log('teams tab clicked:', await click(p2, '^teams$'))
await p2.waitForTimeout(2000)
console.log('--- grok ---')
console.log(await p2.evaluate(() => { const t=document.body.innerText; const i=t.search(/Teams/i); return t.slice(Math.max(0,i-200), i+700).replace(/\n{2,}/g,'\n') }))
await browser.close()
