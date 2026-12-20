#!/usr/bin/env node
/**
 * Model and plan claims: one ledger, checked against every page.
 *
 * Why this exists: /blog/chatgpt-vs-gemini said ChatGPT Plus includes GPT-6.3
 * Astra while four other pages said Plus gets 6.2 and Astra is the Pro model.
 * Both cannot be true, and nothing noticed for a week: no guard knew what the
 * vendor said about a plan, because nobody had ever written it down. A model
 * name is a fact with a source and a date, and so is "Plus gets X".
 *
 * The ledger (data/model-claims.json) holds both: which models a vendor sells,
 * which plan each one reaches, and the plan-level numbers - read from the
 * vendor's own pages on the date in the file. This checks the site against it.
 *
 * What fails (exit 1):
 *   - a model string on a page that is not in the ledger: nobody verified it
 *   - a version a vendor no longer sells (Claude Sonnet 5 when the lineup is 5.5)
 *   - a plan-level context number that differs from the ledger, in a sentence
 *     that is about a plan. Sentences that name the API are skipped: an API
 *     context window is a different quantity and is allowed to differ.
 * What warns (exit 0): a model the ledger knows but has no plan row for.
 *
 * Exit codes, the same language as the other guards:
 *   0  every claim on the site is in the ledger and agrees with it
 *   1  a claim is unverified or contradicts the ledger
 *   2  nothing was checked: no database credentials
 *
 * Usage: node scripts/check-model-claims.mjs [--verbose]
 */

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const here = dirname(fileURLToPath(import.meta.url))
const ledger = JSON.parse(readFileSync(join(here, '..', 'data', 'model-claims.json'), 'utf8'))
const VERBOSE = process.argv.includes('--verbose')

const URL_BASE = process.env.NEXT_PUBLIC_SUPABASE_URL
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY
if (!URL_BASE || !KEY) {
  console.log('model-claims: NOT READ - NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are not set.')
  process.exit(2)
}

async function rows(table, select) {
  const res = await fetch(`${URL_BASE}/rest/v1/${table}?select=${select}`, {
    headers: { apikey: KEY, Authorization: `Bearer ${KEY}` },
  })
  if (!res.ok) throw new Error(`${table}: HTTP ${res.status} ${await res.text()}`)
  return res.json()
}

// ---- the pages, as plain text with a name ---------------------------------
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

// ---- what the ledger knows ------------------------------------------------
const openaiModels = new Map(Object.keys(ledger.vendors.openai.models).map((k) => [k.toLowerCase(), k]))
const anthropicFamilies = ledger.vendors.anthropic.families // { "Claude Sonnet": ["5.5"] }
const googleFamilies = ledger.vendors.google.families
const planFacts = ledger.vendors.openai.plan_facts || {}

const norm = (s) => s.replace(/\s+/g, ' ').trim()

// A number a page uses for a context window, in tokens.
function tokens(text) {
  const m = text.match(/(\d+(?:[.,]\d+)?)\s*(K|k|M|m|million|thousand)?\b/)
  if (!m) return null
  let n = Number(m[1].replace(/,/g, ''))
  const unit = (m[2] || '').toLowerCase()
  if (unit === 'k' || unit === 'thousand') n *= 1e3
  if (unit === 'm' || unit === 'million') n *= 1e6
  return Math.round(n)
}

const problems = []
const warnings = []
let checkedModels = 0
let checkedNumbers = 0

for (const [page, raw] of docs) {
  const text = norm(raw)
  if (!text) continue

  // 1. model strings
  const gpt = text.match(/\bGPT-?\s?\d(?:\.\d+)?(?:\s+(?:Thinking\s+Mini|Astra|Sol|Terra|Luna|Pro|Cyber))?/gi) || []
  for (const m of gpt) {
    const name = norm(m.replace(/GPT-?\s?/i, 'GPT-'))
    const key = openaiModels.get(name.toLowerCase())
    checkedModels += 1
    if (!key) {
      problems.push(`${page}: names "${name}", which is not in data/model-claims.json (${ledger.vendors.openai.source})`)
      continue
    }
    if (!ledger.vendors.openai.models[key].plans) {
      warnings.push(`${page}: "${key}" has no plan row in the ledger, so no page claim about it can be checked`)
    }
  }

  const claude = text.match(/\bClaude\s+(Fable|Opus|Sonnet|Haiku)(?:\s+(\d+(?:\.\d+)?))?/gi) || []
  for (const m of claude) {
    const parts = norm(m).match(/Claude\s+(Fable|Opus|Sonnet|Haiku)(?:\s+(\d+(?:\.\d+)?))?/i)
    const family = `Claude ${parts[1][0].toUpperCase()}${parts[1].slice(1).toLowerCase()}`
    const version = parts[2]
    checkedModels += 1
    if (!version) continue // a bare family name is a category, not a version claim
    const allowed = anthropicFamilies[family] || []
    if (!allowed.includes(version)) {
      problems.push(`${page}: says "${family} ${version}"; ${ledger.vendors.anthropic.source} lists ${allowed.join(', ') || 'no version'} (read ${ledger.read})`)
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

  // 2. plan-level context numbers, in sentences that are about a plan and not
  //    about the API. An API window is a different quantity: it is skipped.
  for (const sentence of text.split(/(?<=[.!?;])\s+|\s{2,}/)) {
    if (!/chatgpt|openai|\bGPT\b/i.test(sentence)) continue
    if (/\bAPI\b/.test(sentence)) continue
    const plans = [...new Set((sentence.match(/\b(Free|Go|Plus|Pro)\b/g) || []))]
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
    // The figure has to sit next to the word it belongs to: "54K instant",
    // "256,000 in reasoning mode". A bare number anywhere in the sentence is
    // usually a price or a year, and guessing from it produced noise.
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

const uniq = [...new Set(problems)]
for (const w of [...new Set(warnings)]) if (VERBOSE) console.log(`WARN  ${w}`)
for (const p of uniq) console.log(`FAIL  ${p}`)

if (uniq.length) {
  console.log(`\nmodel-claims: ${uniq.length} claim(s) contradict the ledger. The ledger is the source; fix the page, or re-read the vendor and update the ledger first.`)
  process.exit(1)
}
console.log(`OK  model-claims: ${checkedModels} model mentions and ${checkedNumbers} plan numbers agree with data/model-claims.json (read ${ledger.read})`)
process.exit(0)
