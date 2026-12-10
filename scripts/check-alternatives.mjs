#!/usr/bin/env node
import { readFileSync } from 'node:fs'
/**
 * Every "alternatives" card on a tool page is a claim: this other product
 * exists, and this is why you would pick it. Both halves rot. A product gets
 * renamed, a plan price moves, a feature the reason leans on disappears.
 *
 * The rule the site runs on: a claim is either read from the vendor's own page
 * on a recorded date, or it is not on the page. So each card has to clear four
 * checks, and any failure fails the build:
 *
 *   1. The alternative resolves to a tool with a dated record in
 *      data/vendor-facts.json, or to an entry under `external` there.
 *   2. The reason is not a placeholder ("Not published", "N/A", "TBD").
 *   3. Every dollar figure in the reason is a price on that tool's plan
 *      ladder, or one of the figures recorded in its vendor entry.
 *   4. Every model name in the reason appears in that tool's vendor record.
 *
 * Usage: node scripts/check-alternatives.mjs [--from-file dump.json]
 *   dump.json: { tools: [{slug,name}], alternatives: [{tool, alternative_name,
 *   alternative_slug, reason}], plans: [{tool, plan_name, price}] }
 */

const FROM_FILE = (() => {
  const i = process.argv.indexOf('--from-file')
  return i > -1 ? process.argv[i + 1] : null
})()

const REGISTRY = JSON.parse(readFileSync(new URL('../data/vendor-facts.json', import.meta.url), 'utf8'))
const FACTS = REGISTRY.tools
const EXTERNAL = REGISTRY.external || {}

const norm = (s) => String(s || '').toLowerCase().replace(/\s+/g, ' ').trim()
const key = (s) => norm(s).replace(/[^a-z0-9]/g, '')
const PLACEHOLDER_RE = /not published|not documented|not stated|unverified|\bunknown\b|\bTBD\b|\bTBA\b|\bN\/A\b(?!\s*—)/i
const MODEL_RE = /\b(gpt(?:[- ][a-z0-9.]+)*|dall[·-]?e[- ]?\d?|claude(?:\s+(?:code|opus|sonnet|haiku|fable|mythos)(?:\s+[\d.]+)?)?|sonnet|opus|haiku|gemini(?:\s+[\d.]+[a-z]*)?|imagen|veo|sora|nano banana|muse spark|llama)\b/gi

