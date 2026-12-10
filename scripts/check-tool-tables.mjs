#!/usr/bin/env node
import { readFileSync } from 'node:fs'
/**
 * Tool page comparison tables must not contradict a tool's own plan ladder -
 * neither the page's own column nor the competitor columns beside it.
 *
 * Every tool page renders two things next to each other: the plan ladder from
 * tool_pricing_plans, and a "X vs Competitors" table from tool_comparisons.
 * Nothing tied the two together, so a page could show Free / $8 / $30 in the
 * ladder and still claim "$20/mo (Pro)" in the table (/tools/grok-build did,
 * for months, after Cursor became Grok Build). The same rot spreads sideways:
 * the Copilot page kept telling readers Grok Build costs $20/month and has a
 * "Hobby plan", neither of which exists.
 *
 * So each cell is checked against the ladder of the tool it is about: its own
 * column against its own ladder, a competitor column against that competitor's
 * ladder. A cell that states a price must match a plan on that ladder, a plan
 * name in brackets must exist there, and a tier word the cell mentions must
 * exist there.
 *
 * Usage: node scripts/check-tool-tables.mjs
 *   needs NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in the env
 *   node scripts/check-tool-tables.mjs --from-file dump.json   offline
 *     dump.json: {
 *       tools: [{slug, name}],
 *       comparisons: [{tool, feature_name, this_tool_value,
 *                      competitor_1_name, competitor_1_value,
 *                      competitor_2_name, competitor_2_value}],
 *       plans: [{tool, plan_name, price}]
 *     }
 */

const FROM_FILE = (() => {
  const i = process.argv.indexOf('--from-file')
  return i > -1 ? process.argv[i + 1] : null
})()

const PRICE_ROW = /price|paid|plan|tier/i
const AMOUNT = /\$\s?([\d,]+(?:\.\d+)?)/
// A dash in a cell usually introduces prose ("$20/mo - no base plan needed"),
// so only a short name after it is read as a plan.
const HINTS = [/\(([^)]+)\)/g, /—\s*([A-Za-z0-9][^—]{0,24})$/]
// Tier names that no longer exist anywhere on the site but still turn up in
// copy written while they did. "Hobby" was Cursor's free plan, "Individual"
// was Copilot's old paid plan name.
const RETIRED = ['hobby', 'individual']

const norm = (s) => String(s || '').toLowerCase().replace(/\s+/g, ' ').trim()
const key = (s) => norm(s).replace(/[^a-z0-9]/g, '')

function hintCandidates(value) {
  const out = []
  for (const re of HINTS) {
    const g = new RegExp(re.source, re.flags.includes('g') ? re.flags : re.flags + 'g')
    for (const m of value.matchAll(g)) {
      const t = m[1].trim()
      if (!t || AMOUNT.test(t)) continue
      if (m[0].includes('—') && t.split(/\s+/).length > 3) continue
      out.push(t)
    }
  }
  return out
}

