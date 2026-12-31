import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { LICENCE, LICENCE_URL, anchorFor, datasetSchema, getMonth, humanDate, listMonths, money, monthLabel, units } from '@/lib/price-index'
import { socialMetadata } from '@/lib/seo/social'
import JsonLd from '@/components/SEO/JsonLd'
import { MONTH_NOTES } from '../notes'

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://futureagent.net'

export function generateStaticParams() {
  return listMonths().map((m) => ({ month: m.month }))
}

export async function generateMetadata({ params }: { params: Promise<{ month: string }> }): Promise<Metadata> {
  const { month } = await params
  const data = getMonth(month)
  if (!data) return {}
  const title = `AI tool pricing, ${monthLabel(data.month)}: what each vendor charged as of ${humanDate(data.asOf)}`
  const description = `${data.rows.length} plans from ${new Set(data.rows.map((r) => r.vendor)).size} vendors, each read from the vendor's own page on the date shown. Frozen entry: it does not change after publication.`
  return {
    title,
    description,
    ...socialMetadata({
      title,
      description,
      path: `/ai-tool-pricing-index/${data.month}`,
      // A dated snapshot deserves a dated card, so this route uses the
      // generated opengraph-image instead of the site default.
      image: {
        url: `/ai-tool-pricing-index/${data.month}/opengraph-image`,
        width: 1200,
        height: 630,
        alt: `AI tool pricing, ${monthLabel(data.month)}: a frozen snapshot as of ${humanDate(data.asOf)}`,
      },
    }),
  }
}