async function load() {
  if (FROM_FILE) {
    const dump = JSON.parse(readFileSync(FROM_FILE, 'utf8'))
    return { tools: dump.tools || [], alternatives: dump.alternatives || [], plans: dump.plans || [] }
  }
  const URL_BASE = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL
  const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!URL_BASE || !KEY) {
    if (process.argv.includes('--allow-skip')) {
      console.warn('alternatives check skipped: NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY not in this environment')
      return null
    }
    console.error('NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required')
    process.exit(1)
  }
  const get = async (path) => {
    const res = await fetch(`${URL_BASE}/rest/v1/${path}`, {
      headers: { apikey: KEY, Authorization: `Bearer ${KEY}` },
    })
    if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`)
    return res.json()
  }
  const [tools, alternatives, plans] = await Promise.all([
    get('ai_tools?select=id,slug,name'),
    get('tool_alternatives?select=tool_id,alternative_name,alternative_slug,reason'),
    get('tool_pricing_plans?select=tool_id,plan_name,price'),
  ])
  const byId = new Map(tools.map((t) => [t.id, t]))
  const slugOf = (id) => byId.get(id)?.slug || String(id)
  return {
    tools: tools.map((t) => ({ slug: t.slug, name: t.name })),
    alternatives: alternatives.map((a) => ({ ...a, tool: slugOf(a.tool_id) })),
    plans: plans.map((p) => ({ ...p, tool: slugOf(p.tool_id) })),
  }
}

const data = await load()
if (data) {
  const ALIAS = {
    claude: 'claude-ai',
    claudeai: 'claude-ai',
    claudepro: 'claude-ai',
    gemini: 'google-gemini',
    geminiadvanced: 'google-gemini',
    googlegemini: 'google-gemini',
    cursor: 'grok-build',
    grokbuild: 'grok-build',
    grokbuildformerlycursor: 'grok-build',
    make: 'make-com',
    makecom: 'make-com',
    manus: 'manus-ai',
    manusai: 'manus-ai',
    openclaw: 'open-claw',
    perplexity: 'perplexity-ai',
    perplexityai: 'perplexity-ai',
    githubcopilot: 'github-copilot',
    microsoftcopilot: 'microsoft-copilot',
    autogpt: 'autogpt',
  }
  const byName = new Map()
  for (const t of data.tools) {
    byName.set(key(t.slug), t.slug)
    byName.set(key(t.name), t.slug)
    byName.set(key(t.name.replace(/\([^)]*\)/g, ' ')), t.slug)
  }
  const resolve = (name) => (name ? byName.get(key(name)) || ALIAS[key(name)] || null : null)

  const ladder = new Map()
  for (const p of data.plans) {
    if (!ladder.has(p.tool)) ladder.set(p.tool, [])
    ladder.get(p.tool).push(p)
  }

  const failures = []
  let checked = 0

  for (const row of data.alternatives) {
    const where = `/tools/${row.tool}: alternatives card "${row.alternative_name}"`
    const reason = String(row.reason || '')
    checked++

    if (PLACEHOLDER_RE.test(reason) || PLACEHOLDER_RE.test(row.alternative_name)) {
      failures.push(`${where} is a placeholder. A card is either sourced to the vendor's page or it comes off the page.`)
      continue
    }

    const slug = row.alternative_slug ? resolve(row.alternative_slug) : null
    const resolved = slug || resolve(row.alternative_name)
    const ext = EXTERNAL[key(row.alternative_name)] || EXTERNAL[key(row.alternative_slug)]
    const facts = resolved ? FACTS[resolved] : null

    if (!resolved && !ext) {
      failures.push(`${where} names an alternative with no tool page and no dated record in data/vendor-facts.json. Add the vendor page, or cut the card.`)
      continue
    }
    if (resolved && !facts) {
      failures.push(`${where} makes a claim about /tools/${resolved}, but data/vendor-facts.json has no dated record for that tool. Read the vendor's page and record it, or cut the card.`)
      continue
    }

    const allowed = new Set()
    for (const p of ladder.get(resolved) || []) if (p.price !== null) allowed.add(Math.round(Number(p.price)))
    for (const v of facts?.prices || []) allowed.add(Math.round(Number(v)))
    for (const v of ext?.prices || []) allowed.add(Math.round(Number(v)))

    const amounts = [...reason.matchAll(/\$\s?(\d[\d,]*(?:\.\d+)?)/g)].map((m) => Math.round(Number(m[1].replace(/,/g, ''))))
    if (amounts.length && !allowed.size) {
      failures.push(`${where} quotes ${amounts.map((a) => '$' + a).join(', ')} but there is no dated price record for it. Record the vendor's prices, or take the figure out.`)
      continue
    }
    for (const a of amounts) {
      if (!allowed.has(a)) {
        failures.push(`${where} quotes $${a}, which is not a price on record for that product (${[...allowed].sort((x, y) => x - y).map((v) => '$' + v).join(' / ')}).`)
      }
    }

    // A reason may name the page's own tool ("than Gemini's built-in
    // automation"); that mention is not a claim about the alternative.
    const ownModels = (FACTS[row.tool]?.models || []).map(norm)
    const models = facts
      ? [...new Set((reason.match(MODEL_RE) || []).map(norm))].filter(
          (m) => !ownModels.some((o) => o === m || o.includes(m) || m.includes(o)),
        )
      : []
    MODEL_RE.lastIndex = 0
    for (const m of models) {
      const known = (facts.models || []).map(norm)
      if (!known.some((k) => k === m || k.includes(m) || m.includes(k))) {
        failures.push(`${where} names "${m}", which ${resolved}'s dated vendor record does not list.`)
      }
    }
  }

  if (failures.length) {
    console.error(`alternatives check: ${failures.length} card(s) carry a claim nothing supports\n`)
    for (const f of failures) console.error('  - ' + f)
    process.exit(1)
  }
  console.log(`alternatives check: ${checked} card(s) read; every named alternative has a dated record and every figure matches it`)
}
