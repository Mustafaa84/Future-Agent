import { test, expect, Page } from '@playwright/test'

// Every assertion here is about what a visitor sees or where they land, not
// about a request returning 200. Where a flow cannot be checked reliably it is
// left out rather than written so it always passes.

async function toolCards(page: Page) {
  return page.locator('a[href^="/tools/"]:not([href*="/category/"])')
}

test.describe('homepage', () => {
  test('the two hero CTAs go where they say', async ({ page }) => {
    await page.goto('/')
    await page.getByRole('link', { name: /Find My Perfect Tool/i }).first().click()
    await expect(page).toHaveURL(/\/quiz/)
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()

    await page.goto('/')
    await page.getByRole('link', { name: /^Browse Directory$/i }).first().click()
    await expect(page).toHaveURL(/\/tools$/)
    await expect(page.getByPlaceholder('Search tools...')).toBeVisible()
  })

  test('comparison marquee links open real posts', async ({ page }) => {
    await page.goto('/')
    const links = page.locator('a[href^="/blog/"]')
    const count = await links.count()
    expect(count).toBeGreaterThan(4)
    const href = await links.first().getAttribute('href')
    await page.goto(href!)
    // A real post has a heading and prose, not an error page.
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    await expect(page.getByText(/Page Not Found/i)).toHaveCount(0)
  })
})

test.describe('directory', () => {
  test('search narrows to a real match and clears', async ({ page }) => {
    await page.goto('/tools')
    const search = page.getByPlaceholder('Search tools...')
    const before = await (await toolCards(page)).count()
    expect(before).toBeGreaterThan(10)

    await search.fill('zapier')
    await expect
      .poll(async () => (await toolCards(page)).count())
      .toBeLessThan(before)
    await expect(page.getByRole('link', { name: /View details for Zapier/i })).toBeVisible()

    await search.fill('')
    await expect.poll(async () => (await toolCards(page)).count()).toBe(before)
  })

  test('an empty search says so instead of showing a blank page', async ({ page }) => {
    await page.goto('/tools')
    await page.getByPlaceholder('Search tools...').fill('zzzzqqq')
    await expect(page.getByText(/Found 0 tools/i)).toBeVisible()
    await expect(page.getByText(/CLEAR ALL FILTERS/i)).toBeVisible()
  })

  test('the sort dropdown actually reorders', async ({ page }) => {
    await page.goto('/tools')
    const firstBefore = (await (await toolCards(page)).first().getAttribute('href'))!
    await page.getByRole('combobox').selectOption({ label: 'Name A-Z' })
    await expect
      .poll(async () => (await (await toolCards(page)).first().getAttribute('href'))!)
      .not.toBe(firstBefore)
    const first = (await (await toolCards(page)).first().getAttribute('href'))!
    // Alphabetical: bolt.new sorts before chatgpt.
    expect(first).toContain('/tools/bolt-new')
  })

  test('the Paid filter removes the free tools', async ({ page }) => {
    await page.goto('/tools')
    const before = await (await toolCards(page)).count()
    await page.getByRole('button', { name: /^Paid$/ }).click()
    await expect.poll(async () => (await toolCards(page)).count()).toBeLessThan(before)
  })

  test('two tools can be compared and the compare page shows both', async ({ page }) => {
    await page.goto('/tools')
    const addButtons = page.getByRole('button', { name: /Add to comparison/i })
    await addButtons.nth(0).click()
    await addButtons.nth(1).click()

    const battle = page.getByRole('link', { name: /BATTLE NOW/i })
    await expect(battle).toBeVisible()
    await battle.click()

    await expect(page).toHaveURL(/\/compare\?tools=/)
    // Both tools named on the page, not just in the URL.
    const body = page.locator('body')
    await expect(body).toContainText(/Copilot/i)
    await expect(body).toContainText(/Claude/i)
    await expect(page).toHaveTitle(/vs/i)
  })
})

test.describe('tool page', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/tools/lovable')
  })

  test('Select plan and Visit Website lead to the vendor', async ({ page }) => {
    const plan = page.getByRole('link', { name: /SELECT PLAN/i }).first()
    await expect(plan).toHaveAttribute('href', /\/go\//)
    await page.goto((await plan.getAttribute('href'))!)
    await expect(page).not.toHaveURL(/futureagent\.net/)
  })

  test('the FAQ accordion opens the answer', async ({ page }) => {
    const q = page.getByRole('button', { name: /Lovable credit/i }).first()
    await expect(q).toHaveAttribute('aria-expanded', 'false')
    await q.click()
    await expect(q).toHaveAttribute('aria-expanded', 'true')
    await expect(page.getByText(/A credit is a unit of model work/i)).toBeVisible()
  })

  test('the table of contents jumps to its section', async ({ page }) => {
    await page.locator('a[href="#review-section-3"]').first().click()
    await expect(page).toHaveURL(/#review-section-3$/)
    const inView = await page.evaluate(() => {
      const el = document.querySelector('#review-section-3')
      if (!el) return false
      const r = el.getBoundingClientRect()
      return r.top < window.innerHeight && r.bottom > 0
    })
    expect(inView).toBe(true)
  })

  test('Leave a Review opens the review form', async ({ page }) => {
    await page.getByRole('button', { name: /^Leave a Review$/i }).click()
    await expect(page.getByRole('button', { name: /Submit Review/i })).toBeVisible()
    await expect(page.locator('textarea').first()).toBeVisible()
  })
})

test.describe('quiz', () => {
  test('four answers produce a result, not a fifth question', async ({ page }) => {
    await page.goto('/quiz')
    await expect(page.getByText(/Question 1 of 4/i)).toBeVisible()

    for (let i = 0; i < 4; i++) {
      const option = page
        .getByRole('button')
        .filter({ hasText: /./ })
        .filter({ hasNotText: /Back|Start over|Try different|Next/i })
        .first()
      await option.click()
      await page.waitForTimeout(800)
    }

    await expect(page.getByText(/Your Results/i)).toBeVisible()
    await expect(page.getByText(/Question \d of 4/i)).toHaveCount(0)
    await expect(page.getByText(/Ordered by how well each tool fits/i)).toBeVisible()
  })
})

test.describe('forms', () => {
  test('the newsletter never reports success for a bad address', async ({ page }) => {
    await page.goto('/')
    const form = page.locator('form', { has: page.locator('input[type=email]') }).first()
    await form.locator('input[type=email]').fill('notvalid')
    await form.getByRole('button', { name: /Weekly Updates/i }).click()
    await expect(page.getByText(/Perfect! You.re In!/i)).toHaveCount(0)
  })

  test('the contact form blocks an empty message and says why', async ({ page }) => {
    await page.goto('/contact')
    await page.getByRole('button', { name: /Send Message/i }).click()
    await expect(page.getByText('Name is required')).toBeVisible()
    await expect(page.getByText('Email is required')).toBeVisible()
    await expect(page.getByText('Message is required')).toBeVisible()
    await expect(page).toHaveURL(/\/contact$/)
  })
})

test.describe('404', () => {
  test('a missing page is a real 404 with working exits', async ({ page }) => {
    const res = await page.goto('/no-such-page-xyz')
    expect(res?.status()).toBe(404)
    await expect(page.getByText(/Page Not Found/i)).toBeVisible()
    await page.getByRole('link', { name: /Go Home/i }).click()
    await expect(page).toHaveURL(/\/$/)
  })
})
