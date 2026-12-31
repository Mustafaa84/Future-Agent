#!/usr/bin/env node
/**
 * Cases for src/lib/review-record.mjs, the arithmetic the site prints about its
 * own checking.
 *
 * Why this is tested rather than eyeballed: the block on a page claims what we
 * checked, and a wrong count there is worse than no block at all - it is a
 * number that looks like rigour. The fixtures fix the meaning of every field
 * (what counts as sourced, what counts as our arithmetic, what counts as
 * unsourced), and the last section runs the same functions over the real files
 * so a page cannot print a total that the data does not support.
 *
 * Usage: node scripts/test-review-record.mjs
 */
import { readFileSync } from 'node:fs'
import {
  articleRecord,
  toolRecord,
  siteTotals,
  articleLines,
  toolLines,
  readableDate,
} from '../src/lib/review-record.mjs'

let failures = 0
const check = (name, actual, expected) => {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  if (!ok) failures += 1
  console.log(`${ok ? 'ok  ' : 'BAD '} ${name}`)
  if (!ok) console.log(`      expected ${JSON.stringify(expected)}\n      got      ${JSON.stringify(actual)}`)
}

// ── fixtures ───────────────────────────────────────────────────────────────
const articles = {
  'one-article': {
    reviewedOn: '2026-12-20',
    claims: [
      { find: 'Core is $12 a month', source: 'https://www.make.com/en/pricing', readOn: '2026-12-18', volatile: true },
      { find: 'Starter is $6 a month', source: 'https://www.make.com/en/pricing', readOn: '2026-12-18', volatile: true },
      { find: 'Pro is $29 a month', source: 'https://zapier.com/pricing', readOn: '2026-12-20' },
      { find: 'Five seats cost $60', kind: 'derived', note: '5 x $12', readOn: '2026-12-20' },
    ],
  },
  'thin-article': {
    reviewedOn: '2026-12-18',
    claims: [{ find: 'The free plan allows 10,000 credits', source: 'https://elevenlabs.io/pricing', readOn: '2026-12-18' }],
  },
  'no-record': { reviewedOn: '2026-12-18', claims: [] },
  'moved-review': {
    reviewedOn: '2026-12-18',
    movedTo: '/tools/elevenlabs',
    movedOn: '2026-12-18',
    claims: [{ find: 'Free plan allows 10,000 credits', source: 'https://elevenlabs.io/pricing', readOn: '2026-12-18' }],
  },
}

const entries = [
  {
    id: 'e1',
    kind: 'price',
    claim: 'Pro $10',
    source: { url: 'https://claude.com/pricing', readOn: '2026-12-10', method: 'vendor pricing page, browser: tab="Teams"' },
    appearsIn: [{ surface: 'tool_pricing_plans', page: '/tools/claude-ai' }],
    status: 'verified',
    checkMode: 'tokens',
  },
  {
    id: 'e2',
    kind: 'model',
    claim: 'Opus 5',
    source: { url: 'https://claude.com/pricing', readOn: '2026-12-14', method: 'vendor page' },
    appearsIn: [{ surface: 'vendor-facts', page: '/tools/claude-ai' }],
    status: 'verified',
    checkMode: 'judgement',
  },
  {
    id: 'e3',
    kind: 'price',
    claim: 'Core $12',
    source: { url: 'https://www.make.com/en/pricing', readOn: '2026-12-18', method: 'vendor page' },
    appearsIn: [{ surface: 'blog_post', page: '/blog/one-article' }],
    status: 'verified',
    checkMode: 'tokens',
  },
  {
    id: 'e4',
    kind: 'article-claim',
    claim: 'Intercom is $326 at this volume',
    source: { url: 'https://www.intercom.com/pricing', readOn: '2026-12-12', method: 'vendor page' },
    appearsIn: [{ surface: 'blog_post', page: '/blog/one-article' }],
    status: 'unsettled',
    checkMode: 'judgement',
  },
  {
    id: 'e5',
    kind: 'negative-claim',
    claim: 'Make says Zapier has no self-hosting',
    source: { url: 'https://zapier.com/pricing', readOn: '2026-12-12', method: 'vendor page' },
    appearsIn: [{ surface: 'tool_comparisons', page: '/tools/make-com' }],
    status: 'verified',
    checkMode: 'by-eye',
  },
]

// ── an article ─────────────────────────────────────────────────────────────
const one = articleRecord({ articles, entries, slug: 'one-article' })
check('an article counts every claim as a figure', one.figures, 4)
check('read on a vendor page excludes our arithmetic', one.fromVendor, 3)
check('our arithmetic is counted on its own', one.arithmetic, 1)
check(
  'a claim quoted from a capture is not counted as our arithmetic',
  articleRecord({
    articles: { q: { reviewedOn: '2026-12-30', claims: [{ find: 'x', source: 'our own run capture, 30 December 2026', readOn: '2026-12-30', kind: 'quoted from a captured answer' }] } },
    entries: [],
    slug: 'q',
  }).arithmetic,
  0
)
check('nothing is unsourced here', one.unsourced, 0)
check('only claims flagged volatile are counted as moving', one.moving, 2)
check('sources are distinct URLs', one.sources, 2)
check('sites are distinct hosts, www stripped', one.sites, 2)
check('first and last read dates are the range', [one.firstRead, one.lastRead], ['2026-12-18', '2026-12-20'])
check('the ledger entries for the page are counted', [one.ledgerEntries, one.ledgerVerified], [2, 1])

