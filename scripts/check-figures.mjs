#!/usr/bin/env node
import { readFileSync, existsSync, readdirSync } from 'node:fs'
/**
 * Every dollar value drawn in an article chart must still be backed by the
 * article that shows it, or by a dated vendor read.
 *
 * The charts in public/figures are static SVGs: nothing recomputes them when a
 * post body or a vendor page changes, so a price can drift out of a chart and
 * the chart keeps looking authoritative.
 *
 * This guard reads no database on purpose. Its sources are files in the repo:
 *
 *   data/article-facts.json      the ledger: the sentences that carry each
 *                                article's numbers, with the URL and read date.
 *                                Guarded in turn by check-article-facts.mjs.
 *   public/figures/sources/*.json  dated vendor reads for a chart whose values
 *                                came from a vendor page rather than the prose.
 *
 * Rules, each a build failure:
 *
 *   1. A chart that is not declared here fails. An undeclared chart is an
 *      unchecked chart, which is how a typed-in price reaches a page.
 *   2. A chart drawn for an article with no ledger entry fails.
 *   3. A money value in a chart that no ledger sentence backs fails.
 *   4. A `vendor` chart must also match its dated vendor record.
 *   5. A `computed` chart (ratios) must be a division of two numbers the ledger
 *      backs, so the reader can redo the arithmetic.
 *
 * Usage: node scripts/check-figures.mjs [--ledger path]
 */

const LEDGER = (() => {
  const i = process.argv.indexOf('--ledger')
  return new URL(i > -1 ? process.argv[i + 1] : '../data/article-facts.json', import.meta.url)
})()
const FIG = new URL('../public/figures/', import.meta.url)

const CHARTS = [
  { slug: 'what-is-grok-build', file: 'grok-build-plan-prices-per-month.svg', from: 'body' },
  { slug: 'what-is-grok-build', file: 'grok-build-plan-picker-by-user-type.svg', from: 'body' },
  { slug: 'what-is-grok-build', file: 'grok-build-cursor-to-grok-build-timeline.svg', from: 'diagram' },
  { slug: 'best-ai-chatbot-small-business', file: 'chatbot-cost-300.svg', from: 'body' },
  { slug: 'best-ai-chatbot-small-business', file: 'chatbot-cost-1500.svg', from: 'body' },
  { slug: 'best-ai-chatbot-small-business', file: 'chatbot-cost-per-conversation.svg', from: 'computed' },
  { slug: 'best-ai-automation-tools-small-business', file: 'hub-jobs-cost.svg', from: 'body' },
  { slug: 'zapier-alternatives-small-business', file: 'cost-2500-runs.svg', from: 'body' },
  { slug: 'zapier-alternatives-small-business', file: 'zapier-ladder.svg', from: 'vendor' },
  { slug: 'zapier-alternatives-small-business', file: 'billing-units.svg', from: 'diagram' },
  { slug: 'zapier-alternatives-small-business', file: 'app-counts.svg', from: 'diagram' },
  { slug: 'make-com-vs-zapier', file: 'make-zapier-three-workloads.svg', from: 'body' },
  { slug: 'make-com-vs-zapier', file: 'make-zapier-make-ladder.svg', from: 'body' },
  { slug: 'n8n-vs-zapier', file: 'n8n-zapier-three-workloads.svg', from: 'body' },
  { slug: 'n8n-vs-zapier', file: 'n8n-zapier-zapier-ladder.svg', from: 'body' },
  { slug: 'the-complete-guide-to-ai-assisted-coding-tools-techniques-best-practices', file: 'ai-coding-prompt-anatomy.svg', from: 'diagram' },
  { slug: 'the-complete-guide-to-ai-assisted-coding-tools-techniques-best-practices', file: 'ai-coding-task-breakdown.svg', from: 'diagram' },
  { slug: 'the-complete-guide-to-ai-assisted-coding-tools-techniques-best-practices', file: 'ai-coding-agentic-vs-judgment.svg', from: 'diagram' },
  { slug: 'how-to-use-n8n-to-automate-basic-daily-tasks', file: 'n8n-first-workflow-flow.svg', from: 'diagram' },
  { slug: 'how-to-use-n8n-to-automate-basic-daily-tasks', file: 'n8n-five-automations.svg', from: 'diagram' },
  { slug: 'how-to-use-n8n-to-automate-basic-daily-tasks', file: 'n8n-beginner-month.svg', from: 'body' },
  { slug: 'how-to-build-professional-automation-with-n8n', file: 'n8n-lead-capture-workflow.svg', from: 'diagram' },
  { slug: 'fireflies-ai-review', file: 'fireflies-plan-tiers.svg', from: 'body' },
  { slug: 'fireflies-ai-review', file: 'fireflies-annual-vs-monthly.svg', from: 'body' },
  { slug: 'fireflies-ai-review', file: 'fireflies-storage-maths.svg', from: 'body' },
  { slug: 'kit-review', file: 'kit-plans.svg', from: 'body' },
  { slug: 'kit-review', file: 'kit-paid-jump.svg', from: 'body' },
  { slug: 'kit-review', file: 'kit-vs-mailchimp-free.svg', from: 'body' },
  { slug: 'se-ranking-pricing', file: 'se-ranking-keyword-pool.svg', from: 'body' },
  { slug: 'se-ranking-pricing', file: 'se-ranking-seat-maths.svg', from: 'body' },
  { slug: 'se-ranking-pricing', file: 'se-ranking-capacity-ladder.svg', from: 'body' },
  { slug: 'murf-review', file: 'murf-hours-a-year.svg', from: 'body' },
  { slug: 'murf-review', file: 'murf-team-cost.svg', from: 'body' },
  { slug: 'murf-review', file: 'murf-vs-elevenlabs-entry.svg', from: 'body' },
  { slug: 'elevenlabs-review', file: 'elevenlabs-credits-by-product.svg', from: 'computed' },
  { slug: 'elevenlabs-review', file: 'elevenlabs-minute-price-floor.svg', from: 'body' },
  { slug: 'elevenlabs-review', file: 'elevenlabs-vs-murf-entry.svg', from: 'body' },
  { slug: 'pabbly-connect-review', file: 'pabbly-10000-actions.svg', from: 'body' },
  { slug: 'pabbly-connect-review', file: 'pabbly-comparison-block.svg', from: 'body' },
  { slug: 'pabbly-connect-review', file: 'pabbly-lifetime-breakeven.svg', from: 'body' },
]

