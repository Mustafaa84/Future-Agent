/**
 * Reading dates: the date a meta description claims the prices were read, and
 * the date the article's own reading sentence gives.
 *
 * Why this exists. On 28 December four published pages carried a meta
 * description naming an earlier reading pass than the body: 18 December in the
 * meta against 23 December in the body on best-ai-automation-tools-small-business,
 * 10 against 18 on best-ai-chatbot-small-business, 19 against 23 on
 * chatgpt-vs-gemini, 16 against 23 on how-to-compare-ai-automation-tools. Every
 * one was a value written at an earlier pass and never refreshed when the page
 * was re-read. The date line, the methodology sentence, the sources block and
 * the meta description all claim to say when the prices were read, and nothing
 * kept them in agreement.
 *
 * This is the shared rule. The admin save path (src/app/admin/blog/actions.ts)
 * refuses a save that would publish a disagreement, and scripts/check-meta-dates.mjs
 * runs the same function over the whole table for the pages that predate it.
 * Both import this file, so the wording the editor sees and the line the sweep
 * prints cannot drift apart.
 *
 * Three rules, each of which exists because a page would otherwise be refused
 * for being honest:
 *   1. A body may state a primary reading date AND a later re-read ("n8n's were
 *      re-read on 19 December 2026"). The meta has to be allowed to match the
 *      primary: ai-automation-agency and n8n-workflows both do this.
 *   2. A meta description with no date is a pass, never a failure. Thirteen of
 *      twenty-three published pages carry no date in the meta.
 *   3. A reading sentence that says "that day" or "the date above" is refused at
 *      save time, because it is ambiguous to a guard and to a reader, and it goes
 *      stale the moment the date line moves. The sweep still resolves it, so a
 *      page that predates the rule is reported rather than broken.
 */

const MONTHS = [
  'january', 'february', 'march', 'april', 'may', 'june',
  'july', 'august', 'september', 'october', 'november', 'december',
]

const DAY_FIRST = /(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})/
const MONTH_FIRST = /([A-Za-z]+)\s+(\d{1,2}),?\s+(\d{4})/

/**
 * A date written "18 December 2026" or "December 18, 2026", as UTC midnight.
 * @param {string} text
 * @returns {{ day:number, month:number, year:number, iso:string, text:string } | null}
 */
export function parseDate(text) {
  if (!text) return null
  let day, monthName, year
  const a = DAY_FIRST.exec(text)
  if (a) {
    day = Number(a[1]); monthName = a[2]; year = Number(a[3])
  } else {
    const b = MONTH_FIRST.exec(text)
    if (!b) return null
    monthName = b[1]; day = Number(b[2]); year = Number(b[3])
  }
  const month = MONTHS.indexOf(monthName.toLowerCase())
  if (month < 0 || !day || day > 31) return null
  const date = new Date(Date.UTC(year, month, day))
  if (Number.isNaN(date.getTime())) return null
  return {
    day, month, year,
    iso: date.toISOString().slice(0, 10),
    text: `${day} ${MONTHS[month][0].toUpperCase()}${MONTHS[month].slice(1)} ${year}`,
  }
}

/**
 * The first date in a string, which is the reading date a meta description
 * carries: "…Prices read 18 December 2026."
 * @param {string} text
 */
export function firstDate(text) {
  if (!text) return null
  const plain = String(text).replace(/<[^>]+>/g, ' ')
  const a = DAY_FIRST.exec(plain)
  const b = MONTH_FIRST.exec(plain)
  const candidate =
    a && (!b || a.index <= b.index) ? a[0] : b ? b[0] : null
  return candidate ? parseDate(candidate) : null
}

const VAGUE = /\bthat day\b|the date above|same day\b/i
const READ_CLAUSE = /read[^.]{0,160}?\son\s+((?:\d{1,2}\s+[A-Za-z]+\s+\d{4})|(?:[A-Za-z]+\s+\d{1,2},?\s+\d{4}))/gi
const DATE_LINE = /Last updated\s+(\d{1,2}\s+[A-Za-z]+\s+\d{4})/i

/**
 * What the article body says about reading dates.
 *
 * Only the date-line paragraph is read: the paragraph that opens "Last updated
 * …". Dates further down (a help page "updated 10 December 2026, read 16
 * December 2026") are citation dates, not the page's own claim, and treating
 * them as the page's claim is the mistake the date gate avoided in the morning.
 *
 * @param {string} html
 * @returns {{ dateLine:{day:number,month:number,year:number,iso:string,text:string}|null,
 *             primary:ReturnType<typeof parseDate>,
 *             reread:ReturnType<typeof parseDate>,
 *             vague:string|null }}
 */
