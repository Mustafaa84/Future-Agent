// Rates for the automation cost calculator.
//
// Everything here is read from a published vendor page and carries the date it
// was read. The dollar rows come from the site's own price index
// (data/price-index/<month>.json) so the calculator cannot drift from the page
// that publishes the same numbers. n8n Cloud is carried separately because its
// page now prices in euros, bills annually only, and no longer publishes a
// month-to-month rate - the index still holds a dollar reading from 28 December
// 2026 and that row is stale.

export type Currency = 'USD' | 'EUR'

export type Plan = {
  vendor: string
  plan: string
  currency: Currency
  /** Monthly price in `currency`. For annual billing this is the per-month figure. */
  monthly: number
  billing: 'annual' | 'monthly'
  /** What the plan includes, in the vendor's own unit. */
  allowance: number
  unit: 'credits' | 'tasks' | 'executions'
  sourceUrl: string
  readOn: string
  /** Tracked outbound route for this vendor, when the site has one. */
  goPath?: string
}

/** One module action in a Make scenario burns one credit. */
export const MAKE_UNITS_PER_RUN = (steps: number) => steps
/** One task per successful action; the trigger is free. */
export const ZAPIER_UNITS_PER_RUN = (steps: number) => steps
/** n8n bills one execution per workflow run, whatever the number of steps. */
export const N8N_UNITS_PER_RUN = (_steps: number) => 1

// The calculator's job is to send a reader who is ready to buy to the vendor.
// Every other page on the site does that through /go/<tool>, which is what the
// click is logged against; a direct vendor link here earned nothing. The source
// URL still shows as the citation, the href goes through the tracked route.
export function goPathFor(vendor: string): string | undefined {
  if (/^make\b/i.test(vendor)) return '/go/make-com'
  if (/^zapier\b/i.test(vendor)) return '/go/zapier'
  if (/^n8n\b/i.test(vendor)) return '/go/n8n'
  return undefined
}

export const N8N_CLOUD: Plan[] = [
  { vendor: 'n8n Cloud', plan: 'Starter', currency: 'EUR', monthly: 20, billing: 'annual', allowance: 2500, unit: 'executions', sourceUrl: 'https://n8n.io/pricing/', readOn: '2026-12-31' },
  { vendor: 'n8n Cloud', plan: 'Pro', currency: 'EUR', monthly: 50, billing: 'annual', allowance: 10000, unit: 'executions', sourceUrl: 'https://n8n.io/pricing/', readOn: '2026-12-31' },
  { vendor: 'n8n Cloud', plan: 'Business', currency: 'EUR', monthly: 667, billing: 'annual', allowance: 40000, unit: 'executions', sourceUrl: 'https://n8n.io/pricing/', readOn: '2026-12-31' },
]

export type Result = {
  vendor: string
  units: number
  working: string[]
  unit: string
  plan: string | null
  price: number | null
  currency: Currency
  billing: 'annual' | 'monthly'
  covers: boolean
  sourceUrl: string
  readOn: string
  /** Tracked outbound route, preferred over sourceUrl for the link itself. */
  goPath?: string
  note?: string
}

function cheapestCovering(plans: Plan[], units: number, billing: 'annual' | 'monthly'): Plan | null {
  const eligible = plans.filter((p) => p.billing === billing && p.allowance >= units)
  if (!eligible.length) return null
  return eligible.reduce((a, b) => (a.monthly <= b.monthly ? a : b))
}

function largest(plans: Plan[], billing: 'annual' | 'monthly'): Plan | null {
  const eligible = plans.filter((p) => p.billing === billing)
  if (!eligible.length) return null
  return eligible.reduce((a, b) => (a.allowance >= b.allowance ? a : b))
}

export function costFor(
  plans: Plan[],
  units: number,
  billing: 'annual' | 'monthly',
  working: string[],
): Result {
  const fit = cheapestCovering(plans, units, billing)
  if (fit) {
    return {
      vendor: fit.vendor,
      units,
      working: [
        ...working,
        `the smallest ${fit.vendor} plan that covers ${units.toLocaleString('en-US')} ${fit.unit} is ${fit.plan}: ${fit.allowance.toLocaleString('en-US')} ${fit.unit} included`,
      ],
      unit: fit.unit,
      plan: fit.plan,
      price: fit.monthly,
      currency: fit.currency,
      billing,
      covers: true,
      sourceUrl: fit.sourceUrl,
      readOn: fit.readOn,
      goPath: fit.goPath ?? goPathFor(fit.vendor),
    }
  }
  const top = largest(plans, billing)
  return {
    vendor: plans[0]?.vendor ?? 'unknown',
    units,
    working: [
      ...working,
      top
        ? `the largest plan we have recorded is ${top.plan} at ${top.allowance.toLocaleString('en-US')} ${top.unit}, which does not cover ${units.toLocaleString('en-US')}`
        : 'no plan is recorded for this billing period',
    ],
    unit: plans[0]?.unit ?? 'units',
    plan: top ? top.plan : null,
    price: null,
    currency: top ? top.currency : plans[0]?.currency ?? 'USD',
    billing,
    covers: false,
    sourceUrl: top ? top.sourceUrl : '',
    readOn: top ? top.readOn : '',
    goPath: top ? top.goPath ?? goPathFor(top.vendor) : goPathFor(plans[0]?.vendor ?? ''),
    note: 'we hold no recorded rate at this volume: the vendor may publish a larger plan or an overage price, and this calculator will not guess either',
  }
}
