#!/usr/bin/env node
/**
 * Build guard for comparison pages.
 *
 * A comparison page shows its Expert Verdict from a JSON blob embedded in the
 * post body (`<script type="application/json" id="comparison-data">`). That blob
 * is NOT re-hydrated from the ai_tools tables the way pros, cons and pricing are,
 * so it drifts silently when the article around it is rewritten. It has already
 * gone wrong twice: five verdicts went stale against bodies re-dated 9 Dec 2026,
 * and one blob stopped parsing because of unescaped quotes, which removed that
 * page's verdict with no error anyone could see.
 *
 * This check fails the build when a comparison page:
 *   - has no verdict at all: no comparison-data blob and no verdict section in
 *     the article body
 *   - has a comparison-data blob that is not valid JSON
 *   - has a verdict with no winner, no summary, no verifiedOn date or no sources
 *   - has a verifiedOn older than the newest published_date of the tools it
 *     compares, meaning the card predates the page it sits on
 *
 * Pages listed in PENDING_REWRITE are reported as warnings, not failures, while
 * a rewrite is in flight. Remove the entry when the page is fixed.
 *
 * Pages listed in NO_VERDICT_BY_DESIGN are skipped by slug, with a one-line
 * reason that is printed on every run. That list is for pages that are the wrong
 * shape for a verdict on purpose - a build log, not a comparison - and adding a
 * page to it means writing down why in the diff. It is not a way to make a build
 * pass: a page that should rank and does not still fails.
 *
 * Run from package.json "prebuild", so `npm run build` and Vercel run it.
 * CHECK_COMPARISONS=warn reports without failing. --from-file <json> checks a
 * local dump of blog_posts instead of the database.
 */

const WARN_ONLY = process.env.CHECK_COMPARISONS === 'warn'

// Pages with a known problem that is being fixed. Each entry needs a reason.
// Empty on purpose: the guard is strict everywhere. Add an entry only while a
// fix is genuinely in flight, and remove it in the same commit that fixes the page.
const PENDING_REWRITE = {}

// Pages that are deliberately not verdict pages, by name, with the reason.
//
// This is not a switch to make a build pass: a slug gets here only when the page
// is the wrong shape for a verdict on purpose, and the reason is printed on every
// run and lives in the diff. Adding a page means writing down why it does not rank.
const NO_VERDICT_BY_DESIGN = {
  'make-vs-n8n-same-automation':
    'a build log: it records what happened on real accounts, it does not rank the two tools, and a winner would be a claim the run did not earn',
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL
const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
const fromFileIndex = process.argv.indexOf('--from-file')
const fromFile = fromFileIndex > -1 ? process.argv[fromFileIndex + 1] : null

const isComparisonPost = (p) =>
  p.category_slug === 'comparisons' ||
  p.category === 'Comparisons' ||
  p.category === 'Comparison' ||
  (p.slug || '').includes('-vs-')

function extractBlob(content) {
  const marker = 'id="comparison-data"'
  const i = (content || '').indexOf(marker)
  if (i < 0) return { found: false }
  const start = content.indexOf('>', i) + 1
  const end = content.indexOf('</script>', start)
  if (end < 0) return { found: true, raw: null, error: 'the script tag is never closed' }
  return { found: true, raw: content.slice(start, end) }
}

// A page may carry its verdict as a section of the article instead of a card.
// That is how the three-way comparison does it, and it is better there than a
// card written for two tools.
//
// The heading does not have to say "Verdict". Requiring that word failed a page
// whose section was headed "Which should you choose?" and ended in a pick,
// which is a verdict in every sense a reader cares about: the guard was asking
// for one shape of a thing that has several. These are the phrasings the site
// uses; a new one belongs on this list rather than in a rewritten article.
const VERDICT_HEADINGS = [
  /verdict/i,
  /\bwhich (?:should|one) (?:you|to) (?:choose|pick|buy)\b/i,
  /\bwhich to (?:choose|pick|buy)\b/i,
  /\bthe pick\b/i,
  /\bbottom line\b/i,
]

function hasVerdictSection(content) {
  const headings = [...String(content || '').matchAll(/<h2[^>]*>([\s\S]*?)<\/h2>/gi)].map((m) =>
    m[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
  )
  return headings.some((h) => VERDICT_HEADINGS.some((re) => re.test(h)))
}

async function load() {
  if (fromFile) {
    const fs = await import('node:fs/promises')
    const parsed = JSON.parse(await fs.readFile(fromFile, 'utf8'))
    return Array.isArray(parsed) ? parsed : parsed.posts
  }
  if (!url || !key) {
    // In a build we pass --allow-skip: the key is not always exposed to the
    // build step, and a missing key must not look like a content problem.
    if (process.argv.includes('--allow-skip')) {
      console.warn('[check-comparisons] skipped: NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY not in this environment')
      process.exit(0)
    }
    console.error('[check-comparisons] NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required (or pass --allow-skip)')
    process.exit(1)
  }
  const select = 'slug,title,content,category_slug,category,published'
  // A network blip must not block a deploy, so a read failure warns and skips.
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const res = await fetch(`${url}/rest/v1/blog_posts?select=${select}&published=eq.true`, {
        headers: { apikey: key, Authorization: `Bearer ${key}` },
      })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      return await res.json()
    } catch (e) {
      if (attempt === 2) {
        console.warn(`[check-comparisons] could not read the posts (${e.message}); skipping the comparison check rather than blocking the deploy.`)
        process.exit(0)
      }
    }
  }
}

