#!/usr/bin/env node
/**
 * Model and plan claims: one ledger, checked against every page.
 *
 * Why this exists: /blog/chatgpt-vs-gemini said ChatGPT Plus includes GPT-6.3
 * Astra while four other pages said Plus gets 6.2 and Astra is the Pro model.
 * Both cannot be true, and nothing noticed: no guard knew what the vendor said
 * about a plan, because nobody had ever written it down. A model name is a fact
 * with a source and a date, and so is "Plus gets X".
 *
 * The ledger (data/model-claims.json) holds both: which models a vendor sells,
 * which plan each one reaches, and the plan-level numbers - read from the
 * vendor's own pages on the date in the file. This checks the site against it.
 *
 * What fails (exit 1):
 *   - a model string on a page that is not in the ledger: nobody verified it
 *   - a version a vendor no longer sells (Claude Sonnet 5 when the lineup is 5.5)
 *   - a model paired with a plan the vendor says it does not reach: "GPT-5.6 Sol
 *     Pro on Plus", "GPT-6.3 Astra on Free". This is the Astra class of error.
 *   - a plan-level context number that differs from the ledger, in a sentence
 *     that is about a plan. Sentences that name the API are skipped: an API
 *     context window is a different quantity and is allowed to differ.
 *
 * The plan pairing is deliberately narrow: a model counts as sold on a plan
 * only when the page puts the two together - "<model> on <Plan>", "<model> for
 * <Plan>", or "<Plan> includes <model>" - within a short span. A model listed
 * in a paragraph that also happens to name plans is not a claim.
 *
 * Exit codes, the same language as the other guards:
 *   0  every claim on the site is in the ledger and agrees with it
 *   1  a claim is unverified or contradicts the ledger
 *   2  nothing was checked: no database credentials
 *
 * Usage:
 *   node scripts/check-model-claims.mjs            # the database
 *   node scripts/check-model-claims.mjs --self-test # prove it fails on each class
 *   node scripts/check-model-claims.mjs --verbose
 */

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const here = dirname(fileURLToPath(import.meta.url))
const ledger = JSON.parse(readFileSync(join(here, '..', 'data', 'model-claims.json'), 'utf8'))
const VERBOSE = process.argv.includes('--verbose')
const SELF_TEST = process.argv.includes('--self-test')

const openaiModels = new Map(Object.keys(ledger.vendors.openai.models).map((k) => [k.toLowerCase(), k]))
const anthropicFamilies = ledger.vendors.anthropic.families
const googleFamilies = ledger.vendors.google.families
const planFacts = ledger.vendors.openai.plan_facts || {}

const norm = (s) => s.replace(/\s+/g, ' ').trim()

function tokens(text) {
  const m = text.match(/(\d+(?:[.,]\d+)?)\s*(K|k|M|m|million|thousand)?\b/)
  if (!m) return null
  let n = Number(m[1].replace(/,/g, ''))
  const unit = (m[2] || '').toLowerCase()
  if (unit === 'k' || unit === 'thousand') n *= 1e3
  if (unit === 'm' || unit === 'million') n *= 1e6
  return Math.round(n)
}

// The plan a page says a model is sold on, from the two shapes a page uses:
// "<model> on|for <Plan>" and "<Plan> includes|gets <model>".
function pairedPlans(text, start, end) {
  const after = text.slice(end, end + 45)
  const before = text.slice(Math.max(0, start - 45), start)
  const plans = new Set()
  const forward = after.match(/\b(?:on|for|at|in|with)\s+(?:the\s+)?(Free|Go|Plus|Pro)\b/i)
  if (forward) {
    // Nothing between the model and the plan but connective words. "GPT-6.3
    // Astra. Plans: 54K instant ... on Go" is a sentence about a context
    // number, not a claim that Astra is sold on Go.
    const between = after.slice(0, forward.index)
    if (!/\d/.test(between) && !/[.;:]/.test(between)) plans.add(forward[1])
  }
  const backward = before.match(/\b(Free|Go|Plus|Pro)\b[^.;]{0,30}?\b(?:gets|includes|has|reaches|comes with)\b/i)
  if (backward) plans.add(backward[1])
  return [...plans].map((p) => p[0].toUpperCase() + p.slice(1).toLowerCase())
}

