import { chromium } from 'playwright'
const browser = await chromium.launch({ args: ['--disable-blink-features=AutomationControlled', '--no-sandbox'] })
const ctx = await browser.newContext({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36', locale: 'en-US', viewport: { width: 1280, height: 900 } })
for (const url of ['https://lovable.dev/pricing', 'https://docs.lovable.dev/features/credits']) {
  const page = await ctx.newPage()
  const r = await page.goto(url, { waitUntil: 'load', timeout: 45000 }).catch((e) => null)
  await page.waitForTimeout(5000)
  const t = await page.evaluate(() => document.body.innerText).catch(() => '')
  console.log('==', url, 'status', r && r.status(), 'chars', t.length)
  const needles = ['$25', '100 subscription credits', '5 build credits', '20 cloud', '4 AI', '1 connector', '10 simulator']
  console.log(needles.map((n) => `${n}:${t.includes(n) ? 'Y' : 'n'}`).join(' '))
  console.log(t.slice(0, 400).replace(/\n{2,}/g, '\n'))
  await page.close()
}
await browser.close()