async function load() {
  if (FROM_FILE) {
    const dump = JSON.parse(readFileSync(FROM_FILE, 'utf8'))
    return { tools: dump.tools || [], comparisons: dump.comparisons || [], plans: dump.plans || [] }
  }
  const URL_BASE = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL
  const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!URL_BASE || !KEY) {
    if (process.argv.includes('--allow-skip')) {
      console.warn('tool table check skipped: NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY not in this environment')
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
  const [tools, comparisons, plans] = await Promise.all([
    get('ai_tools?select=id,slug,name'),
    get('tool_comparisons?select=tool_id,feature_name,this_tool_value,competitor_1_name,competitor_1_value,competitor_2_name,competitor_2_value'),
    get('tool_pricing_plans?select=tool_id,plan_name,price'),
  ])
  const byId = new Map(tools.map((t) => [t.id, t]))
  const slugOf = (id) => byId.get(id)?.slug || String(id)
  return {
    tools: tools.map((t) => ({ slug: t.slug, name: t.name })),
    comparisons: comparisons.map((c) => ({ ...c, tool: slugOf(c.tool_id) })),
    plans: plans.map((p) => ({ ...p, tool: slugOf(p.tool_id) })),
  }
}

const data = await load()
if (data) {
  const ladder = new Map()
  for (const p of data.plans) {
    if (!ladder.has(p.tool)) ladder.set(p.tool, [])
    ladder.get(p.tool).push(p)
  }

  // Resolve a competitor's display name ("Claude Pro", "Gemini Advanced",
  // "Make.com") to the tool page whose ladder should judge it.
  const ALIAS = {
    claude: 'claude-ai',
    claudepro: 'claude-ai',
    claudeai: 'claude-ai',
    gemini: 'google-gemini',
    geminiadvanced: 'google-gemini',
    googlegemini: 'google-gemini',
    googleai: 'google-gemini',
    cursor: 'grok-build',
    grokbuild: 'grok-build',
    make: 'make-com',
    makecom: 'make-com',
  }
  const byName = new Map()
  for (const t of data.tools) {
    byName.set(key(t.slug), t.slug)
    byName.set(key(t.name), t.slug)
    const stripped = t.name.replace(/\([^)]*\)/g, ' ')
    byName.set(key(stripped), t.slug)
  }
  const resolve = (name) => (name ? byName.get(key(name)) || ALIAS[key(name)] || null : null)

  // Every tier word in use anywhere on the site, plus the retired ones.
  const tierWords = new Set(RETIRED)
  for (const p of data.plans) {
    for (const w of norm(p.plan_name).split(/[^a-z0-9+]+/)) {
      if (w.length >= 3 && !/^\d+$/.test(w)) tierWords.add(w)
    }
  }
  const ladderWords = (slug) => {
    const out = new Set()
    for (const p of ladder.get(slug) || []) {
      out.add(norm(p.plan_name))
      for (const w of norm(p.plan_name).split(/[^a-z0-9+]+/)) if (w) out.add(w)
    }
    return out
  }

  const failures = []
  const unresolved = new Set()
  let checked = 0

  function checkCell(page, slug, feature, value, column) {
    const plans = ladder.get(slug)
    if (!plans || !plans.length) return
    const text = String(value || '')
    if (!text.trim() || text.trim() === '—') return
    const where = `${page} page: row "${feature}"${column === 'own' ? '' : `, ${column} column`}${slug === page ? '' : ` (against /tools/${slug})`}`
    checked++

    const summary = [...plans]
      .sort((a, b) => (Number(a.price) || 1e9) - (Number(b.price) || 1e9))
      .map((p) => `${p.plan_name} ${p.price === null ? 'quote' : '$' + Number(p.price)}`)
      .join(' / ')

    const amount = text.match(AMOUNT)
    if (amount) {
      const price = Number(amount[1].replace(/,/g, ''))
      const hints = hintCandidates(text).map(norm)
      const named = plans.find((p) => hints.some((h) => norm(p.plan_name).includes(h) || h.includes(norm(p.plan_name))))
      // A bracket can hold a quantity rather than a tier ("750 tasks", "10M
      // tokens"). Only a name with no digits is read as a claim about a plan.
      const looksLikePlanName = hints.some((h) => h.length < 30 && !/\d/.test(h) && /^[a-z][a-z .+-]*$/.test(h))

      if (looksLikePlanName && !named) {
        failures.push(`${where} says "${text}", naming a plan that tool's ladder does not have (${summary}).`)
        return
      }
      if (named) {
        // Cents in a ladder ($19.99) against a rounded cell ($20/mo) are the
        // same figure; a different tier is not.
        if (Math.round(Number(named.price)) !== Math.round(price)) {
          failures.push(`${where} says "${text}" but that ladder prices ${named.plan_name} at $${named.price}.`)
        }
        return
      }
      if (!plans.some((p) => Math.round(Number(p.price)) === Math.round(price))) {
        failures.push(`${where} says "${text}", which is not the price of any plan on that tool's ladder (${summary}).`)
      }
      return
    }

    // No figure. A cell that is nothing but a tier name ("✅ Hobby plan") is
    // still a claim about that tool's plans; a cell with prose in it is not,
    // because prose is full of words that happen to be tier names ("teams",
    // "enterprise", "free").
    const bare = text.replace(/^[^A-Za-z0-9]+/, '').trim()
    const m = bare.match(/^([A-Za-z][A-Za-z0-9+ .-]{0,24}?)(?:\s+plan)?$/i)
    if (m) {
      const name = norm(m[1])
      if ((tierWords.has(name) || RETIRED.includes(name)) && !ladderWords(slug).has(name)) {
        failures.push(`${where} says "${text}", naming a "${name}" tier that tool's ladder does not have (${summary}).`)
      }
    }
  }

  for (const row of data.comparisons) {
    checkCell(row.tool, row.tool, row.feature_name, row.this_tool_value, 'own')
    for (const n of [1, 2]) {
      const name = row[`competitor_${n}_name`]
      const value = row[`competitor_${n}_value`]
      if (!name || !value) continue
      const slug = resolve(name)
      if (!slug) {
        unresolved.add(name)
        continue
      }
      checkCell(row.tool, slug, row.feature_name, value, name)
    }
  }

  if (unresolved.size) {
    console.log(`tool table check: no tool page to check these competitors against, skipped: ${[...unresolved].sort().join(', ')}`)
  }

  if (failures.length) {
    console.error(`tool table check: ${failures.length} comparison cell(s) contradict the plan ladder of the tool they describe\n`)
    for (const f of failures) console.error('  - ' + f)
    process.exit(1)
  }
  console.log(`tool table check: ${checked} comparison cell(s) agree with the plan ladder of the tool they describe`)
}