function checkDocs(docs) {
  const problems = []
  const exempted = []
  const warnings = []
  let checkedModels = 0
  let checkedNumbers = 0
  let checkedPairs = 0

  for (const [page, raw] of docs) {
    const text = norm(raw)
    if (!text) continue

    // 1. model strings, and the plan each is paired with
    // Up to two tier words: "GPT-5.6 Sol Pro" is one model, not "Sol" plus a stray "Pro".
    const gpt = text.match(/\bGPT-?\s?\d(?:\.\d+)?(?:\s+(?:Thinking\s+Mini|Astra|Sol|Terra|Luna|Pro|Cyber)){0,2}/gi) || []
    for (const m of gpt) {
      const name = norm(m.replace(/GPT-?\s?/i, 'GPT-'))
      const key = openaiModels.get(name.toLowerCase())
      checkedModels += 1
      if (!key) {
        problems.push(`${page}: names "${name}", which is not in data/model-claims.json (${ledger.vendors.openai.source})`)
        continue
      }
      const entry = ledger.vendors.openai.models[key]
      const at = text.toLowerCase().indexOf(name.toLowerCase())
      for (const plan of pairedPlans(text, at, at + name.length)) {
        checkedPairs += 1
        if (entry.plans && !entry.plans.includes(plan)) {
          problems.push(`${page}: puts ${key} on ${plan}; ${ledger.vendors.openai.source} lists it on ${entry.plans.join(', ')} only (read ${ledger.read})`)
        }
      }
      if (!entry.plans) {
        warnings.push(`${page}: "${key}" has no plan row in the ledger, so no page claim about it can be checked`)
      }
    }

    // A recorded exemption: this page says this, because another vendor's page says
    // it, and here is that page and the day a person decided. It lapses the moment
    // the sentence it names is edited, so it can never cover a claim nobody looked
    // at. The backing page is re-read by the source ledger (its claim:* entry);
    // this guard compares pages to our record, and the ledger is what compares our
    // record to the vendor.
    const exemptions = (ledger.attributed_elsewhere || []).filter(
      (x) => x && x.page && x.says && x.sentence && x.source
    )
    const claude = text.match(/\bClaude\s+(Fable|Opus|Sonnet|Haiku)(?:\s+(\d+(?:\.\d+)?))?/gi) || []
    for (const m of claude) {
      const parts = norm(m).match(/Claude\s+(Fable|Opus|Sonnet|Haiku)(?:\s+(\d+(?:\.\d+)?))?/i)
      const family = `Claude ${parts[1][0].toUpperCase()}${parts[1].slice(1).toLowerCase()}`
      const version = parts[2]
      checkedModels += 1
      if (!version) continue // a bare family name is a category, not a version claim
      const allowed = anthropicFamilies[family] || []
      if (!allowed.includes(version)) {
        const say = `${family} ${version}`
        const exempt = exemptions.find((x) => page === x.page && x.says === say && text.includes(x.sentence))
        if (exempt) {
          exempted.push(`${page}: "${say}" is another vendor's listing, backed by ${exempt.source} (decided ${exempt.decided || 'undated'})`)
        } else {
          problems.push(`${page}: says "${say}"; ${ledger.vendors.anthropic.source} lists ${allowed.join(', ') || 'no version'} (read ${ledger.read})`)
        }
      }
    }

    const gemini = text.match(/\bGemini\s+(?:4\s+)?(Carbon|Neon|Helium)\b/gi) || []
    for (const m of gemini) {
      const name = norm(m)
      checkedModels += 1
      const tail = name.replace(/^Gemini\s+/i, '').replace(/^4\s+/i, '').toLowerCase()
      const allowed = Object.values(googleFamilies).flat().map((a) => a.replace(/^4\s+/i, '').toLowerCase())
      if (!allowed.includes(tail)) {
        problems.push(`${page}: says "${name}", which is not in the ledger (${ledger.vendors.google.source})`)
      }
    }

    // 2. plan-level context numbers, in sentences about a plan and not the API
    for (const sentence of text.split(/(?<=[.!?;])\s+|\s{2,}/)) {
      if (!/chatgpt|openai|\bGPT\b/i.test(sentence)) continue
      if (/\bAPI\b/.test(sentence)) continue
      const plans = [...new Set(sentence.match(/\b(Free|Go|Plus|Pro)\b/g) || [])]
      if (plans.length !== 1) continue
      const plan = plans[0]
      const fact = planFacts[plan]
      if (!fact) continue
      const kinds = ['instant', 'reasoning'].filter((k) => new RegExp(`\\b${k}\\b`, 'i').test(sentence))
      if (!kinds.length) continue
      for (const kind of kinds) {
        const expected = fact[kind]
        if (!expected || !/^\d/.test(expected)) continue // "Varies" and friends cannot be contradicted
        const want = tokens(expected)
        const near = new RegExp(`(\\d[\\d.,]*\\s*(?:K|M|million|thousand)?)(?:[^.;]{0,30}?)\\b${kind}\\b|\\b${kind}\\b[^.;]{0,40}?(\\d[\\d.,]*\\s*(?:K|M|million|thousand))`, 'i')
        const hit = sentence.match(near)
        if (!hit) continue
        const got = tokens(hit[1] || hit[2])
        if (got === null) continue
        checkedNumbers += 1
        if (got !== want) {
          problems.push(`${page}: ${plan} ${kind} context is ${got.toLocaleString('en-US')} tokens here; ${ledger.vendors.openai.source} says ${expected} (read ${ledger.read})`)
        }
      }
    }
  }

  return { problems: [...new Set(problems)], warnings: [...new Set(warnings)], exempted: [...new Set(exempted)], checkedModels, checkedNumbers, checkedPairs }
}

