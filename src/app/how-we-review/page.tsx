import type { Metadata } from 'next'
import Link from 'next/link'

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://futureagent.net'

export const metadata: Metadata = {
  title: 'How we review | Future Agent',
  description:
    'Future Agent is written by one person, not a lab. Here is exactly what that means for what you read here.',
  alternates: {
    canonical: `${siteUrl}/how-we-review`,
  },
  openGraph: {
    title: 'How we review | Future Agent',
    description:
      'Future Agent is written by one person, not a lab. Here is exactly what that means for what you read here.',
    url: `${siteUrl}/how-we-review`,
    siteName: 'Future Agent',
    images: [
      {
        url: `${siteUrl}/og-image.jpg`,
        width: 1200,
        height: 630,
        alt: 'Future Agent - how we review AI tools',
      },
    ],
    locale: 'en_US',
    type: 'website',
  },
}

const sections = [
  {
    heading: 'What we do',
    body: "For every tool on this site we read the vendor's own pages: pricing, documentation, plan limits and published policies. Every figure in a review traces back to the vendor page it was read from. Where the vendor dates a price change, the review carries that date, because these numbers move. Every published figure carries its source and the date it was read. A figure we took by eye, from a page that hides it behind a selector or a slider, is marked as read by eye with that date, and any arithmetic of ours is labelled as ours. If a figure cannot be pointed at a source, it is left out rather than published unverified. Where we have run the tool ourselves, the review says so and says what we ran. Prices are the US list unless a page says otherwise. Some vendors price by country, so a reader outside the US may see a lower local price than the figure we print.",
  },
  {
    heading: 'What we do not do',
    body: 'We do not claim a hands-on trial for every tool. Most reviews here are desk research against the vendor\'s own pages, and they say so. Where there is no note saying we ran it, treat the review as desk research, because that is what it is.',
  },
  {
    heading: 'How rankings work',
    body: 'No vendor pays for a position, a score or a verdict. Where a tool is the wrong buy for a reader, the review says so even when that tool pays us. Commissions come from affiliate links, which are disclosed on every page that carries them.',
  },
]

const steps = [
  {
    title: 'Discovery',
    desc: 'Finding tools worth covering, and checking they are still current.',
  },
  {
    title: 'Verification',
    desc: "Reading the vendor's own pricing page, docs, plan limits and policies.",
  },
  {
    title: 'ROI Analysis',
    desc: 'Working the numbers at the volume a reader would actually use.',
  },
  {
    title: 'Verdict',
    desc: 'A plain answer on who should buy it, and who should not.',
  },
]

export default function HowWeReviewPage() {
  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-950 to-slate-900">
      <div className="mx-auto max-w-3xl px-4 py-20">
        <h1 className="text-4xl md:text-5xl font-black text-white mb-6 tracking-tight">
          How we review
        </h1>
        <p className="text-lg text-slate-300 leading-relaxed mb-12">
          Future Agent is written by one person, not a lab. Here is exactly what
          that means for what you read here.
        </p>

        <section className="mb-14">
          <h2 className="text-2xl font-bold text-white mb-6">
            Evaluation Process
          </h2>
          <ol className="space-y-6">
            {steps.map((step, i) => (
              <li key={step.title} className="flex gap-5">
                <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-700 bg-slate-900 text-[11px] font-black text-cyan-400">
                  {String(i + 1).padStart(2, '0')}
                </span>
                <div>
                  <h3 className="text-base font-bold text-white mb-1">
                    {step.title}
                  </h3>
                  <p className="text-sm leading-relaxed text-slate-400">
                    {step.desc}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        <div className="space-y-10">
          {sections.map((section) => (
            <section key={section.heading}>
              <h2 className="text-2xl font-bold text-white mb-3">
                {section.heading}
              </h2>
              <p className="text-slate-400 leading-relaxed">{section.body}</p>
            </section>
          ))}

          <section>
            <h2 className="text-2xl font-bold text-white mb-3">The counted record</h2>
            <p className="text-slate-400 leading-relaxed">
              Every page that quotes a figure carries a block stating what was
              checked for it: how many figures, how many source pages they came
              from, when each was last read, and whether any of it came from using
              the product. The totals behind those blocks, and the definitions they
              count by, are on{' '}
              <Link
                href="/how-we-check"
                className="text-cyan-400 hover:text-cyan-300 transition-colors"
              >
                how we check a figure
              </Link>
              .
            </p>
          </section>

          <section>
            <h2 className="text-2xl font-bold text-white mb-3">Corrections</h2>
            <p className="text-slate-400 leading-relaxed">
              Prices, limits and features change. If something here is out of
              date or wrong, tell us through the{' '}
              <Link
                href="/contact"
                className="text-cyan-400 hover:text-cyan-300 transition-colors"
              >
                contact page
              </Link>{' '}
              and we will correct it and date the change.
            </p>
          </section>
        </div>

        <div className="mt-14 flex flex-wrap gap-4">
          <Link
            href="/tools"
            className="rounded-2xl bg-gradient-to-r from-cyan-600 to-cyan-400 px-6 py-3 text-sm font-bold text-white transition-all hover:from-cyan-500 hover:to-cyan-300"
          >
            Browse the directory
          </Link>
          <Link
            href="/contact"
            className="rounded-2xl border border-slate-700 px-6 py-3 text-sm font-bold text-slate-200 transition-all hover:bg-slate-800"
          >
            Send a correction
          </Link>
        </div>
      </div>
    </div>
  )
}
