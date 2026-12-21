import { chromium } from 'playwright'
const browser = await chromium.launch({ args: ['--disable-blink-features=AutomationControlled', '--no-sandbox'] })
const ctx = await browser.newContext({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36', locale: 'en-US', viewport: { width: 1280, height: 900 } })
const page = await ctx.newPage()
await page.goto('https://zapier.com/pricing', { waitUntil: 'load', timeout: 60000 })
await page.waitForTimeout(5000)
console.log(JSON.stringify(await page.evaluate(() => {
  const out = []
  for (const el of Array.from(document.querySelectorAll('*'))) {
    const t = (el.innerText || '').trim()
    if (!/^pay (monthly|yearly)$/i.test(t) || el.children.length > 2) continue
    const chain = []
    let n = el
    for (let i = 0; i < 4 && n; i++, n = n.parentElement) chain.push(n.tagName + (n.getAttribute('role') ? '[' + n.getAttribute('role') + ']' : '') + (n.className && typeof n.className === 'string' ? '.' + n.className.split(' ')[0] : ''))
    out.push({ text: t, tag: el.tagName, chain, radios: el.closest('label') ? 'in-label' : 'no-label' })
  }
  return { controls: out.slice(0, 6), radios: Array.from(document.querySelectorAll('input[type="radio"]')).map((r) => ({ name: r.name, value: r.value, checked: r.checked, label: r.closest('label')?.innerText?.trim()?.slice(0, 30) })) }
}), null, 1))
await browser.close()