export function bodyReadingDates(html) {
  const plain = String(html || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
  const lineMatch = DATE_LINE.exec(plain)
  const dateLine = lineMatch ? parseDate(lineMatch[1]) : null

  // The paragraph from "Last updated" to the third sentence after it, which is
  // where the reading clause sits on every page that has one.
  let paragraph = ''
  if (lineMatch) {
    const start = lineMatch.index
    const rest = plain.slice(start)
    const sentences = rest.split('. ')
    paragraph = sentences.slice(0, 4).join('. ')
  }

  const dates = []
  READ_CLAUSE.lastIndex = 0
  let m
  while ((m = READ_CLAUSE.exec(paragraph)) !== null) {
    const parsed = parseDate(m[1])
    if (parsed) dates.push(parsed)
  }
  // A page may state a primary reading date and a later re-read of one vendor
  // ("n8n's were re-read on 19 December 2026; every other price ... read ... on
  // 18 December 2026"). Both are true reading dates for this page, so the meta
  // is allowed to name either; `dates` keeps them all and the caller compares
  // against the set.
  const rereadIdx = dates.findIndex((d, i) => {
    const before = paragraph.slice(0, READ_CLAUSE.lastIndex)
    return /re-read\s*$/i.test(paragraph.slice(Math.max(0, paragraph.indexOf(d.text) - 12), paragraph.indexOf(d.text)))
  })
  const primary = dates.find((d, i) => i !== rereadIdx) || dates[0] || null
  const reread = rereadIdx >= 0 ? dates[rereadIdx] : null

  const vagueMatch = VAGUE.exec(paragraph)

  return {
    dateLine,
    dates,
    primary,
    reread,
    vague: vagueMatch ? vagueMatch[0] : null,
  }
}

/**
 * The one rule both callers use.
 *
 * @param {{ content?:string, metaDescription?:string }} page
 * @returns {{
 *   state: 'no-meta-date'|'agrees'|'disagrees'|'meta-only'|'vague',
 *   metaDate: ReturnType<typeof parseDate>,
 *   bodyDate: ReturnType<typeof parseDate>,
 *   message: string|null
 * }}
 */
export function readingDateReport(page) {
  const metaDate = firstDate(page.metaDescription || '')
  const body = bodyReadingDates(page.content || '')
  const bodyDate = body.primary || (body.dateLine && body.vague ? body.dateLine : null)
  const allBodyDates = body.dates && body.dates.length ? body.dates : bodyDate ? [bodyDate] : []

  if (!metaDate) {
    return { state: 'no-meta-date', metaDate: null, bodyDate, message: null }
  }
  if (body.vague && bodyDate && metaDate.iso !== bodyDate.iso) {
    return {
      state: 'vague',
      metaDate,
      bodyDate,
      message:
        `Save blocked: the meta description says the prices were read on ${metaDate.text}, ` +
        `but the article's reading sentence says "${body.vague}", which points at the date line ` +
        `(${bodyDate.text}). Write the date out in the article - "read ... on ${metaDate.text}" - ` +
        `so the sentence and the meta description name the same day.`,
    }
  }
  if (body.vague) {
    return {
      state: 'vague',
      metaDate,
      bodyDate,
      message:
        `Save blocked: the article's reading sentence says "${body.vague}" instead of a date. ` +
        `Write the date out in the article - "read ... on ${metaDate.text}" - so the sentence ` +
        `and the meta description can be compared.`,
    }
  }
  if (!bodyDate) {
    return {
      state: 'meta-only',
      metaDate,
      bodyDate: null,
      message:
        `Save blocked: the meta description says the prices were read on ${metaDate.text}, ` +
        `and the article never says when. Add the reading date to the article's own sentence ` +
        `- "read ... on ${metaDate.text}" - so the page shows what the meta description claims.`,
    }
  }
  if (allBodyDates.some((d) => d.iso === metaDate.iso)) {
    return { state: 'agrees', metaDate, bodyDate, message: null }
  }
  if (metaDate.iso !== bodyDate.iso) {
    return {
      state: 'disagrees',
      metaDate,
      bodyDate,
      message:
        `Save blocked: the meta description says the prices were read on ${metaDate.text}, ` +
        `but the article says ${bodyDate.text}. Change one of them so both name the same day: ` +
        `the meta description field, or the reading sentence in the article body.`,
    }
  }
  return { state: 'agrees', metaDate, bodyDate, message: null }
}
