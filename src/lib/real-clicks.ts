import { createAdminClient, withRetry } from '@/lib/supabase'

type Client = ReturnType<typeof createAdminClient>

/**
 * A click counted the way we would defend it in a meeting.
 *
 * affiliate_clicks holds every row the /go/ redirect ever wrote, including the
 * ten months when the route stored the Cloudflare edge address instead of the
 * visitor's (fixed 9 Dec 2026, commit 7e69085), crawler hits, our own test
 * suite, and one address that clicked a hundred times in an afternoon. The raw
 * row count is not a number of people and must never be shown as one.
 *
 * Nothing is deleted. The rules below run at read time, so the history stays
 * intact and the definition can change later without losing evidence.
 *
 * A row counts when all of these hold:
 *   1. its address is not a Cloudflare edge range (so it can be a person),
 *   2. its address is not loopback or private space (so it is not this server),
 *   3. its user agent is not a crawler, curl, a link preview or our test suite,
 *   4. it is among the first three clicks on that same page from that address
 *      that day, and among the first twenty-five from that address that day.
 *
 * Why the cap changed on 26 December. It used to be five clicks per address per
 * day, and that was the wrong instrument: mobile carriers put many real people
 * behind one address, so the sixth person to click from a shared address was
 * silently deleted, and a reader who compared four tools and clicked each one
 * was deleted too. On the last seven days it removed 177 of 439 rows, and it
 * could not say which of them were people. A per-page cap catches what the flat
 * one was for (a refresh loop or a script hammering one link) without punishing
 * a reader for browsing; the flat cap stays only as a burst guard set far above
 * any human session. The number this produces is still a floor, not a count:
 * nothing here can prove a person was there.
 *
 * A click means somebody followed a link off the site. It does not mean they
 * signed up or paid: that happens on the affiliate's side and is invisible here.
 */

// Cloudflare's published IPv4 ranges. Origin traffic behind the proxy arrives
// from these unless the route reads cf-connecting-ip.
const CLOUDFLARE_V4 = [
  '173.245.48.0/20',
  '103.21.244.0/22',
  '103.22.200.0/22',
  '103.31.4.0/22',
  '141.101.64.0/18',
  '108.162.192.0/18',
  '190.93.240.0/20',
  '188.114.96.0/20',
  '197.234.240.0/22',
  '198.41.128.0/17',
  '162.158.0.0/15',
  '104.16.0.0/13',
  '104.24.0.0/14',
  '172.64.0.0/13',
  '131.0.72.0/22',
]

// Loopback, link-local, CGNAT and RFC1918: only this machine or its network.
const PRIVATE_V4 = [
  '10.0.0.0/8',
  '172.16.0.0/12',
  '192.168.0.0/16',
  '127.0.0.0/8',
  '169.254.0.0/16',
  '100.64.0.0/10',
]

const LOCAL_V6 = new Set(['::1', '::'])

// Same test the /go/ route uses to decide a request is not a person.
const BOT_UA =
  /bot|crawl|spider|slurp|curl\/|wget|python-|headless|preview|facebookexternalhit|monitor|uptime|playwright|futureagent-e2e|serpstat|ahrefs|semrush/i

const MAX_CLICKS_PER_ADDRESS_PER_PAGE_PER_DAY = 3
const MAX_CLICKS_PER_ADDRESS_PER_DAY = 25
const PAGE_SIZE = 1000
const MAX_ROWS = 50000

function v4ToInt(ip: string): number | null {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(ip)
  if (!m) return null
  const parts = m.slice(1).map(Number)
  if (parts.some((p) => p > 255)) return null
  return ((parts[0] << 24) >>> 0) + (parts[1] << 16) + (parts[2] << 8) + parts[3]
}

function inCidr(ip: number, cidr: string): boolean {
  const [base, bitsRaw] = cidr.split('/')
  const baseInt = v4ToInt(base)
  if (baseInt === null) return false
  const bits = Number(bitsRaw)
  if (!Number.isFinite(bits) || bits < 0 || bits > 32) return false
  const mask = bits === 0 ? 0 : (0xffffffff << (32 - bits)) >>> 0
  return ((ip & mask) >>> 0) === ((baseInt & mask) >>> 0)
}

function inAnyRange(ip: number, ranges: string[]): boolean {
  for (const range of ranges) {
    if (inCidr(ip, range)) return true
  }
  return false
}

function isCloudflareEdge(ip: string): boolean {
  const asInt = v4ToInt(ip)
  return asInt === null ? false : inAnyRange(asInt, CLOUDFLARE_V4)
}

