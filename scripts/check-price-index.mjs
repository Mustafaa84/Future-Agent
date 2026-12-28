#!/usr/bin/env node
/**
 * The AI tool pricing index: schema, arithmetic, dates, and the freeze.
 *
 * Why this exists. /ai-tool-pricing-index is the one asset on the site nobody
 * else has: every price read from the vendor's own page, with the date it was
 * read. That only holds if three things are true, and this script is where all
 * three are enforced.
 *
 *   1. Every row is complete and says what it is. A row names the vendor, the
 *      exact plan, the billing period, the currency view it was read from, the
 *      headline price, the per-month price when billed annually, the unit and
 *      its size, what counts as one unit in the vendor's own terms, the overage
 *      or the exact sentence "no overage: the next tier up", the effective price
 *      at a common workload with its arithmetic, the free tier in the same unit,
 *      the source URL and the date read.
 *
 *   2. The dates are true. The hub's "as of" date is the newest read date in the
 *      table, never older and never in the future. A pricing index whose own date
 *      is wrong is the one error a writer would never forgive, and the site has
 *      already published a date in the future once.
 *
 *   3. A published month cannot change. Each month is a file under
 *      data/price-index/, and data/price-index/manifest.json holds the sha256 of
 *      its canonical JSON. A month in the manifest must still hash to the same
 *      value: if someone edits a frozen entry, this fails at the edit, naming the
 *      file, rather than at the build three steps later.
 *
 * The hash is over canonical JSON - keys sorted, no whitespace - so a formatting
 * change is not a content change. The self-test covers exactly that case.
 *
 * Usage:
 *   node scripts/check-price-index.mjs
 *   node scripts/check-price-index.mjs --self-test
 *   node scripts/check-price-index.mjs --publish 2026-12   write the manifest entry for this month
 *   node scripts/check-price-index.mjs --dir /path/to/price-index
 */
