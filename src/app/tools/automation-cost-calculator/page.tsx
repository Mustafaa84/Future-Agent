import type { Metadata } from 'next'
import Link from 'next/link'
import JsonLd from '@/components/SEO/JsonLd'
import { socialMetadata } from '@/lib/seo/social'
import { latestMonth } from '@/lib/price-index'
import CostCalculator from './CostCalculator'
import { N8N_CLOUD, type Plan } from './rates'

const TITLE = 'Automation cost calculator: Make vs Zapier vs n8n (2026)'
const DESCRIPTION =
  'Put in your runs and steps and see what the same automation costs on Make, Zapier and n8n, each in its own unit and its own currency, with every rate dated and sourced.'
const SITE = process.env.NEXT_PUBLIC_SITE_URL || 'https://futureagent.net'
const PATH = '/tools/automation-cost-calculator'

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  ...socialMetadata({ title: TITLE, description: DESCRIPTION, path: '/tools/automation-cost-calculator' }),
}

function plansFromIndex(vendor: string): Plan[] {
  const month = latestMonth()
  if (!month) return []
  const plans: Plan[] = []
  for (const r of month.rows) {
    if (r.vendor !== vendor) continue
    if (r.unit === 'seats' || r.unit === 'bots') continue
    const row: Plan = {
      vendor: r.vendor,
      plan: r.plan,
      currency: 'USD',
      monthly: r.headlinePrice,
      billing: r.billingPeriod === 'monthly' ? 'monthly' : 'annual',
      allowance: r.unitSize,
      unit: r.unit === 'tasks' ? 'tasks' : 'credits',
      sourceUrl: r.sourceUrl,
      readOn: r.readOn,
    }
    plans.push(row)
    // A free plan costs the same whichever period you are on, so it is offered in both.
    if (r.headlinePrice === 0) plans.push({ ...row, billing: row.billing === 'annual' ? 'monthly' : 'annual' })
  }
  return plans
}

export default function Page() {
  const month = latestMonth()
  const make = plansFromIndex('Make')
  const zapier = plansFromIndex('Zapier')

  // No FAQ block: this page answers no questions in text. No Review or rating:
  // there is nothing here to rate. Only what is actually on the page.
  const breadcrumbs = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: SITE },
      { '@type': 'ListItem', position: 2, name: 'Tools', item: `${SITE}/tools` },
      { '@type': 'ListItem', position: 3, name: 'Automation Agents', item: `${SITE}/tools/category/automation-agents` },
      { '@type': 'ListItem', position: 4, name: 'Automation cost calculator', item: `${SITE}${PATH}` },
    ],
  }
  const application = {
    '@context': 'https://schema.org',
    '@type': 'WebApplication',
    name: 'Automation cost calculator',
    url: `${SITE}${PATH}`,
    applicationCategory: 'BusinessApplication',
    operatingSystem: 'Web',
    isAccessibleForFree: true,
    description: DESCRIPTION,
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
    publisher: { '@type': 'Organization', name: 'Future Agent', url: SITE },
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-200">
      <JsonLd data={breadcrumbs} />
      <JsonLd data={application} />
      <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6 lg:px-8">
        <p className="text-xs font-black uppercase tracking-widest text-sky-400">Cost calculator</p>
        <h1 className="mt-2 text-3xl font-black text-white sm:text-4xl">What will this automation actually cost?</h1>
        <p className="mt-3 max-w-3xl text-slate-400">
          Two numbers decide it: how many times the workflow runs a month, and how many steps each run takes. Put them
          in and the same job is priced on Make, Zapier and n8n - each in the unit that vendor actually bills, with the
          page each rate came from and the date it was read.
        </p>

        <div className="mt-8">
          <CostCalculator
            indexMonth={month?.month ?? '2026-12'}
            indexReadOn={month?.asOf ?? '2026-12-28'}
            makePlans={make}
            zapierPlans={zapier}
          />
        </div>

        <p className="mt-6 text-sm text-slate-300">
          The third workflow, the one that watches a number and keeps a readable history, is free:{' '}
          <Link
            className="font-semibold text-cyan-400 underline decoration-cyan-700 hover:text-cyan-300"
            href="/free/n8n-daily-watch"
          >
            the n8n workflow that watches something for you
          </Link>
          , at futureagent.net/free/n8n-daily-watch (an email address, and it joins the list).
        </p>

        <p className="mt-4 text-sm text-slate-300">
          This compares list prices. The automation we built on both platforms, with its run logs, traps and decision
          sheet, is a paid pack: $29 during launch against $39 regular, at{' '}
          <a
            className="font-semibold text-cyan-400 underline decoration-cyan-700 hover:text-cyan-300"
            href="https://payhip.com/b/6i4Sl"
            target="_blank"
            rel="noopener noreferrer"
          >
            payhip.com/b/6i4Sl
          </a>{' '}
          (price read 1 January 2027).
        </p>

        <div className="mt-10 space-y-3 text-sm text-slate-400">
          <p>
            n8n Cloud is carried separately from the price index because its page changed currency: it now prices in
            euros, bills annually only, and publishes no month-to-month rate. {N8N_CLOUD.length} plans are modelled.
          </p>
          <p>
            Not modelled here, on purpose: Power Automate prices seats and bots rather than runs, so it does not fit a
            runs-and-steps question, and self-hosted n8n has no per-run price at all - it costs a server. Both are
            covered on <Link className="underline decoration-slate-600 hover:text-slate-300" href="/blog/n8n-hosting-cost">the hosting page</Link>.
          </p>
        </div>
      </div>
    </div>
  )
}
