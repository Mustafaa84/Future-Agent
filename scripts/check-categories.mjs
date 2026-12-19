#!/usr/bin/env node
/**
 * A category's text and its list have to describe the same thing.
 *
 * Why this exists: ElevenLabs and Murf (text to speech) sat under Writing
 * Agents, and instead of moving them the category description was rewritten to
 * say "long-form writing and voice ... two voice tools". The list was wrong and
 * the prose was bent to fit it, so the category stopped meaning anything to a
 * reader deciding where to look.
 *
 * Three warnings, all of them about that shape of drift:
 *
 *   1. A category's text names a tool that is not in its list. That is the
 *      sentence that goes stale the moment a tool moves.
 *   2. A category's text enumerates two or more of its own tools. Accurate
 *      today, wrong at the next addition, and it is how a description becomes
 *      a list instead of a description.
 *   3. A tool's own tagline describes a domain its category's text never
 *      mentions: a voice tool under Writing, an SEO tool under Research, a
 *      meeting recorder under a category that never says meeting. This is the
 *      one that would have caught ElevenLabs before a reader did.
 *
 * Warnings only, and it always exits 0 when it could read the database: a
 * category with a clumsy sentence is not a reason to block a publish, and this
 * must never be the guard that stops a deployment. Exit 2 means the database
 * could not be read, which is tooling, not content.
 *
 * Usage: node scripts/check-categories.mjs [--json]
 * Env:   NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY
 */
const URL_BASE = process.env.NEXT_PUBLIC_SUPABASE_URL
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY
const JSON_OUT = process.argv.includes('--json')

if (!URL_BASE || !KEY) {
  console.log('WARN  check-categories: NOT READ - no database credentials, nothing was checked')
  process.exit(2)
}

const headers = { apikey: KEY, Authorization: `Bearer ${KEY}` }
async function rows(table, select) {
  const res = await fetch(`${URL_BASE.replace(/\/$/, '')}/rest/v1/${table}?select=${select}`, { headers })
  if (!res.ok) throw new Error(`${table} answered ${res.status}`)
  return res.json()
}

// The modalities a tool can be in, and the words a category's text has to use
// to acknowledge one. Kept to the modalities where a misfiling is invisible to
// the tools but obvious to a reader: a voice tool under Writing, an SEO tool
// under Research, a meeting recorder under a category that never says meeting.
// A general assistant's tagline mentions many things, so "mentions a domain"
// is not evidence of anything on its own.
const MODALITIES = [
  { name: 'voice', tool: ['voice', 'text to speech', 'text-to-speech', 'tts', 'dubbing', 'narration'], acknowledgedBy: ['audio', 'speech', 'narration', 'voiceover', 'voice generation', 'text to speech', 'dubbing'] },
  { name: 'SEO', tool: ['seo', 'keyword', 'backlink', 'ranking'], acknowledgedBy: ['seo', 'keyword', 'backlink', 'ranking', 'search visibility'] },
  { name: 'meeting transcription', tool: ['meeting', 'transcri'], acknowledgedBy: ['meeting', 'transcri', 'record', 'notes'] },
]

const hasWord = (text, word) =>
  new RegExp(`\\b${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`).test(text)

const norm = (s) => String(s || '').toLowerCase().replace(/\s+/g, ' ').trim()
const textOf = (c) => norm([c.description, c.long_description, c.meta_title, c.meta_description].filter(Boolean).join(' '))

async function main() {
  const [categories, tools] = await Promise.all([
    rows('categories', 'name,slug,description,long_description,meta_title,meta_description'),
    rows('ai_tools', 'name,slug,category,tagline,published'),
  ])
  const published = tools.filter((t) => t.published)
  const warnings = []

  for (const c of categories) {
    const text = textOf(c)
    const members = published.filter((t) => norm(t.category) === norm(c.name))

    // 1. A tool named in the text that is not in the list.
    for (const t of published) {
      if (!t.name || t.name.length < 3) continue
      const named = new RegExp(`\\b${t.name.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`).test(text)
      if (named && !members.some((m) => m.slug === t.slug)) {
        warnings.push(`${c.name}: its text names ${t.name}, which is filed under ${t.category}`)
      }
    }

    // 2. The text enumerates its own tools.
    const own = members.filter((t) => t.name && t.name.length >= 3 && new RegExp(`\\b${t.name.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`).test(text))
    if (own.length >= 2) {
      warnings.push(`${c.name}: its text names ${own.length} of its own tools (${own.map((t) => t.name).join(', ')}), so it is a list that will drift`)
    }

    // 3. A tool whose tagline puts it in a modality the category never mentions.
    for (const t of members) {
      const tag = norm(t.tagline)
      if (!tag) continue
      for (const m of MODALITIES) {
        const inModality = m.tool.some((w) => hasWord(tag, w))
        if (!inModality) continue
        const acknowledged = m.acknowledgedBy.some((w) => hasWord(text, w))
        if (!acknowledged) {
          warnings.push(`${c.name}: ${t.name} is a ${m.name} tool ("${t.tagline.slice(0, 60)}...") and the category text never mentions ${m.name}`)
        }
      }
    }
  }

  if (JSON_OUT) {
    console.log(JSON.stringify({ categories: categories.length, tools: published.length, warnings }, null, 1))
    process.exit(0)
  }
  if (!warnings.length) {
    console.log(`WARN  categories: ${categories.length} categories, ${published.length} published tools, text and lists agree`)
  } else {
    console.log(`WARN  categories: ${warnings.length} categor${warnings.length === 1 ? 'y' : 'ies'} where the text and the list disagree`)
    for (const w of warnings) console.log(`WARN      ${w}`)
  }
  process.exit(0)
}

main().catch((err) => {
  console.log(`WARN  check-categories: NOT READ - ${err.message}`)
  process.exit(2)
})