import { readFileSync, readdirSync, writeFileSync, existsSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const args = process.argv.slice(2)
const SELF_TEST = args.includes('--self-test')
const publishIdx = args.indexOf('--publish')
const PUBLISH = publishIdx > -1 ? args[publishIdx + 1] : null
const dirIdx = args.indexOf('--dir')
const DIR = dirIdx > -1 ? args[dirIdx + 1] : fileURLToPath(new URL('../data/price-index', import.meta.url))

const NO_OVERAGE = 'no overage: the next tier up'
const RANKING_WORDS = [
  'cheapest', 'best value', 'best-value', 'most affordable', 'lowest price',
  'winner', 'ranked', 'ranking', '#1', 'number one', 'beats on price',
]
const REQUIRED = [
  'vendor', 'plan', 'billingPeriod', 'currencyView', 'headlinePrice',
  'annualMonthlyPrice', 'unit', 'unitSize', 'unitDefinition', 'overage',
  'effectivePrice', 'freeTier', 'sourceUrl', 'readOn',
]

/** Stable JSON: keys sorted at every level, no whitespace. */
export function canonical(value) {
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']'
  if (value && typeof value === 'object') {
    return '{' + Object.keys(value).sort().map((k) => JSON.stringify(k) + ':' + canonical(value[k])).join(',') + '}'
  }
  return JSON.stringify(value)
}

export function hashOf(value) {
  return createHash('sha256').update(canonical(value), 'utf8').digest('hex')
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const MONTH_RE = /^\d{4}-\d{2}$/

function isDate(s) {
  if (typeof s !== 'string' || !DATE_RE.test(s)) return false
  const d = new Date(s + 'T00:00:00Z')
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s
}

function today() {
  return new Date().toISOString().slice(0, 10)
}

function monthOf(dateStr) {
  return dateStr.slice(0, 7)
}

/**
 * Everything wrong with one month file, as strings a person can act on.
 * @param {any} file
 * @param {{ today?: string, nowMonth?: string }} [opts]
 */
export function fileProblems(file, opts = {}) {
  const todayStr = opts.today || today()
  const nowMonth = opts.nowMonth || monthOf(todayStr)
  const problems = []

  if (!file || typeof file !== 'object') return ['the file is not an object']
  if (!MONTH_RE.test(String(file.month || ''))) problems.push(`month must be YYYY-MM, found ${JSON.stringify(file.month)}`)
  if (!isDate(file.asOf)) problems.push(`asOf must be a real date YYYY-MM-DD, found ${JSON.stringify(file.asOf)}`)
  if (!Array.isArray(file.rows) || file.rows.length === 0) {
    problems.push('rows must be a non-empty array')
    return problems
  }

  file.rows.forEach((row, i) => {
    const where = `row ${i + 1}${row && row.plan ? ` (${row.vendor || '?'} ${row.plan})` : ''}`
    for (const field of REQUIRED) {
      if (row[field] === undefined || row[field] === null || row[field] === '') {
        problems.push(`${where}: ${field} is missing`)
      }
    }
    if (row.overage !== undefined && row.overage !== NO_OVERAGE && typeof row.overage !== 'string') {
      problems.push(`${where}: overage must be a description or exactly "${NO_OVERAGE}"`)
    }
    if (typeof row.overage === 'string' && /no overage/i.test(row.overage) && row.overage !== NO_OVERAGE) {
      problems.push(`${where}: overage says no overage but not in the agreed words - use exactly "${NO_OVERAGE}"`)
    }
    if (!isDate(row.readOn)) problems.push(`${where}: readOn must be a real date, found ${JSON.stringify(row.readOn)}`)
    if (typeof row.sourceUrl !== 'string' || !/^https:\/\//.test(row.sourceUrl)) {
      problems.push(`${where}: sourceUrl must be an https URL`)
    }
    if (typeof row.unitSize !== 'number' || !(row.unitSize > 0)) {
      problems.push(`${where}: unitSize must be a positive number`)
    }
    if (typeof row.headlinePrice !== 'number' || !(row.headlinePrice >= 0)) {
      problems.push(`${where}: headlinePrice must be a number`)
    }
    if (row.annualMonthlyPrice !== null && typeof row.annualMonthlyPrice !== 'number') {
      problems.push(`${where}: annualMonthlyPrice must be a number or null`)
    }
    const eff = row.effectivePrice
    if (!eff || typeof eff !== 'object') {
      problems.push(`${where}: effectivePrice must be an object with workload, amount and arithmetic`)
    } else {
      if (!eff.workload) problems.push(`${where}: effectivePrice.workload is missing`)
      if (typeof eff.amount !== 'number') problems.push(`${where}: effectivePrice.amount must be a number`)
      if (!eff.arithmetic) problems.push(`${where}: effectivePrice.arithmetic is missing`)
      if (eff.inputs) {
        const { price, units, workloadUnits } = eff.inputs
        if ([price, units, workloadUnits].every((n) => typeof n === 'number' && n > 0)) {
          const expected = Math.round((price / units) * workloadUnits * 100) / 100
          if (Math.abs(expected - eff.amount) > 0.01) {
            problems.push(
              `${where}: effectivePrice.amount is ${eff.amount} but its own inputs give ${expected} ` +
                `(${price} / ${units} x ${workloadUnits})`
            )
          }
        } else {
          problems.push(`${where}: effectivePrice.inputs must carry positive numbers price, units and workloadUnits`)
        }
      } else if (typeof eff.amount === 'number' && typeof eff.arithmetic === 'string' && !eff.arithmetic.includes(String(eff.amount))) {
        problems.push(`${where}: effectivePrice.arithmetic does not show the amount ${eff.amount}; give inputs so it can be recomputed`)
      }
    }
    const free = row.freeTier
    if (!free || typeof free !== 'object') {
      problems.push(`${where}: freeTier must be an object with unit and size`)
    } else {
      if (typeof free.size !== 'number' || free.size < 0) problems.push(`${where}: freeTier.size must be a number`)
      if (free.unit !== row.unit) problems.push(`${where}: freeTier.unit must be the same unit as the row (${row.unit})`)
    }
  })

  // The hub's date is the newest read date in the table, never older, never ahead.
  const readDates = file.rows.map((r) => r.readOn).filter(isDate).sort()
  const newest = readDates[readDates.length - 1]
  if (newest && isDate(file.asOf) && file.asOf < newest) {
    problems.push(`asOf ${file.asOf} is older than the newest read date in the table, ${newest}`)
  }
  if (isDate(file.asOf) && file.asOf > todayStr) {
    problems.push(`asOf ${file.asOf} is in the future (today is ${todayStr})`)
  }
  if (isDate(file.readOnMax) && file.readOnMax !== newest) {
    problems.push(`readOnMax says ${file.readOnMax} but the newest read date is ${newest}`)
  }
  if (MONTH_RE.test(String(file.month || '')) && monthOf(String(file.asOf)) !== file.month) {
    problems.push(`asOf ${file.asOf} is not in the file's own month ${file.month}`)
  }
  if (file.month > nowMonth) {
    problems.push(`month ${file.month} is in the future (this month is ${nowMonth})`)
  }

  // No ranking anywhere: a price index that also ranks reads as an affiliate page.
  const text = canonical(file).toLowerCase()
  for (const word of RANKING_WORDS) {
    if (text.includes(word)) problems.push(`the file contains ranking language ("${word}"); the index may not rank vendors by price`)
  }

  return problems
}

function loadMonthFiles(dir) {
  if (!existsSync(dir)) return []
  return readdirSync(dir)
    .filter((f) => MONTH_RE.test(f.replace(/\.json$/, '')) && f.endsWith('.json'))
    .sort()
    .map((f) => {
      const raw = readFileSync(path.join(dir, f), 'utf8')
      return { file: f, month: f.replace(/\.json$/, ''), data: JSON.parse(raw) }
    })
}

function loadManifest(dir) {
  const p = path.join(dir, 'manifest.json')
  if (!existsSync(p)) return { files: {} }
  return JSON.parse(readFileSync(p, 'utf8'))
}

function runSelfTest() {
  const row = {
    vendor: 'Zapier',
    plan: 'Professional',
    billingPeriod: 'annual',
    currencyView: 'USD, US list',
    headlinePrice: 19.99,
    annualMonthlyPrice: 19.99,
    unit: 'tasks',
    unitSize: 750,
    unitDefinition: 'One task per successful action; the trigger is free.',
    overage: 'per-task overage billed at the next tier rate',
    effectivePrice: { workload: '5,000 tasks a month', amount: 133.27, arithmetic: '19.99 / 750 x 5,000', inputs: { price: 19.99, units: 750, workloadUnits: 5000 } },
    freeTier: { unit: 'tasks', size: 100 },
    sourceUrl: 'https://zapier.com/pricing',
    readOn: '2026-12-28',
  }
  const file = { month: '2026-12', asOf: '2026-12-28', rows: [row] }
  const opts = { today: '2026-12-28', nowMonth: '2026-12' }
  const cases = [
    ['a complete, dated row passes', () => fileProblems(file, opts).length, 0],
    ['the agreed no-overage sentence passes', () => fileProblems({ ...file, rows: [{ ...row, overage: NO_OVERAGE }] }, opts).length, 0],
    ['a near-miss on the no-overage sentence fails', () => fileProblems({ ...file, rows: [{ ...row, overage: 'no overage, next tier up' }] }, opts).length, 1],
    ['a missing field fails', () => fileProblems({ ...file, rows: [{ ...row, unitDefinition: undefined }] }, opts).length, 1],
    ['an as-of older than the newest read fails', () => fileProblems({ ...file, asOf: '2026-12-20' }, opts).length, 1],
    ['an as-of in the future fails', () => fileProblems({ ...file, asOf: '2026-12-29' }, opts).length, 1],
    ['arithmetic that disagrees with its inputs fails', () => fileProblems({ ...file, rows: [{ ...row, effectivePrice: { ...row.effectivePrice, amount: 100 } }] }, opts).length, 1],
    ['ranking language fails', () => fileProblems({ ...file, rows: [{ ...row, unitDefinition: 'The cheapest way to buy tasks.' }] }, opts).length, 1],
    ['a free tier in a different unit fails', () => fileProblems({ ...file, rows: [{ ...row, freeTier: { unit: 'runs', size: 100 } }] }, opts).length, 1],
    ['a month in the future fails', () => fileProblems({ ...file, month: '2027-01', asOf: '2026-12-28' }, opts).length > 0, true],
    ['canonical JSON ignores key order', () => canonical({ a: 1, b: 2 }) === canonical({ b: 2, a: 1 }), true],
    ['canonical JSON ignores whitespace differences', () => hashOf({ a: [1, 2], b: { c: 3 } }) === hashOf({ b: { c: 3 }, a: [1, 2] }), true],
  ]
  let failed = 0
  for (const [name, fn, want] of cases) {
    const got = fn()
    const ok = got === want
    if (!ok) failed++
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${name} (expected ${want}, got ${got})`)
  }
  console.log(failed ? `price-index self-test: FAILED ${failed}` : `price-index self-test: OK, ${cases.length} cases`)
  process.exit(failed ? 1 : 0)
}

if (SELF_TEST) runSelfTest()

const files = loadMonthFiles(DIR)
const manifest = loadManifest(DIR)
const todayStr = today()
const nowMonth = monthOf(todayStr)
let problems = []

if (files.length === 0) {
  console.log(`price-index: no month files in ${path.relative(process.cwd(), DIR) || DIR} yet`)
}

for (const { month, data, file } of files) {
  for (const p of fileProblems(data, { today: todayStr, nowMonth })) problems.push(`${file}: ${p}`)

  const hash = hashOf(data)
  const entry = manifest.files && manifest.files[month]
  if (PUBLISH && month === PUBLISH) {
    if (month < nowMonth) {
      problems.push(`${file}: ${month} is in the past and cannot be published or re-published`)
    } else {
      manifest.files = manifest.files || {}
      manifest.files[month] = { sha256: hash, publishedOn: todayStr, asOf: data.asOf, rows: (data.rows || []).length }
      console.log(`price-index: manifest entry written for ${month} (${hash.slice(0, 12)})`)
    }
    continue
  }
  if (entry) {
    if (entry.sha256 !== hash) {
      problems.push(
        `${file}: this month is published and has changed. Its manifest hash is ${entry.sha256.slice(0, 12)} ` +
          `and the file now hashes to ${hash.slice(0, 12)}. A published entry is frozen: put the new reading in a new ` +
          `month file instead of editing this one.`
      )
    }
  } else if (month < nowMonth) {
    problems.push(`${file}: ${month} is in the past and has no manifest entry, so nobody can tell whether it was edited after publication`)
  }
}

if (PUBLISH) {
  writeFileSync(path.join(DIR, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n')
  console.log(`price-index: manifest written (${Object.keys(manifest.files || {}).length} months)`)
}

for (const p of problems) console.log(`PRICE INDEX  ${p}`)
console.log(
  problems.length
    ? `price-index: FAILED - ${problems.length} problem(s) across ${files.length} month file(s)`
    : `price-index: OK - ${files.length} month file(s), ${files.reduce((a, f) => a + (f.data.rows || []).length, 0)} rows, ${Object.keys(manifest.files || {}).length} published and frozen`
)
process.exit(problems.length ? 1 : 0)
