import { chromium } from 'playwright'
const browser = await chromium.launch({ headless: true })
const ctx = await browser.newContext({
  userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
  locale: 'en-US', viewport: { width: 1280, height: 900 },
})
const page = await ctx.newPage()
await page.goto('https://zapier.com/pricing', { waitUntil: 'load', timeout: 60000 })
await page.waitForTimeout(5000)

const cardText = () => page.evaluate(() => {
  const t = document.body.innerText
  const i = t.search(/Professional/i)
  return i < 0 ? '(no Professional)' : t.slice(Math.max(0, i - 200), i + 600).replace(/\n{2,}/g, '\n')
})

// A: drive the hidden select
const a = await page.evaluate(() => {
  const sel = Array.from(document.querySelectorAll('select')).find((s) => Array.from(s.options).some((o) => /tasks \/mo/.test(o.text)))
  if (!sel) return 'no select'
  const opt = Array.from(sel.options).find((o) => /^2K tasks/.test(o.text.trim()))
  if (!opt) return 'no 2K option'
  sel.value = opt.value
  sel.dispatchEvent(new Event('input', { bubbles: true }))
  sel.dispatchEvent(new Event('change', { bubbles: true }))
  return 'set to ' + opt.text.trim()
})
await page.waitForTimeout(2500)
console.log('A', a)
console.log(await cardText())

// B: keyboard on the role=slider
const b = await page.evaluate(() => {
  const el = document.querySelector('[role="slider"]')
  if (!el) return 'no slider'
  el.focus()
  return { valuenow: el.getAttribute('aria-valuenow'), valuetext: el.getAttribute('aria-valuetext'), tag: el.tagName, cls: el.className.toString().slice(0, 60) }
})
console.log('B', JSON.stringify(b))
for (let i = 0; i < 4; i++) {
  await page.keyboard.press('ArrowRight')
  await page.waitForTimeout(700)
}
console.log('B after arrows', await page.evaluate(() => {
  const el = document.querySelector('[role="slider"]')
  return { valuenow: el?.getAttribute('aria-valuenow'), valuetext: el?.getAttribute('aria-valuetext') }
}))
console.log(await cardText())
await browser.close()