function isLocalOrPrivate(ip: string): boolean {
  if (LOCAL_V6.has(ip.toLowerCase())) return true
  const asInt = v4ToInt(ip)
  return asInt === null ? false : inAnyRange(asInt, PRIVATE_V4)
}

function isCrawler(ua: string | null): boolean {
  const value = (ua ?? '').trim()
  // A missing user agent, or the bare "Mozilla/5.0" that scanners send, is not
  // a browser that a person is reading the site in.
  if (!value) return true
  if (value === 'Mozilla/5.0') return true
  return BOT_UA.test(value)
}

export interface RealClickStats {
  total: number
  thisMonth: number
  last7Days: number
  addresses: number
  topToolsThisMonth: { slug: string; count: number }[]
  scannedRows: number
}

export interface ClickRow {
  user_ip: string | null
  user_agent: string | null
  created_at: string
  tool_slug: string | null
  tool_id?: string | null
}

/**
 * The rule itself, as one function, so every surface that shows a click number
 * calls the same code. The dashboard card used it and /admin/affiliate-links did
 * not: that page counted raw rows and printed them as clicks, which is how a
 * vendor was told "28 clicks a week, 127 total" on 27 December when those were
 * link loads with bots and our own tests in them.
 *
 * Rows must be ordered oldest first: the caps count the first N of a day.
 */
export function filterRealClicks<T extends ClickRow>(rows: T[]): T[] {
  const perAddressPerDay = new Map<string, number>()
  const perAddressPagePerDay = new Map<string, number>()
  const counted: T[] = []

  for (const row of rows) {
    const ip = (row.user_ip ?? '').trim()
    if (!ip) continue
    if (isCloudflareEdge(ip)) continue
    if (isLocalOrPrivate(ip)) continue
    if (isCrawler(row.user_agent)) continue

    // UTC day, so the caps do not move with the reader's timezone.
    const day = row.created_at.slice(0, 10)
    const pageKey = `${ip}|${day}|${row.tool_slug ?? ''}`
    const onPage = perAddressPagePerDay.get(pageKey) ?? 0
    if (onPage >= MAX_CLICKS_PER_ADDRESS_PER_PAGE_PER_DAY) continue
    const key = `${ip}|${day}`
    const seen = perAddressPerDay.get(key) ?? 0
    if (seen >= MAX_CLICKS_PER_ADDRESS_PER_DAY) continue
    perAddressPagePerDay.set(pageKey, onPage + 1)
    perAddressPerDay.set(key, seen + 1)
    counted.push(row)
  }
  return counted
}

/**
 * Read every stored click, apply the rules above, and return the counts.
 * PostgREST cannot express a CIDR test or a per-day cap, so the rows are read
 * in pages and filtered here. Bounded so a busy year cannot stall the panel.
 */
export async function countRealClicks(client: Client, now: Date = new Date()): Promise<RealClickStats> {
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1)
  const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000)

  const rows: ClickRow[] = []

  for (let from = 0; from < MAX_ROWS; from += PAGE_SIZE) {
    const { data, error } = await withRetry(
      async () =>
        await client
          .from('affiliate_clicks')
          .select('user_ip, user_agent, created_at, tool_slug')
          // Failed redirects are stored here too, with a null tool_id; they are not clicks.
          .not('tool_id', 'is', null)
          .order('created_at', { ascending: true })
          .range(from, from + PAGE_SIZE - 1)
    )

    if (error) throw error

    const page = (data ?? []) as ClickRow[]
    rows.push(...page)
    if (page.length < PAGE_SIZE) break
  }

  const counted = filterRealClicks(rows)

  const addresses = new Set<string>()
  let total = 0
  let thisMonth = 0
  let last7Days = 0
  const monthByTool = new Map<string, number>()

  for (const row of counted) {
    const at = new Date(row.created_at)
    total += 1
    addresses.add((row.user_ip ?? '').trim())
    if (at >= startOfMonth) {
      thisMonth += 1
      const slug = row.tool_slug || 'unknown'
      monthByTool.set(slug, (monthByTool.get(slug) ?? 0) + 1)
    }
    if (at >= sevenDaysAgo) last7Days += 1
  }

  const topToolsThisMonth = [...monthByTool.entries()]
    .map(([slug, count]) => ({ slug, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 3)

  return { total, thisMonth, last7Days, addresses: addresses.size, topToolsThisMonth, scannedRows: rows.length }
}

/** Shown under the card so nobody has to ask what the number means. */
export const REAL_CLICK_DEFINITION =
  'Clicks we can defend: crawlers, curl, Cloudflare edge addresses, more than 3 clicks on one page from one address in a day, and bursts over 25 from one address in a day are left out. A shared address does not disqualify a reader, so this is a floor, not a count.'
