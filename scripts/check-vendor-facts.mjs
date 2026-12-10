#!/usr/bin/env node
import { readFileSync } from 'node:fs'
/**
 * Model names and context windows on a tool page must match what the vendor's
 * own pages say today.
 *
 * The price guard (check-tool-tables) catches a figure that contradicts a plan
 * ladder. This one catches the other kind of rot, the one that survived every
 * price check: /tools/chatgpt was still advertising a 128K context window and
 * DALL-E 3 months after OpenAI moved to a 1.05M window and GPT-Image, because
 * nothing read those cells against anything.
 *
 * The source of truth is data/vendor-facts.json, a record of what each vendor
 * page said on the day it was read. Three rules:
 *
 *   1. A name in a tool's `retired` list may not appear in a cell about that
 *      tool. This is a build failure.
 *   2. A context figure in a context row must be one of that tool's `context`
 *      values. This is a build failure.
 *   3. A model name that the file has no entry for is reported as unverifiable
 *      rather than trusted, so the gap is visible instead of silent.
 *
 * Usage: node scripts/check-vendor-facts.mjs
 *   node scripts/check-vendor-facts.mjs --from-file dump.json
 *     dump.json: { tools: [{slug,name}], comparisons: [...] }  (same shape as
 *     check-tool-tables.mjs)
 */

const FROM_FILE = (() => {
  const i = process.argv.indexOf('--from-file')
  return i > -1 ? process.argv[i + 1] : null
})()

const FACTS = JSON.parse(readFileSync(new URL('../data/vendor-facts.json', import.meta.url), 'utf8')).tools

const norm = (s) => String(s || '').toLowerCase().replace(/\s+/g, ' ').trim()
const key = (s) => norm(s).replace(/[^a-z0-9]/g, '')

// Model-ish mentions: a family name, optionally with a version or a variant.
const MODEL_RE = new RegExp(
  [
    'gpt(?:[- ][a-z]+)*(?:[- ][\\d.]+[a-z]*)?',
    'dall[·-]?e(?:[- ]?\\d)?',
    'claude(?:\\s+(?:code|opus|sonnet|haiku|fable|mythos)(?:\\s+[\\d.]+)?)?',
    'sonnet(?:\\s+[\\d.]+)?',
    'opus(?:\\s+[\\d.]+)?',
    'haiku(?:\\s+[\\d.]+)?',
    'gemini(?:\\s+[\\d.]+[a-z]*)?',
    'imagen(?:\\s+[\\d.]+)?',
    'veo(?:\\s+[\\d.]+)?',
    'sora(?:\\s+[\\d.]+)?',
    'nano banana(?:\\s+(?:pro|lite|\\d[\\d.]*))?',
    'muse(?:\\s+spark)?',
    'llama(?:[- ]?[\\d.]+)?',
  ].join('|'),
  'gi',
)

// A row that lists several providers at once ("OpenAI, Claude, Gemini") is a
// menu, not a single claim; the vendor pages that publish such menus are the
// pricing pages, and they rarely enumerate. Those rows are reported, not failed.
const LIST_ROW = /choice|multi-model/i
const CONTEXT_ROW = /context/i

function contextFigures(text) {
  const out = []
  for (const m of String(text).matchAll(/(\d+(?:\.\d+)?)\s*([KM])\b/gi)) {
    out.push(`${Number(m[1])}${m[2].toUpperCase()}`)
  }
  return out
}

