import { chromium } from 'playwright'
const browser = await chromium.launch({ args: ['--disable-blink-features=AutomationControlled', '--no-sandbox'] })
const ctx = await browser.newContext({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36', locale: 'en-US', viewport: { width: 1280, height: 900 } })
// BOLT: default view, then monthly
const b = await ctx.newPage()
await b.goto('https://bolt.new/pricing', { waitUntil: 'load', timeout: 45000 })
await b.waitForTimeout(4000)
const card = async (p) => p.evaluate(() => {
  const t = document.body.innerText
  const grab = (name) => { const i = t.indexOf(name); return i < 0 ? null : t.slice(i, i + 90).replace(/\n/g, ' ') }
  return { free: grab('Free'), pro: grab('Pro'), teams: grab('Teams') }
})
console.log('BOLT default:', JSON.stringify(await card(b)))
await b.evaluate(() => {
  const el = Array.from(document.querySelectorAll('button, [role="tab"], label, div, span')).filter((e) => /^MONTHLY$/i.test((e.innerText || '').trim())).sort((x, y) => (x.innerText || '').length - (y.innerText || '').length)[0]
  if (el) el.click()
})
await b.waitForTimeout(2500)
console.log('BOLT monthly:', JSON.stringify(await card(b)))
// REPLIT
const r = await ctx.newPage()
await r.goto('https://replit.com/pricing', { waitUntil: 'load', timeout: 45000 })
await r.waitForTimeout(4000)
const t = await r.evaluate(() => document.body.innerText)
console.log('--- replit text ---')
console.log(t.slice(0, 2400).replace(/\n{2,}/g, '\n'))
await browser.close()
