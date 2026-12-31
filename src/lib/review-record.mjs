/**
 * The review arithmetic: what we actually checked for one page, computed from
 * the two records we keep, never typed by a person.
 *
 *   data/article-facts.json   what each published article claims, with the
 *                             source URL and the date each claim was read
 *   data/source-ledger.json   the same for tool pages (and for a share of the
 *                             articles), one entry per claim with the page it
 *                             appears on, how it is re-checked, and its status
 *
 * The rule this file exists to keep: every number the site prints about its own
 * checking is a count over these files. A number that cannot be counted does not
 * get printed. There is no "removed" count here because neither file records a
 * removal, and inventing one would be the exact failure this block is meant to
 * prevent - a figure that looks like rigour and is decoration.
 *
 * Pure functions over parsed data, so scripts/test-review-record.mjs can run
 * them against fixtures without a build.
 */

const KIND_LABELS = {
  price: 'prices',
  plan: 'plan prices',
  limit: 'limits',
  model: 'model names',
  claim: 'claims',
  'tool-claim': 'tool claims',
  'article-claim': 'article claims',
  'negative-claim': 'claims we checked and found untrue',
}

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
]

/** '2026-12-28' -> '28 December 2026'. Returns '' for anything unparseable. */
export function readableDate(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''))
  if (!m) return ''
  const [, y, mo, d] = m
  const month = MONTHS[Number(mo) - 1]
  if (!month) return ''
  return `${Number(d)} ${month} ${y}`
}

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`

/** 'limits' -> 'limit', 'model names' -> 'model name'. Only the last word. */
const singular = (label) =>
  label
    .split(' ')
    .map((word, i, all) => (i === all.length - 1 && word.endsWith('s') && !word.endsWith('ss') ? word.slice(0, -1) : word))
    .join(' ')

const hostOf = (url) => {
  try {
    return new URL(url).hostname.replace(/^www\./, '').toLowerCase()
  } catch {
    return ''
  }
}

/** Ledger entries whose record places them on this page. */
export function entriesForPage(entries, page) {
  return (entries || []).filter((e) => (e.appearsIn || []).some((a) => a.page === page))
}

/**
 * One article, from data/article-facts.json.
 *
 * `unsourced` is the strict count: a claim with neither a source URL nor a
 * recorded derivation. A claim that is our own arithmetic carries its inputs in
 * the record, so it is not an unsourced claim; it is a derived one.
 */
export function articleRecord({ articles, entries, slug }) {
  const entry = articles && articles[slug]
  if (!entry || !Array.isArray(entry.claims) || entry.claims.length === 0) return null

  const claims = entry.claims
  // A source that is a URL is a page somebody read. A source that is not a URL
  // is our own record - a run log, a timing we took - and it is counted apart,
  // because "read on a vendor's own page" must not cover a figure we measured.
  const sourced = claims.filter((c) => c.source && /^https?:\/\//i.test(c.source))
  const own = claims.filter((c) => c.source && !/^https?:\/\//i.test(c.source))
  // `kind` marks a claim that is not a figure read off a page, and the page's
  // block only calls our arithmetic arithmetic. A claim quoted from a captured
  // answer, or a figure we wrote into a prompt, is neither: counting those as
  // arithmetic made the comparison page claim 11 sums it never did.
  const derived = claims.filter((c) => c.kind && /arithmetic|derived|worked example/i.test(c.kind))
  const moving = claims.filter((c) => c.volatile === true)
  const reads = claims.map((c) => c.readOn).filter(Boolean).sort()
  const urls = [...new Set(sourced.map((c) => c.source))]
  const hosts = [...new Set(urls.map(hostOf).filter(Boolean))]
  const unsourced = claims.filter((c) => !c.source && !c.kind).length
  const ledger = entriesForPage(entries, `/blog/${slug}`)


  return {
    kind: 'article',
    slug,
    figures: claims.length,
    fromVendor: sourced.length,
    arithmetic: derived.length,
    unsourced,
    moving: moving.length,
    sources: urls.length,
    sites: hosts.length,
    firstRead: reads[0] || '',
    lastRead: reads[reads.length - 1] || '',
    reviewedOn: entry.reviewedOn || '',
    ledgerEntries: ledger.length,
    ledgerVerified: ledger.filter((e) => e.status === 'verified').length,
    handsOn: own.length,
    handsOnDate: own.map((c) => c.readOn).filter(Boolean).sort().pop() || '',
  }
}

/** One tool page, from data/source-ledger.json. Null when the page has no record. */
export function toolRecord({ entries, slug }) {
  const page = `/tools/${slug}`
  const onPage = entriesForPage(entries, page)
  if (!onPage.length) return null

  const urls = [...new Set(onPage.map((e) => e.source && e.source.url).filter(Boolean))]
  const hosts = [...new Set(urls.map(hostOf).filter(Boolean))]
  const reads = onPage.map((e) => e.source && e.source.readOn).filter(Boolean).sort()
  const kinds = {}
  for (const e of onPage) {
    const label = KIND_LABELS[e.kind] || e.kind
    kinds[label] = (kinds[label] || 0) + 1
  }

  return {
    kind: 'tool',
    slug,
    entries: onPage.length,
    kinds,
    verified: onPage.filter((e) => e.status === 'verified').length,
    unsettled: onPage.filter((e) => e.status === 'unsettled').length,
    fixed: onPage.filter((e) => e.status === 'fixed').length,
    scripted: onPage.filter((e) => e.checkMode === 'tokens').length,
    human: onPage.filter((e) => e.checkMode === 'judgement').length,
    byEye: onPage.filter((e) => e.checkMode === 'by-eye').length,
    clicked: onPage.filter((e) => /browser:/.test((e.source && e.source.method) || '')).length,
    sources: urls.length,
    sites: hosts.length,
    firstRead: reads[0] || '',
    lastRead: reads[reads.length - 1] || '',
  }
}

/** The site-wide totals, for /how-we-check. */
export function siteTotals({ articles, entries }) {
  // A record with movedTo describes a review that now lives on a tool page: the
  // three drafts of 18 December were written straight onto /tools/elevenlabs,
  // /tools/murf and /tools/se-ranking and never were blog posts. Counting their
  // claims here would double-count them against the ledger entries for those
  // tool pages, and would claim more live article pages than exist.
  const all = Object.values(articles || {})
  const art = all.filter((a) => !a.movedTo)
  const moved = all.filter((a) => a.movedTo)
  const claims = art.flatMap((a) => a.claims || [])
  const pages = new Set()
  for (const e of entries || []) {
    for (const a of e.appearsIn || []) if (a.page) pages.add(a.page)
  }

  return {
    entries: (entries || []).length,
    pages: pages.size,
    articles: art.length,
    claims: claims.length,
    movedRecords: moved.length,
    movedClaims: moved.flatMap((a) => a.claims || []).length,
    verified: (entries || []).filter((e) => e.status === 'verified').length,
    unsettled: (entries || []).filter((e) => e.status === 'unsettled').length,
    fixed: (entries || []).filter((e) => e.status === 'fixed').length,
    scripted: (entries || []).filter((e) => e.checkMode === 'tokens').length,
    human: (entries || []).filter((e) => e.checkMode === 'judgement').length,
    byEye: (entries || []).filter((e) => e.checkMode === 'by-eye').length,
    clicked: (entries || []).filter((e) => /browser:/.test((e.source && e.source.method) || '')).length,
    refuted: (entries || []).filter((e) => e.kind === 'negative-claim').length,
    movingClaims: claims.filter((c) => c.volatile === true).length,
    arithmeticClaims: claims.filter((c) => c.kind).length,
    unsourcedClaims: claims.filter((c) => !c.source && !c.kind).length,
  }
}

/**
 * The lines the block prints, as plain strings, so the copy is testable and the
 * component only decides layout. A line is omitted when its number is zero,
 * except the two that must always be stated: how many figures, and whether
 * anything came from a hands-on test.
 */
export function articleLines(record) {
  if (!record) return []
  const lines = []

  const arithmetic = record.arithmetic
    ? `; ${record.arithmetic} ${record.arithmetic === 1 ? 'is' : 'are'} our own arithmetic on figures we read, with the inputs named in the record`
    : ''
  const own = record.handsOn ? `; ${record.handsOn} come from our own run, recorded in the run log` : ''
  lines.push(`${record.figures} figures. ${record.fromVendor} read on a vendor's own page${own}${arithmetic}.`)

  const read =
    record.firstRead && record.lastRead && record.firstRead !== record.lastRead
      ? `First read ${readableDate(record.firstRead)}, last read ${readableDate(record.lastRead)}.`
      : `Read ${readableDate(record.lastRead)}.`
  lines.push(`Sources: ${plural(record.sources, 'page', 'pages')} on ${plural(record.sites, 'site', 'sites')}. ${read}`)

  if (record.moving) {
    lines.push(`${record.moving} are marked as figures that can move without notice, and are re-read.`)
  }
  lines.push(`Could not be sourced: ${record.unsourced}.`)
  if (record.handsOn) {
    const when = readableDate(record.handsOnDate)
    lines.push(
      `Hands-on: our own run${when ? ` on ${when}` : ''}. The timings, counts and screenshots on this page come from it; the rest is the vendor's own published figures.`
    )
  } else {
    lines.push('Hands-on testing: none recorded. Nothing in this page\'s record comes from using the product.')
  }

  return lines
}