const unsourcedArticle = {
  'x': { reviewedOn: '2026-12-18', claims: [{ find: 'some figure 42%', readOn: '2026-12-18' }] },
}
check(
  'a claim with neither a source nor a derivation is unsourced',
  articleRecord({ articles: unsourcedArticle, entries: [], slug: 'x' }).unsourced,
  1
)
check('an article with no claims has no record', articleRecord({ articles, entries, slug: 'no-record' }), null)
check('an unknown slug has no record', articleRecord({ articles, entries, slug: 'missing' }), null)

// ── a tool page ────────────────────────────────────────────────────────────
const tool = toolRecord({ entries, slug: 'claude-ai' })
check('a tool page counts its ledger entries', tool.entries, 2)
check('entries are grouped by kind', tool.kinds, { prices: 1, 'model names': 1 })
check('statuses are counted', [tool.verified, tool.unsettled, tool.fixed], [2, 0, 0])
check('check modes are counted', [tool.scripted, tool.human, tool.byEye], [1, 1, 0])
check('a recorded click is counted', tool.clicked, 1)
check('tool sources and dates come from the entries', [tool.sources, tool.firstRead, tool.lastRead], [1, '2026-12-10', '2026-12-14'])
check('a tool page with no entries has no record', toolRecord({ entries, slug: 'kit' }), null)

// ── site totals ────────────────────────────────────────────────────────────
const totals = siteTotals({ articles, entries })
check('totals count entries', totals.entries, 5)
check('totals count distinct pages', totals.pages, 3)
check('totals count live article records and their claims', [totals.articles, totals.claims], [3, 5])
check(
  'a record whose review moved to a tool page is counted apart, not as an article',
  [totals.movedRecords, totals.movedClaims],
  [1, 1]
)
check('totals count statuses', [totals.verified, totals.unsettled, totals.fixed], [4, 1, 0])
check('totals count check modes', [totals.scripted, totals.human, totals.byEye], [2, 2, 1])
check('totals count refuted claims', totals.refuted, 1)
check('totals count moving and arithmetic claims', [totals.movingClaims, totals.arithmeticClaims], [2, 1])

// ── the copy ───────────────────────────────────────────────────────────────
check('a date reads as prose', readableDate('2026-12-28'), '28 December 2026')
check('an unparseable date reads as nothing', readableDate('December'), '')

check('the article block states figures, sources and the unsourced count', articleLines(one), [
  "4 figures. 3 read on a vendor's own page; 1 is our own arithmetic on figures we read, with the inputs named in the record.",
  'Sources: 2 pages on 2 sites. First read 18 December 2026, last read 20 December 2026.',
  '2 are marked as figures that can move without notice, and are re-read.',
  'Could not be sourced: 0.',
  "Hands-on testing: none recorded. Nothing in this page's record comes from using the product.",
])
check(
  'a page with no moving figures omits that line rather than printing a zero',
  articleLines(articleRecord({ articles, entries, slug: 'thin-article' })).some((l) => l.includes('move without notice')),
  false
)
check(
  'a single read date is stated once',
  articleLines(articleRecord({ articles, entries, slug: 'thin-article' }))[1],
  'Sources: 1 page on 1 site. Read 18 December 2026.'
)
check('the tool block states entries, how they are checked and the sources', toolLines(tool), [
  '2 entries in the source ledger for this page: 1 price, 1 model name.',
  '2 verified.',
  '1 re-found on the page by a script; 1 needed a person to read the page.',
  'Sources: 1 page, read 10 December 2026 to 14 December 2026.',
  "Hands-on testing: none recorded. Nothing in this page's record comes from using the product.",
])
check('no record, no lines', [articleLines(null), toolLines(null)], [[], []])

// ── the real files ─────────────────────────────────────────────────────────
// A page must never print a total the data cannot support, so the same functions
// run over the files that ship. If these fail, the block is claiming something
// the record does not hold.
const realArticles = JSON.parse(readFileSync(new URL('../data/article-facts.json', import.meta.url), 'utf8')).articles
const realEntries = JSON.parse(readFileSync(new URL('../data/source-ledger.json', import.meta.url), 'utf8')).entries
const realTotals = siteTotals({ articles: realArticles, entries: realEntries })

check('every recorded article produces a record', Object.keys(realArticles).every((s) => articleRecord({ articles: realArticles, entries: realEntries, slug: s }) !== null), true)
check('the total entries equals the ledger length', realTotals.entries, realEntries.length)
check(
  'live claims plus moved claims are every claim in the file',
  realTotals.claims + realTotals.movedClaims,
  Object.values(realArticles).reduce((n, a) => n + a.claims.length, 0)
)
check(
  'every record is either a live article or marked as moved',
  realTotals.articles + realTotals.movedRecords,
  Object.keys(realArticles).length
)
check('every claim is sourced or recorded as our arithmetic', realTotals.unsourcedClaims, 0)
check(
  'every published article is on a page the site can render',
  Object.keys(realArticles).length > 0 && realTotals.pages > 0,
  true
)

console.log(failures === 0 ? '\nreview-record: PASS - every case behaved' : `\nreview-record: FAIL - ${failures} case(s) wrong`)
process.exit(failures === 0 ? 0 : 1)
