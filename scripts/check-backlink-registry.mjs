#!/usr/bin/env node
/**
 * Shape check for the backlink registry.
 *
 * This file is a record, not an input: nothing in the site or the build reads
 * data/backlink-opportunities.json, and no guard asserts what its statuses mean,
 * because the list changes as the work is worked. What it does assert is that
 * the file is still a file someone can read: valid JSON, a non-empty list, and
 * every entry carrying a status and an https URL. That is the difference between
 * a record and a mess, and it is cheap enough to run on every push.
 *
 * Deliberately NOT checked: whether a status is "correct", whether an entry
 * should be closed, whether a price is right. Those are judgements about the
 * work, and a check that freezes them would stop the registry being worked.
 *
 * Usage:
 *   node scripts/check-backlink-registry.mjs
 *   node scripts/check-backlink-registry.mjs --self-test
 */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const SELF_TEST = process.argv.includes('--self-test')
const FILE = fileURLToPath(new URL('../data/backlink-opportunities.json', import.meta.url))

/** Everything wrong with a registry object, as strings a person can act on. */
export function registryProblems(data) {
  const problems = []
  if (!data || typeof data !== 'object') return ['the file is not an object']
  const list = data.opportunities
  if (!Array.isArray(list) || list.length === 0) {
    return ['opportunities must be a non-empty array']
  }
  const updated = data.meta && data.meta.updated
  if (updated !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(String(updated))) {
    problems.push(`meta.updated must be a date, found ${JSON.stringify(updated)}`)
  }
  list.forEach((entry, i) => {
    const where = `entry ${i + 1}${entry && entry.name ? ` (${entry.name})` : ''}`
    if (!entry || typeof entry !== 'object') {
      problems.push(`${where}: not an object`)
      return
    }
    if (typeof entry.status !== 'string' || !entry.status.trim()) {
      problems.push(`${where}: status is missing`)
    }
    if (typeof entry.url !== 'string' || !/^https:\/\//.test(entry.url)) {
      problems.push(`${where}: url must be an https URL`)
    }
  })
  return problems
}

function runSelfTest() {
  const ok = {
    meta: { updated: '2026-12-29' },
    opportunities: [{ name: 'A', url: 'https://a.example/', status: 'live' }],
  }
  const cases = [
    ['a well-shaped registry passes', () => registryProblems(ok).length, 0],
    ['an entry with no status fails', () => registryProblems({ ...ok, opportunities: [{ name: 'A', url: 'https://a.example/' }] }).length, 1],
    ['an entry with a non-https url fails', () => registryProblems({ ...ok, opportunities: [{ name: 'A', url: 'a.example', status: 'live' }] }).length, 1],
    ['an empty list fails', () => registryProblems({ meta: {}, opportunities: [] }).length, 1],
    ['a status nobody has used yet still passes: the check does not police meaning', () => registryProblems({ ...ok, opportunities: [{ name: 'A', url: 'https://a.example/', status: 'brand_new_status' }] }).length, 0],
  ]
  let failed = 0
  for (const [name, fn, want] of cases) {
    const got = fn()
    const okCase = got === want
    if (!okCase) failed++
    console.log(`${okCase ? 'PASS' : 'FAIL'}  ${name} (expected ${want}, got ${got})`)
  }
  console.log(failed ? `backlink registry self-test: FAILED ${failed}` : `backlink registry self-test: OK, ${cases.length} cases`)
  process.exit(failed ? 1 : 0)
}

if (SELF_TEST) runSelfTest()

let data
try {
  data = JSON.parse(readFileSync(FILE, 'utf8'))
} catch (error) {
  console.error(`backlink-registry: could not read data/backlink-opportunities.json: ${error.message}`)
  process.exit(1)
}

const problems = registryProblems(data)
for (const p of problems) console.log(`BACKLINK REGISTRY  ${p}`)
const count = Array.isArray(data.opportunities) ? data.opportunities.length : 0
console.log(
  problems.length
    ? `backlink-registry: FAILED - ${problems.length} problem(s) in ${count} entries`
    : `backlink-registry: OK - ${count} entries, each with a status and an https URL (record only: nothing reads this file)`
)
process.exit(problems.length ? 1 : 0)