export default async function PriceIndexMonthPage({ params }: { params: Promise<{ month: string }> }) {
  const { month } = await params
  const data = getMonth(month)
  if (!data) notFound()

  const dataset = datasetSchema({
    name: `AI tool pricing, ${monthLabel(data.month)}`,
    description: `${data.rows.length} plans from ${new Set(data.rows.map((r) => r.vendor)).size} vendors, each figure read from the vendor's own page and dated. A frozen monthly snapshot: it does not change after publication.`,
    url: `${siteUrl}/ai-tool-pricing-index/${data.month}`,
    months: [data.month],
    asOf: data.asOf,
    distributions: [
      { contentUrl: `${siteUrl}/ai-tool-pricing-index/${data.month}/download.csv`, encodingFormat: 'text/csv' },
      { contentUrl: `${siteUrl}/ai-tool-pricing-index/${data.month}/download.json`, encodingFormat: 'application/json' },
    ],
    isPartOf: `${siteUrl}/ai-tool-pricing-index`,
  })

  return (
    <div className="min-h-screen bg-slate-950 text-slate-200">
      <JsonLd data={dataset} />
      <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6 lg:px-8">
        <p className="text-sm text-slate-400">
          <Link href="/ai-tool-pricing-index" className="underline decoration-slate-600 underline-offset-2">
            AI tool pricing index
          </Link>{' '}
          / {monthLabel(data.month)}
        </p>
        <h1 className="mt-2 text-3xl font-black text-white sm:text-4xl">AI tool pricing, {monthLabel(data.month)}</h1>
        <p className="mt-3 max-w-2xl text-slate-400">
          As of {humanDate(data.asOf)}. This entry is frozen: the figures below are what the vendors printed on the
          dates shown and they do not change after publication. Licence{' '}
          <a href={LICENCE_URL} className="underline" rel="license noopener" target="_blank">
            {LICENCE}
          </a>
          .
        </p>

        {MONTH_NOTES[data.month] && (
          <div className="mt-5 rounded-xl border border-amber-900/60 bg-amber-950/20 p-4">
            <p className="text-xs font-bold uppercase tracking-widest text-amber-300">
              Note added {humanDate(MONTH_NOTES[data.month].on)}
            </p>
            <p className="mt-1 text-sm text-amber-100/90">
              {MONTH_NOTES[data.month].body}{' '}
              <Link href={MONTH_NOTES[data.month].link.href} className="underline decoration-amber-500/60 underline-offset-2">
                {MONTH_NOTES[data.month].link.label}
              </Link>
              .
            </p>
          </div>
        )}

        <div className="mt-8 space-y-6">
          {data.rows.map((row) => {
            const id = anchorFor(row)
            return (
              <section key={id} id={id} className="scroll-mt-24 rounded-xl border border-slate-800 bg-slate-900/40 p-5">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h2 className="text-lg font-bold text-white">
                    {row.vendor} · {row.plan}
                  </h2>
                  <p className="text-sm text-slate-400">
                    {row.billingPeriod} billing · read {row.readOn}
                  </p>
                </div>

                <dl className="mt-4 grid grid-cols-1 gap-x-8 gap-y-3 sm:grid-cols-2">
                  <div>
                    <dt className="text-xs font-bold uppercase tracking-widest text-slate-500">Headline price</dt>
                    <dd className="text-sm text-slate-200">{money(row.headlinePrice)}</dd>
                  </div>
                  <div>
                    <dt className="text-xs font-bold uppercase tracking-widest text-slate-500">Per month, billed annually</dt>
                    <dd className="text-sm text-slate-200">{money(row.annualMonthlyPrice)}</dd>
                  </div>
                  <div>
                    <dt className="text-xs font-bold uppercase tracking-widest text-slate-500">Included</dt>
                    <dd className="text-sm text-slate-200">{units(row)}</dd>
                  </div>
                  <div>
                    <dt className="text-xs font-bold uppercase tracking-widest text-slate-500">Currency view</dt>
                    <dd className="text-sm text-slate-200">{row.currencyView}</dd>
                  </div>
                  <div className="sm:col-span-2">
                    <dt className="text-xs font-bold uppercase tracking-widest text-slate-500">What counts as one {row.unit.replace(/s$/, '')}</dt>
                    <dd className="text-sm text-slate-300">{row.unitDefinition}</dd>
                  </div>
                  <div className="sm:col-span-2">
                    <dt className="text-xs font-bold uppercase tracking-widest text-slate-500">Overage</dt>
                    <dd className="text-sm text-slate-300">{row.overage}</dd>
                  </div>
                  <div className="sm:col-span-2">
                    <dt className="text-xs font-bold uppercase tracking-widest text-slate-500">
                      Effective price at {row.effectivePrice.workload}
                    </dt>
                    <dd className="text-sm text-slate-200">
                      {money(row.effectivePrice.amount)}
                      {row.effectivePrice.planThatCovers ? (
                        <span className="text-slate-400"> — the {row.effectivePrice.planThatCovers} plan covers it</span>
                      ) : null}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs font-bold uppercase tracking-widest text-slate-500">Free tier</dt>
                    <dd className="text-sm text-slate-200">
                      {row.freeTier.size > 0 ? `${row.freeTier.size.toLocaleString('en-US')} ${row.freeTier.unit}` : 'None'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs font-bold uppercase tracking-widest text-slate-500">Source</dt>
                    <dd className="text-sm">
                      <a href={row.sourceUrl} className="underline decoration-slate-600 underline-offset-2" target="_blank" rel="noopener noreferrer">
                        {row.sourceUrl.replace(/^https?:\/\//, '')}
                      </a>
                    </dd>
                  </div>
                  {row.notes ? (
                    <div className="sm:col-span-2">
                      <dt className="text-xs font-bold uppercase tracking-widest text-slate-500">Note</dt>
                      <dd className="text-sm text-slate-400">{row.notes}</dd>
                    </div>
                  ) : null}
                </dl>
              </section>
            )
          })}
        </div>

        <p className="mt-8 text-sm text-slate-400">
          Download this entry as{' '}
          <a href={`/ai-tool-pricing-index/${data.month}/download.json`} className="underline" download>
            JSON
          </a>{' '}
          or{' '}
          <a href={`/ai-tool-pricing-index/${data.month}/download.csv`} className="underline" download>
            CSV
          </a>
          . Both carry the licence and the as-of date inside the file.
        </p>
      </div>
    </div>
  )
}
