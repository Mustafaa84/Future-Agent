import { chromium } from 'playwright'
const browser = await chromium.launch({ args: ['--disable-blink-features=AutomationControlled', '--no-sandbox'] })
const ctx = await browser.newContext({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36', locale: 'en-US', viewport: { width: 1280, height: 900 } })
for (const url of ['https://bolt.new/pricing', 'https://replit.com/pricing']) {
  const page = await ctx.newPage()
  const r = await page.goto(url, { waitUntil: 'load', timeout: 45000 }).catch(() => null)
  await page.waitForTimeout(4000)
  const t = await page.evaluate(() => document.body.innerText)
  console.log('==', url, 'status', r && r.status(), 'chars', t.length)
  const needles = ['$25', '10M', '10 million', '1M', '300K', '300,000', '$30', '$20', '$18', '30 hours', '60 projects', '$100', '$90', '15 collaborator', '28-day', '28 day', '$215', '$2,000', 'annual', 'Monthly']
  console.log(needles.map((n) => `${n}:${t.includes(n) ? 'Y' : 'n'}`).join(' '))
  const i = t.search(/\$\d/)
  console.log('--- excerpt ---')
  console.log(t.slice(Math.max(0, i - 200), i + 800).replace(/\n{2,}/g, '\n'))
  await page.close()
}
await browser.close()
