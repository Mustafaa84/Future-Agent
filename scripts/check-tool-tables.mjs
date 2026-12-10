#!/usr/bin/env node
import { readFileSync } from 'node:fs'
/**
 * Tool page comparison tables must not contradict their own plan ladder.
 *
 * Every tool page renders two things side by side: the plan ladder from
 * tool_pricing_plans, and a "X vs Competitors" table from tool_comparisons.
 * Nothing tied the two together, so a page could show Free / $8 / $30 in the
 * ladder and still claim "$20/mo (Pro)" in the table. That is exactly what
 * happened to /tools/grok-build, where the table kept a price and a tier name
 * from the Cursor era months after both stopped existing.
 *
 * For every comparison row that states a price, this check reads the amount
 * and any plan name in brackets, then requires the same page's ladder to
 * agree: the named plan must exist and cost that amount, or, when no plan is
 * named, the amount must be the price of some plan on that page.
 *
 * Usage: node scripts/check-tool-tables.mjs
 *   needs NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in the env
 *   node scripts/check-tool-tables.mjs --from-file dump.json   offline
 *     dump.json: { comparisons: [{tool, feature_name, this_tool_value}],
 *                  plans: [{tool, plan_name, price}] }
 */

const FROM_FILE = (() => {
  const i = process.argv.indexOf('--from-file')
  return i > -1 ? process.argv[i + 1] : null
})()

const PRICE_ROW = /price|paid|plan/i
const AMOUNT = /\$\s?([\d,]+(?:\.\d+)?)/
const HINTS = [/\(([^)]+)\)/g, /—\s*([A-Za-z0-9][^—]*)$/]

function hintCandidates(value) {
  const out = []
  for (const re of HINTS) {
    for (const m of value.matchAll(new RegExp(re.source, re.flags.includes('g') ? re.flags : re.flags + 'g'))) {
      const t = m[1].trim()
      if (t && !AMOUNT.test(t)) out.push(t)
    }
  }
  return out
}

const norm = (s) => s.toLowerCase().replace(/\s+/g, ' ').trim()

async function load() {
  if (FROM_FILE) {
    const dump = JSON.parse(readFileSync(FROM_FILE, 'utf8'))
    return { comparisons: dump.comparisons || [], plans: dump.plans || [] }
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
    get('tool_comparisons?select=tool_id,feature_name,this_tool_value'),
    get('tool_pricing_plans?select=tool_id,plan_name,price,period'),
  ])
  const byId = new Map(tools.map((t) => [t.id, t]))
  const tool = (id) => byId.get(id)?.slug || String(id)
  return {
    comparisons: comparisons.map((c) => ({ ...c, tool: tool(c.tool_id) })),
    plans: plans.map((p) => ({ ...p, tool: tool(p.tool_id) })),
  }
}

const data = await load()
if (data) {
  const ladder = new Map()
  for (const p of data.plans) {
    if (!ladder.has(p.tool)) ladder.set(p.tool, [])
    ladder.get(p.tool).push(p)
  }

  const failures = []
  let checked = 0

  for (const row of data.comparisons) {
    if (!row.feature_name || !PRICE_ROW.test(row.feature_name)) continue
    const value = String(row.this_tool_value || '')
    const amount = value.match(AMOUNT)
    if (!amount) continue // "Free", "Free (self-hosted)": no figure to compare
    const plans = ladder.get(row.tool) || []
    if (!plans.length) continue
    const price = Number(amount[1].replace(/,/g, ''))
    checked++

    const hints = hintCandidates(value).map(norm)
    const named = plans.find((p) => hints.some((h) => norm(p.plan_name).includes(h) || h.includes(norm(p.plan_name))))
    const summary = [...plans]
      .sort((a, b) => (Number(a.price) || 1e9) - (Number(b.price) || 1e9))
      .map((p) => `${p.plan_name} ${Number(p.price) ? '$' + Number(p.price) : 'quote'}`)
      .join(' / ')
    // A bracket can hold a quantity rather than a tier ("750 tasks", "10M
    // tokens"). Only a name with no digits is read as a claim about a plan.
    const looksLikePlanName = hints.some((h) => h.length < 30 && !/\d/.test(h) && /^[a-z][a-z .+-]*$/.test(h))

    if (looksLikePlanName && !named) {
      failures.push(
        `${row.tool}: comparison row "${row.feature_name}" says "${value}", naming a plan the page's own ladder does not have (${summary}).`,
      )
    } else if (named) {
      if (Number(named.price) !== price) {
        failures.push(
          `${row.tool}: comparison row "${row.feature_name}" says "${value}" but the ladder prices ${named.plan_name} at $${named.price}.`,
        )
      }
    } else if (!plans.some((p) => Number(p.price) === price)) {
      failures.push(
        `${row.tool}: comparison row "${row.feature_name}" says "${value}", which is not the price of any plan on the page (${summary}).`,
      )
    }
  }

  if (failures.length) {
    console.error(`tool table check: ${failures.length} comparison row(s) contradict their own plan ladder\n`)
    for (const f of failures) console.error('  - ' + f)
    process.exit(1)
  }
  console.log(`tool table check: ${checked} priced comparison row(s) agree with their plan ladder`)
}