export function toolLines(record) {
  if (!record) return []
  const lines = []

  const kinds = Object.entries(record.kinds)
    .sort((a, b) => b[1] - a[1])
    .map(([label, n]) => `${n} ${n === 1 ? singular(label) : label}`)
    .join(', ')
  lines.push(`${record.entries} entries in the source ledger for this page: ${kinds}.`)

  const status = []
  if (record.verified) status.push(`${record.verified} verified`)
  if (record.unsettled) status.push(`${record.unsettled} unsettled`)
  if (record.fixed) status.push(`${record.fixed} corrected after a re-read`)
  if (status.length) lines.push(`${status.join(', ')}.`)

  const how = []
  if (record.scripted) how.push(`${record.scripted} re-found on the page by a script`)
  if (record.human) how.push(`${record.human} needed a person to read the page`)
  if (record.byEye) how.push(`${record.byEye} read by eye only`)
  if (how.length) lines.push(`${how.join('; ')}.`)

  const read =
    record.firstRead && record.lastRead && record.firstRead !== record.lastRead
      ? `read ${readableDate(record.firstRead)} to ${readableDate(record.lastRead)}`
      : `read ${readableDate(record.lastRead)}`
  lines.push(`Sources: ${plural(record.sources, 'page', 'pages')}, ${read}.`)
  lines.push('Hands-on testing: none recorded. Nothing in this page\'s record comes from using the product.')

  return lines
}
