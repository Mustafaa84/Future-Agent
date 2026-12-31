import type { Metadata } from 'next'
import Link from 'next/link'
import { recordTotals } from '@/lib/review-record'
import { socialMetadata } from '@/lib/seo/social'

// The counted record behind every page: what we checked, how it is checked, and
// what the two data files hold. Every number on this page is a count over
// data/article-facts.json and data/source-ledger.json, computed at build time by
// src/lib/review-record.mjs. Nothing here is typed by hand, and a number we
// cannot count is not printed - which is why there is no rejection count: the
// records hold no such field.

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://futureagent.net'

const title = 'How we check a figure'
const description =
  'The counted record behind every page: how many figures were read from a vendor page, how many sources they came from, when each was last read, and what happens when a figure cannot be settled.'

export const metadata: Metadata = {
  title,
  description,
  ...socialMetadata({ title, description, path: '/how-we-check' }),
}

export default function HowWeCheckPage() {
  const t = recordTotals()

  const counts: { value: string; label: string }[] = [
    { value: String(t.entries), label: `sourced entries in the ledger, across ${t.pages} pages` },
    // "articles", not "published articles": 27 records have a post behind them,
    // and four of those posts are still drafts. The number that can be counted
    // from the files is how many articles exist, not how many are live.
    { value: String(t.claims), label: `claims recorded against ${t.articles} articles` },
    { value: String(t.verified), label: 'entries verified against the vendor page' },
    { value: String(t.scripted), label: 're-found on the page by a script' },
    { value: String(t.human), label: 'needed a person to read the page' },
    { value: String(t.byEye), label: 'read by eye only' },
  ]

  return (
    <div className="min-h-screen bg-slate-950 text-slate-200">
      <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6 lg:px-8">
        <h1 className="text-4xl font-black tracking-tight text-white sm:text-5xl">How we check a figure</h1>
        <p className="mt-5 text-lg leading-relaxed text-slate-400">
          Every page on this site that quotes a price, a limit or a model name carries a record of where each figure
          came from and the date it was read. This page explains what that record is, and prints the totals.
        </p>

        <section className="mt-12">
          <h2 className="text-2xl font-bold text-white">What a claim is</h2>
          <p className="mt-3 leading-relaxed text-slate-400">
            Anything a reader could check and find wrong: a price, a per-unit rate, a plan limit, a percentage, a
            licence term, a model name. A sentence with no such figure in it is not a claim by this definition, which
            is why the counts are smaller than the word counts of the pages they describe.
          </p>
        </section>

        <section className="mt-10">
          <h2 className="text-2xl font-bold text-white">What counts as sourced</h2>
          <p className="mt-3 leading-relaxed text-slate-400">
            The vendor&rsquo;s own page, with its URL and the date it was read, both held in the record. Where a figure
            depends on a toggle &mdash; a billing term, a currency, a region, a slider position &mdash; the record
            carries the toggle, not just the number, so the next reader reproduces the same view instead of landing in
            whichever state the page happened to open in.
          </p>
          <p className="mt-3 leading-relaxed text-slate-400">
            Where a figure is our arithmetic rather than a vendor&rsquo;s number &mdash; a five-seat total, a
            cost-per-minute from a published rate &mdash; the record names the inputs and both read dates, and the page
            labels it as ours. Those are counted separately from figures read off a page.
          </p>
        </section>

        <section className="mt-10">
          <h2 className="text-2xl font-bold text-white">When a figure cannot be settled</h2>
          <p className="mt-3 leading-relaxed text-slate-400">
            {t.unsettled === 0
              ? 'No entry is currently marked unsettled.'
              : `${t.unsettled} ${t.unsettled === 1 ? 'entry is' : 'entries are'} marked unsettled right now: the page was read and the figure could not be settled, and the entry says so rather than guessing.`}{' '}
            {t.fixed > 0
              ? `${t.fixed} ${t.fixed === 1 ? 'entry records a figure that was' : 'entries record figures that were'} wrong on a re-read and corrected, with the corrected value dated.`
              : ''}
          </p>
        </section>

        <section className="mt-10">
          <h2 className="text-2xl font-bold text-white">What we do not count</h2>
          <p className="mt-3 leading-relaxed text-slate-400">
            Removals. Neither record keeps a rejection count, so there is no honest number to print for claims that
            were dropped before publication, and we do not print one. What the record does hold is{' '}
            {t.refuted} {t.refuted === 1 ? 'entry recording a claim' : 'entries recording claims'} we checked and found
            untrue &mdash; another site&rsquo;s comparison table saying a vendor lacks a feature it has. They stay in the
            record so the same wrong claim is not written again.
          </p>
        </section>

        <section className="mt-10">
          <h2 className="text-2xl font-bold text-white">How each entry is checked</h2>
          <p className="mt-3 leading-relaxed text-slate-400">
            Three ways, recorded per entry, and they add up to the {t.entries}: {t.scripted} are re-found on the vendor
            page by a script that looks for the exact figure; {t.human} needed a person to read the page and judge it;
            and {t.byEye} were read by eye only, which is the weakest of the three and is labelled as such on the page.
            Separately, {t.clicked} of the {t.entries} were read through a recorded click, meaning a tab, a toggle or a
            slider was set before the figure was taken - that cuts across the three ways rather than sitting beside
            them, because a script can re-find a figure that only appears once the right tab is open.
          </p>
        </section>

        <section className="mt-10">
          <h2 className="text-2xl font-bold text-white">How often it is re-read</h2>
          <p className="mt-3 leading-relaxed text-slate-400">
            A sweep runs twice a week, on Mondays and Thursdays, and re-reads the entries marked as ones that move:
            prices, limits and model names. A figure that moved is corrected and the read date changes with it. A page
            whose figures are not marked as moving is not on that list, and the block on the page says how many of its
            figures are.
          </p>
        </section>

        <section className="mt-10">
          <h2 className="text-2xl font-bold text-white">Hands-on testing</h2>
          <p className="mt-3 leading-relaxed text-slate-400">
            Most of this site is desk research against vendor pages, and the block on each page says so: no hands-on
            trial is recorded for it. Where a page draws a conclusion that only using the product could settle, the
            page says that instead of guessing. The general method, including what we do not do, is on{' '}
            <Link href="/how-we-review" className="text-cyan-400 underline underline-offset-2 hover:text-cyan-300">
              how we review
            </Link>
            .
          </p>
        </section>

        <section className="mt-12 rounded-2xl border border-slate-800 bg-slate-900/40 p-6">
          <h2 className="text-sm font-black uppercase tracking-[0.2em] text-slate-500">The record, counted</h2>
          <dl className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            {counts.map((c) => (
              <div key={c.label}>
                <dt className="text-3xl font-black text-white">{c.value}</dt>
                <dd className="mt-1 text-sm leading-snug text-slate-400">{c.label}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-5 text-xs text-slate-500">
            Counted from data/article-facts.json and data/source-ledger.json when this page was built. A figure that
            cannot be counted from those two files is not printed here.{' '}
            {t.movedRecords > 0
              ? `${t.movedRecords} further records (${t.movedClaims} claims) describe reviews that now live on a tool page rather than an article; they are counted in that page's ledger entries, not here.`
              : ''}
          </p>
        </section>

        <p className="mt-12 text-sm text-slate-400">
          If a figure on a page is wrong, the record shows the date it was read and where it came from.{' '}
          <Link href="/contact" className="text-cyan-400 underline underline-offset-2 hover:text-cyan-300">
            Tell us
          </Link>{' '}
          and it is corrected and dated. The pricing index keeps the same discipline on its own pages:{' '}
          <Link
            href="/ai-tool-pricing-index"
            className="text-cyan-400 underline underline-offset-2 hover:text-cyan-300"
          >
            every entry frozen with its read date
          </Link>
          .
        </p>
      </div>
    </div>
  )
}