const money = (s) => [...new Set((s.match(/\$[0-9][0-9,]*(?:\.[0-9]+)?/g) || []))]
const toNum = (v) => Number(String(v).replace(/[$,]/g, ''))
const variants = (v) => {
  const n = toNum(v)
  const plain = Number.isInteger(n) ? String(n) : n.toFixed(2)
  return [plain, plain.replace(/\B(?=(\d{3})+(?!\d))/g, ','), n.toFixed(2)]
}
const states = (text, v) =>
  variants(v).some((f) => new RegExp(`(?<![\\d.])${f.replace('.', '\\.')}(?![\\d])`).test(text))
const numbersIn = (text) => {
  const out = []
  for (const m of text.matchAll(/(?<![\d.,])(\d[\d,]*(?:\.\d+)?)(?![\d])/g)) out.push(toNum(m[1]))
  return out
}

const ledger = JSON.parse(readFileSync(LEDGER, 'utf8')).articles
let failures = 0

// 1. Every chart on disk is accounted for.
const declared = new Set(CHARTS.map((c) => c.file))
for (const file of readdirSync(FIG).filter((f) => f.endsWith('.svg'))) {
  if (declared.has(file)) continue
  console.log(`UNDECLARED     ${file}  add it to CHARTS in scripts/check-figures.mjs`)
  failures++
}

for (const chart of CHARTS) {
  const path = new URL(chart.file, FIG)
  if (!existsSync(path)) {
    console.log(`MISSING FILE   ${chart.file}`)
    failures++
    continue
  }
  // A figure is designed at its full width and the page scrolls it on a narrow
  // screen. A figure drawn narrow enough to "fit" a phone shrinks its own labels
  // to about 8px, which reads as a defect, so anything under 700px fails here.
  const svgSource = readFileSync(path, 'utf8')
  const declaredWidth = Number((/width="(\d+)"/.exec(svgSource) || [])[1] || 0)
  if (declaredWidth && declaredWidth < 700) {
    console.log(`TOO NARROW     ${chart.file}  ${declaredWidth}px wide; design it at 700px or more and let the page scroll it`)
    failures++
    continue
  }

  const values = money(readFileSync(path, 'utf8'))
  if (chart.from === 'diagram' || values.length === 0) {
    console.log(`ok (no money)  ${chart.file}`)
    continue
  }

  const entry = ledger[chart.slug]
  if (!entry || !Array.isArray(entry.claims)) {
    console.log(`NO LEDGER      ${chart.file}  ${chart.slug} is not in data/article-facts.json`)
    failures++
    continue
  }
  const claimsText = entry.claims.map((c) => c.find || '').join(' | ')
  const problems = []

  if (chart.from === 'computed') {
    const nums = numbersIn(claimsText)
    for (const v of values) {
      const target = toNum(v)
      let found = states(claimsText, v)
      if (!found) {
        outer: for (const a of nums) {
          for (const b of nums) {
            if (b > 0 && Math.abs(a / b - target) <= 0.0051) { found = true; break outer }
          }
        }
      }
      if (!found) problems.push(`${v} is neither stated in the ledger nor a division of two numbers it backs`)
    }
  } else {
    for (const v of values) if (!states(claimsText, v)) problems.push(`${v} has no sentence in the ledger backing it`)
    if (chart.from === 'vendor') {
      const snap = new URL(`sources/${chart.file.replace(/\.svg$/, '.json')}`, FIG)
      if (!existsSync(snap)) {
        problems.push(`no vendor record at public/figures/sources/${chart.file.replace(/\.svg$/, '.json')}`)
      } else {
        const flat = JSON.stringify(JSON.parse(readFileSync(snap, 'utf8')))
        for (const v of values) if (!states(flat, v)) problems.push(`${v} is not in the vendor record`)
      }
    }
  }

  if (problems.length) {
    console.log(`FAIL           ${chart.file}`)
    for (const p of problems) console.log(`               ${p}`)
    failures++
  } else {
    console.log(`ok             ${chart.file}  ${values.join(' ')}`)
  }
}

console.log(
  failures
    ? `\n${failures} problem(s). A number that lives only in a picture is unverifiable and goes stale silently.`
    : '\nEvery chart matches the ledger that backs it.'
)
process.exit(failures ? 1 : 0)