// ---- the self-test: each class of error, on a string no token match can pass
function selfTest() {
  const cases = [
    ['GPT-5.6 Sol Pro on Plus for agentic work.', true, 'a real model on a plan the ledger says it does not reach'],
    ['GPT-6.3 Astra is on the Free plan.', true, 'the Plus model sold to Free'],
    ['Pro includes GPT-5.6 Sol Pro.', false, 'the plan that does sell it'],
    ['GPT-6.3 Astra on Plus, with expanded usage on Pro.', false, 'Astra at Plus and Pro is what the vendor says'],
    ['Claude Sonnet 5 is the coding model.', true, 'a version the vendor no longer sells'],
    ['Claude Sonnet 5.6 is the coding model.', false, 'the current Sonnet'],
    ['Claude Sonnet 5.5 is the coding model.', true, 'the same stale version on a page with no exemption for that sentence'],
    ['Before that: ' + ((ledger.attributed_elsewhere || [])[0]?.sentence || 'nothing'), false, "a quote of another vendor's page, covered by a recorded exemption", '/blog/perplexity-ai-vs-chatgpt'],
    ["Perplexity lists Anthropic's Claude Sonnet 5.5.", true, 'the same page, but a sentence the exemption does not name'],
    ['GPT-7 Nova on Plus.', true, 'a model nobody verified'],
    ['ChatGPT Plus runs a 27,000-token instant context.', true, 'a plan context number the vendor does not publish'],
    ['ChatGPT Plus runs a 54,000-token instant context.', false, 'the number the pricing page prints for Plus'],
  ]
  let failures = 0
  for (const [text, shouldFail, why, page] of cases) {
    const res = checkDocs([[page || 'fixture', text]])
    const failed = res.problems.length > 0
    const ok = failed === shouldFail
    if (!ok) failures += 1
    console.log(`${ok ? 'ok  ' : 'BAD '} ${shouldFail ? 'fails' : 'passes'}: ${why}`)
    if (!ok) console.log(`      "${text}" -> ${res.problems.join(' | ') || 'no problem reported'}`)
  }
  console.log(failures === 0 ? '\nself-test PASS: every class of error is caught and the true statements are not' : `\nself-test FAIL: ${failures} case(s) wrong`)
  return failures === 0 ? 0 : 1
}

if (SELF_TEST) process.exit(selfTest())

// ---- the database ---------------------------------------------------------
const URL_BASE = process.env.NEXT_PUBLIC_SUPABASE_URL
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY
if (!URL_BASE || !KEY) {
  console.log('model-claims: NOT READ - NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are not set.')
  process.exit(2)
}

