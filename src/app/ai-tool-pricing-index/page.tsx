import type { Metadata } from 'next'
import Link from 'next/link'
import ScrollableTable from '@/components/ScrollableTable'
import { socialMetadata } from '@/lib/seo/social'
import JsonLd from '@/components/SEO/JsonLd'
import {
  LICENCE,
  LICENCE_URL,
  METHOD,
  anchorFor,
  humanDate,
  latestMonth,
  listMonths,
  money,
  monthLabel,
  units,
  datasetSchema,
} from '@/lib/price-index'

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://futureagent.net'

const HUB_TITLE = 'AI tool pricing index: every price, with the date we read it'
const HUB_DESCRIPTION =
  "What Zapier, Make, n8n, Activepieces, Pabbly and Power Automate charge, read from each vendor's own page, with the date of every reading and a frozen monthly record of what changed."

export const metadata: Metadata = {
  title: HUB_TITLE,
  description: HUB_DESCRIPTION,
  ...socialMetadata({ title: HUB_TITLE, description: HUB_DESCRIPTION, path: '/ai-tool-pricing-index' }),
}

export default function PriceIndexPage() {
  const months = listMonths()
  const current = months[0] || null

  const dataset = current
    ? datasetSchema({
        name: 'AI tool pricing index',
        description:
          'What the major automation and AI tools charge, one row per vendor plan, every figure read from the vendor\'s own page and dated, published as a frozen monthly record.',
        url: `${siteUrl}/ai-tool-pricing-index`,
        months: months.map((m) => m.month),
        asOf: current.asOf,
        distributions: [
          { contentUrl: `${siteUrl}/ai-tool-pricing-index/${current.month}/download.csv`, encodingFormat: 'text/csv' },
          { contentUrl: `${siteUrl}/ai-tool-pricing-index/${current.month}/download.json`, encodingFormat: 'application/json' },
        ],
      })
    : null

  return (
    <div className="min-h-screen bg-slate-950 text-slate-200">
      {dataset ? <JsonLd data={dataset} /> : null}
      <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6 lg:px-8">
        <h1 className="text-3xl font-black text-white sm:text-4xl">AI tool pricing index</h1>
        <p className="mt-3 max-w-3xl text-slate-400">
          Every price on this page was read from the vendor&apos;s own pricing page on the date shown. It is a record,
          not an estimate: no averages, no surveys, no quotes. Quote a number from here and you can point at the page
          it came from.
        </p>

        {current ? (
          <>
            <div className="mt-6 flex flex-wrap items-baseline gap-x-6 gap-y-2 rounded-xl border border-slate-800 bg-slate-900/50 p-4">
              <p className="text-sm text-slate-300">
                <span className="font-bold text-white">As of {humanDate(current.asOf)}</span> · {current.rows.length}{' '}
                plans from {new Set(current.rows.map((r) => r.vendor)).size} vendors
              </p>
              <p className="text-sm text-slate-400">
                Licence:{' '}
                <a href={LICENCE_URL} className="underline" rel="license noopener" target="_blank">
                  {LICENCE}
                </a>{' '}
                — cite it, link it, no need to ask
              </p>
            </div>

            <div className="mt-8">
              <ScrollableTable hint="Swipe to see the price columns">
                <table className="w-full min-w-[640px] border-collapse">
                  <thead>
                    <tr className="border-b border-slate-700 text-left text-xs font-black uppercase tracking-widest text-slate-400">
                      <th className="p-3">Vendor</th>
                      <th className="p-3">Plan</th>
                      <th className="p-3"><span className="hidden sm:inline">Headline </span>Price</th>
                      <th className="p-3">Per month, billed annually</th>
                      <th className="p-3">Unit</th>
                      <th className="p-3">Read</th>
                    </tr>
                  </thead>
                  <tbody>
                    {current.rows.map((row) => (
                      <tr key={anchorFor(row)} className="border-b border-slate-800/60">
                        <td className="p-3 text-sm font-semibold text-slate-200">{row.vendor}</td>
                        <td className="p-3 text-sm text-slate-300">
                          <Link
                            href={`/ai-tool-pricing-index/${current.month}#${anchorFor(row)}`}
                            className="underline decoration-slate-600 underline-offset-2 hover:text-white"
                          >
                            {row.plan}
                          </Link>
                          {row.billingPeriod !== 'both' ? (
                            <span className="ml-2 text-xs text-slate-500">({row.billingPeriod})</span>
                          ) : null}
                        </td>
                        <td className="p-3 text-sm tabular-nums text-slate-200">{money(row.headlinePrice)}</td>
                        <td className="p-3 text-sm tabular-nums text-slate-300">{money(row.annualMonthlyPrice)}</td>
                        <td className="p-3 text-sm text-slate-300">{units(row)}</td>
                        <td className="whitespace-nowrap p-3 text-sm tabular-nums text-slate-400">{row.readOn}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </ScrollableTable>
              <p className="mt-3 text-xs text-slate-500">
                This index covers published per-month prices. Enterprise tiers are quoted per contract and are not
                listed, because a row whose price is &ldquo;contact sales&rdquo; cannot be compared.
              </p>
            </div>

            <section className="mt-10 rounded-xl border border-slate-800 bg-slate-900/40 p-5">
              <h2 className="text-lg font-bold text-white">Cite this</h2>
              <p className="mt-2 text-sm text-slate-300">
                Suggested attribution, with the date built in so a reader can tell how current it is:
              </p>
              <blockquote className="mt-3 border-l-2 border-slate-600 pl-4 text-sm italic text-slate-300">
                Future Agent, <em>AI tool pricing index</em>, as of {humanDate(current.asOf)},{' '}
                {siteUrl}/ai-tool-pricing-index ({LICENCE})
              </blockquote>
              <p className="mt-3 text-sm text-slate-400">
                Download the table as{' '}
                <a href={`/ai-tool-pricing-index/${current.month}/download.json`} className="underline" download>
                  JSON
                </a>{' '}
                or{' '}
                <a href={`/ai-tool-pricing-index/${current.month}/download.csv`} className="underline" download>
                  CSV
                </a>
                . Both carry the licence and the as-of date inside the file.
              </p>
            </section>

            <section className="mt-10">
              <h2 className="text-lg font-bold text-white">Method</h2>
              <p className="mt-2 max-w-3xl text-sm text-slate-400">{METHOD}</p>
            </section>
          </>
        ) : (
          <p className="mt-8 text-slate-400">The first monthly entry is being prepared.</p>
        )}

        {months.length > 0 ? (
          <section className="mt-10">
            <h2 className="text-lg font-bold text-white">Monthly entries</h2>
            <p className="mt-2 text-sm text-slate-400">
              Each month is frozen when it is published: the numbers never change afterwards, so a link to one stays
              true to what it said.
            </p>
            <ul className="mt-3 space-y-2">
              {months.map((m) => (
                <li key={m.month}>
                  <Link
                    href={`/ai-tool-pricing-index/${m.month}`}
                    className="text-sm text-slate-300 underline decoration-slate-600 underline-offset-2 hover:text-white"
                  >
                    {monthLabel(m.month)}
                  </Link>
                  <span className="ml-2 text-xs text-slate-500">
                    as of {humanDate(m.asOf)} · {m.rows.length} plans
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>
    </div>
  )
}