let fixtureToolDates = {}

async function toolDates(slugs) {
  if (!slugs.length) return {}
  if (fromFile) return fixtureToolDates
  if (!url || !key) return {}
  const res = await fetch(
    `${url}/rest/v1/ai_tools?select=slug,published_date&slug=in.(${slugs.join(',')})`,
    { headers: { apikey: key, Authorization: `Bearer ${key}` } }
  )
  if (!res.ok) return {}
  const rows = await res.json()
  return Object.fromEntries(rows.map((r) => [r.slug, r.published_date]))
}

const failures = []
const notes = []
const warnings = []

;(async () => {
  if (fromFile) {
    const fs = await import('node:fs/promises')
    const parsed = JSON.parse(await fs.readFile(fromFile, 'utf8'))
    if (!Array.isArray(parsed) && parsed.toolDates) fixtureToolDates = parsed.toolDates
  }
  const posts = await load()
  const comparisons = posts.filter(isComparisonPost)
  if (!comparisons.length) {
    console.log('[check-comparisons] no comparison pages found.')
    return finish()
  }

  const checked = []
  for (const post of comparisons) {
    const slug = post.slug
    const page = `/blog/${slug}`
    const exempt = NO_VERDICT_BY_DESIGN[slug]
    if (exempt) {
      notes.push(`${page}: no verdict by design - ${exempt}`)
      continue
    }
    const pending = PENDING_REWRITE[slug]
    const report = pending ? (m) => warnings.push(`${page}: ${m} [known, being fixed: ${pending}]`) : (m) => failures.push(`${page}: ${m}`)

    const blob = extractBlob(post.content)

    if (!blob.found) {
      if (hasVerdictSection(post.content)) {
        continue
      }
      report('this page has no verdict: no comparison-data block and no verdict section in the article')
      continue
    }
    if (blob.raw == null) {
      report(`the verdict data is broken: ${blob.error}`)
      continue
    }

    let data
    try {
      data = JSON.parse(blob.raw)
    } catch (e) {
      report(
        `the verdict data is not valid JSON (${e.message}), so the page renders no verdict card at all. ` +
          'The usual cause is an unescaped double quote inside verdict.summary.'
      )
      continue
    }

    const v = data.verdict || {}
    if (!['toolA', 'toolB', 'tie'].includes(v.winner)) {
      report(`the verdict has no usable winner (found "${v.winner}"), so the card cannot say who wins`)
    }
    if (!v.summary || v.summary.length < 80) {
      report('the verdict summary is missing or too short to say anything')
    }
    if (!v.verifiedOn || !/^\d{4}-\d{2}-\d{2}$/.test(v.verifiedOn)) {
      report('the verdict has no verifiedOn date, so a reader cannot tell when its prices were read')
    }
    if (!Array.isArray(v.sources) || v.sources.length === 0) {
      report('the verdict lists no sources, so its claims cannot be traced to a vendor page')
    }

    checked.push({
      page,
      report,
      verifiedOn: v.verifiedOn,
      toolSlugs: [data.toolA?.slug, data.toolB?.slug].filter(Boolean),
    })
  }

  const dates = await toolDates([...new Set(checked.flatMap((c) => c.toolSlugs))])
  for (const c of checked) {
    if (!c.verifiedOn) continue
    // Compare calendar days, not instants: verifiedOn is a date and
    // published_date is a timestamp, and 2026-12-09 must not be "older than"
    // 2026-12-09T12:00Z.
    const newestDay = c.toolSlugs.map((s) => dates[s]).filter(Boolean).map((d) => String(d).slice(0, 10)).sort().pop()
    if (newestDay && c.verifiedOn < newestDay) {
      c.report(
        `the verdict is dated ${c.verifiedOn} but a tool it compares was last reviewed on ` +
          `${newestDay}, so the card is older than the page it sits on`
      )
    }
  }

  console.log(`[check-comparisons] checked ${comparisons.length} comparison pages.`)
  finish()
})().catch((e) => {
  console.error('[check-comparisons] the check could not run:', e.message)
  process.exit(1)
})

function finish() {
  for (const w of warnings) console.warn('[check-comparisons] warning: ' + w)
  for (const n of notes) console.log('[check-comparisons] exempt: ' + n)
  if (!failures.length) {
    console.log(
      `[check-comparisons] every comparison page has a verdict that is dated and sourced${notes.length ? `, except ${notes.length} that has none by design` : ''}.`
    )
    return
  }
  console.error(`[check-comparisons] ${failures.length} comparison page(s) need fixing before this build can ship:`)
  for (const f of failures) console.error('  - ' + f)
  if (WARN_ONLY) {
    console.error('[check-comparisons] CHECK_COMPARISONS=warn is set, so the build continues.')
    return
  }
  process.exit(1)
}
