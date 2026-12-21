import { chromium } from 'playwright'
const browser = await chromium.launch({ args: ['--disable-blink-features=AutomationControlled', '--no-sandbox'] })
const ctx = await browser.newContext({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36', locale: 'en-US', viewport: { width: 1280, height: 900 } })
const page = await ctx.newPage()
await page.goto('https://bolt.new/pricing', { waitUntil: 'load', timeout: 45000 })
await page.waitForTimeout(5000)
const pro = () => page.evaluate(() => { const t = document.body.innerText; const i = t.indexOf('Pro\n'); return t.slice(Math.max(0, i), i + 120).replace(/\n/g, ' | ') })
console.log('default:', await pro())
const clickToggle = (label) => page.evaluate((l) => {
  const els = Array.from(document.querySelectorAll('button, [role="tab"], label, div, span'))
    .filter((e) => new RegExp('^' + l + '$', 'i').test((e.innerText || '').trim()))
    .sort((a, b) => (a.innerText || '').trim().length - (b.innerText || '').trim().length)
  if (els[0]) { els[0].click(); return els[0].tagName }
  return null
}, label)
console.log('clicked MONTHLY:', await clickToggle('MONTHLY'))
await page.waitForTimeout(2500)
console.log('after monthly:', await pro())
console.log('clicked YEARLY:', await clickToggle('YEARLY'))
await page.waitForTimeout(2500)
console.log('after yearly:', await pro())
await browser.close()