// Every vendor recorded here must have at least one entry in the source ledger
// citing its source page. A record nobody re-reads is how the site ends up green
// while a vendor moves: the numbers here are only worth having if the sweep is
// reading the page they came from.
{
  const ledgerEntries = JSON.parse(readFileSync(new URL('../data/source-ledger.json', import.meta.url), 'utf8')).entries || []
  const cited = new Set(ledgerEntries.map((e) => (e?.source?.url || '').replace(/\/+$/, '')))
  const orphans = Object.entries(ledger.vendors || {})
    .filter(([, v]) => v?.source)
    .filter(([, v]) => !cited.has(String(v.source).replace(/\/+$/, '')))
    .map(([name, v]) => `${name} (${v.source})`)
  if (orphans.length) {
    console.log(`model-claims: ${orphans.length} vendor record(s) with no source-ledger entry, so nothing re-reads them: ${orphans.join(', ')}`)
    process.exit(1)
  }
}

async function rows(table, select) {
  const res = await fetch(`${URL_BASE}/rest/v1/${table}?select=${select}`, {
    headers: { apikey: KEY, Authorization: `Bearer ${KEY}` },
  })
  if (!res.ok) throw new Error(`${table}: HTTP ${res.status} ${await res.text()}`)
  return res.json()
}

const [tools, reviews, sections, faqs, posts, comparisons] = await Promise.all([
  rows('ai_tools', 'id,slug,description,review_intro,tagline,meta_description'),
  rows('tool_reviews', 'id,tool_id,intro'),
  rows('tool_review_sections', 'id,review_id,title,content'),
  rows('tool_faqs', 'id,tool_id,question,answer'),
  rows('blog_posts', 'id,slug,title,excerpt,content'),
  rows('tool_comparisons', 'id,tool_id,feature_name,this_tool_value,competitor_1_value,competitor_2_value'),
])

const toolSlug = new Map(tools.map((t) => [t.id, t.slug]))
const reviewSlug = new Map(reviews.map((r) => [r.id, toolSlug.get(r.tool_id) || r.tool_id]))

const docs = []
for (const t of tools) docs.push([`/tools/${t.slug}`, [t.description, t.review_intro, t.tagline, t.meta_description].filter(Boolean).join(' ')])
for (const r of reviews) docs.push([`/tools/${reviewSlug.get(r.id)}`, r.intro || ''])
for (const s of sections) docs.push([`/tools/${reviewSlug.get(s.review_id)}`, `${s.title || ''} ${s.content || ''}`])
for (const f of faqs) docs.push([`/tools/${toolSlug.get(f.tool_id)}`, `${f.question || ''} ${f.answer || ''}`])
for (const p of posts) docs.push([`/blog/${p.slug}`, `${p.title || ''} ${p.excerpt || ''} ${(p.content || '').replace(/<[^>]+>/g, ' ')}`])
for (const c of comparisons) docs.push([`/tools/${toolSlug.get(c.tool_id)} (${c.feature_name})`, [c.this_tool_value, c.competitor_1_value, c.competitor_2_value].filter(Boolean).join(' ')])

const { problems, warnings, exempted, checkedModels, checkedNumbers, checkedPairs } = checkDocs(docs)

// An exemption is printed every run, not only in verbose mode: a page that is
// allowed to say something the ledger disagrees with should never be invisible.
for (const e of exempted) console.log(`EXEMPT  ${e}`)
if (VERBOSE) for (const w of warnings) console.log(`WARN  ${w}`)
for (const p of problems) console.log(`FAIL  ${p}`)

if (problems.length) {
  console.log(`\nmodel-claims: ${problems.length} claim(s) contradict the ledger. The ledger is the source; fix the page, or re-read the vendor and update the ledger first.`)
  process.exit(1)
}
console.log(`OK  model-claims: ${checkedModels} model mentions, ${checkedPairs} model-to-plan pairings and ${checkedNumbers} plan numbers agree with data/model-claims.json (read ${ledger.read})${exempted.length ? `, ${exempted.length} recorded exemption(s)` : ''}`)
process.exit(0)