async function load() {
  if (FROM_FILE) {
    const dump = JSON.parse(readFileSync(FROM_FILE, 'utf8'))
    return { tools: dump.tools || [], comparisons: dump.comparisons || [] }
  }
  const URL_BASE = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL
  const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!URL_BASE || !KEY) {
    if (process.argv.includes('--allow-skip')) {
      console.warn('vendor facts check skipped: NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY not in this environment')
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
  const [tools, comparisons] = await Promise.all([
    get('ai_tools?select=id,slug,name'),
    get('tool_comparisons?select=tool_id,feature_name,this_tool_value,competitor_1_name,competitor_1_value,competitor_2_name,competitor_2_value'),
  ])
  const byId = new Map(tools.map((t) => [t.id, t]))
  return {
    tools: tools.map((t) => ({ slug: t.slug, name: t.name })),
    comparisons: comparisons.map((c) => ({ ...c, tool: byId.get(c.tool_id)?.slug || String(c.tool_id) })),
  }
}

const data = await load()
if (data) {
  const ALIAS = { claude: 'claude-ai', claudeai: 'claude-ai', claudepro: 'claude-ai', gemini: 'google-gemini', geminiadvanced: 'google-gemini', googlegemini: 'google-gemini', cursor: 'grok-build', grokbuild: 'grok-build', make: 'make-com', makecom: 'make-com' }
  const byName = new Map()
  for (const t of data.tools) {
    byName.set(key(t.slug), t.slug)
    byName.set(key(t.name), t.slug)
    byName.set(key(t.name.replace(/\([^)]*\)/g, ' ')), t.slug)
  }
  const resolve = (name) => (name ? byName.get(key(name)) || ALIAS[key(name)] || null : null)

  const failures = []
  const unverifiable = new Map()
  let cells = 0
  let modelsVerified = 0
  let contextsVerified = 0

  function noteUnverifiable(tool, feature, column, mention) {
    const label = `${tool}${column ? ` (${column} column)` : ''}: "${feature}" names ${mention}`
    unverifiable.set(label, true)
  }

  function checkCell(page, slug, feature, value, column) {
    const text = String(value || '')
    if (!text.trim() || text.trim() === '—') return
    const facts = FACTS[slug]
    const where = `${page} page: row "${feature}"${column === 'own' ? '' : `, ${column} column`}${slug === page ? '' : ` (about /tools/${slug})`}`
    cells++

    let failed = false
    if (facts) {
      for (const dead of facts.retired || []) {
        if (norm(text).includes(norm(dead))) {
          failures.push(`${where} says "${text}", but ${slug} retired "${dead}" (read ${facts.readOn} from ${facts.sources[0]}).`)
          failed = true
        }
      }
      if (CONTEXT_ROW.test(feature)) {
        const figs = contextFigures(text)
        for (const f of figs) {
          if (!(facts.context || []).map((c) => norm(c).replace(/\s/g, '')).includes(norm(f))) {
            failures.push(`${where} says "${text}", but ${slug}'s context window is ${(facts.context || []).join(' / ') || 'not published'} (read ${facts.readOn} from ${facts.sources[0]}).`)
            failed = true
          } else {
            contextsVerified++
          }
        }
      }
    } else if (MODEL_RE.test(text)) {
      MODEL_RE.lastIndex = 0
      const mention = (text.match(MODEL_RE) || [])[0]
      noteUnverifiable(slug, feature, column, `"${mention}" with no vendor model list on file`)
      return
    }
    MODEL_RE.lastIndex = 0
    if (failed) return

    const mentions = [...new Set((text.match(MODEL_RE) || []).map((m) => norm(m)))]
    if (!mentions.length) return
    if (LIST_ROW.test(feature)) {
      noteUnverifiable(slug, feature, column, `a model menu ("${text}") that no vendor page enumerates`)
      return
    }
    const allowed = (facts?.models || []).map(norm)
    for (const m of mentions) {
      if (allowed.some((a) => a === m || a.includes(m) || m.includes(a))) {
        modelsVerified++
      } else {
        noteUnverifiable(slug, feature, column, `"${m}" with no entry in the vendor record`)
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
      if (!slug) continue
      checkCell(row.tool, slug, row.feature_name, value, name)
    }
  }

  if (unverifiable.size) {
    console.log(`vendor facts check: ${unverifiable.size} model claim(s) cannot be machine-checked, listed for review:`)
    for (const k of [...unverifiable.keys()].sort()) console.log('  ? ' + k)
  }

  if (failures.length) {
    console.error(`vendor facts check: ${failures.length} cell(s) name a model or a limit the vendor has moved on from\n`)
    for (const f of failures) console.error('  - ' + f)
    process.exit(1)
  }
  console.log(`vendor facts check: ${cells} cell(s) read; ${modelsVerified} model name(s) and ${contextsVerified} context figure(s) match the vendor record`)
}
