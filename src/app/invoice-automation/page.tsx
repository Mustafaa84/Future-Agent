import type { Metadata } from 'next'
import Image from 'next/image'

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://futureagent.net'

const title = 'Invoice PDFs to a checked Google Sheet | Future Agent'
const description =
  'Send born-digital PDF invoices and get back a Google Sheet with one row per invoice, arithmetic checked. From $20, back in one to three days.'

export const metadata: Metadata = {
  title,
  description,
  alternates: {
    canonical: `${siteUrl}/invoice-automation`,
  },
  openGraph: {
    title,
    description,
    url: `${siteUrl}/invoice-automation`,
    siteName: 'Future Agent',
    images: [
      {
        url: `${siteUrl}/invoice-automation/01-pdf-in-row-out.png`,
        width: 1280,
        height: 769,
        alt: 'A PDF invoice on the left and the Google Sheet row it becomes on the right',
      },
    ],
    locale: 'en_US',
    type: 'website',
  },
}

const fields = [
  'vendor',
  'invoice number',
  'date',
  'currency',
  'line items',
  'subtotal',
  'discount',
  'tax',
  'total',
]

const steps = [
  {
    title: 'You send the PDFs',
    body: 'Attach them to one email. Two or three is a fine way to start.',
  },
  {
    title: 'I pull each invoice into a row and check its arithmetic',
    body: 'The line items against the subtotal, and subtotal plus tax minus discount against the total.',
  },
  {
    title: 'Rows that pass go into the sheet',
    body: 'Rows that fail are held back, with the figures that did not match written next to them.',
  },
]

const tiers = [
  {
    name: 'Up to 50 invoices',
    price: '$20',
    turnaround: 'one day',
    note: 'The smallest batch, for a month of bills from a handful of vendors.',
  },
  {
    name: 'Up to 250 invoices',
    price: '$50',
    turnaround: 'two days',
    note: 'The held-back list is worked by hand, so a run of bad totals does not stall the sheet.',
  },
  {
    name: 'Up to 100, scans included',
    price: '$95',
    turnaround: 'three days',
    note: 'Scanned pages are typed in and checked by hand. That is the work behind the smaller volume.',
  },
]

const notIncluded = [
  'Scanned or photographed invoices, outside the $95 tier',
  'European number formats, where 1.234,56 means one thousand two hundred and thirty four',
  'Credit notes',
  'Languages other than English',
  'Vendors that are not software, hosting or service companies',
  'More than one currency in a batch',
]

const figures = [
  {
    src: '/invoice-automation/01-pdf-in-row-out.png',
    alt: 'A PDF invoice from Northgate Hosting Ltd on the left, and on the right the Google Sheet with two rows written, one for Brightwater Studio Ltd and one for Northgate Hosting Ltd.',
    caption:
      'Two invoices in, two rows out. The PDF on the left becomes the row on the right.',
  },
  {
    src: '/invoice-automation/02-held-for-review.png',
    alt: 'A PDF invoice whose stated total is 868.00 while its subtotal and tax come to 888.00, and beside it a card reading Held for review with both figures shown.',
    caption:
      'A total that does not match is held back, with the figures that did not match written next to it.',
  },
  {
    src: '/invoice-automation/03-duplicate-refused.png',
    alt: 'The same Northgate Hosting invoice shown twice, with the second copy marked Already recorded, refused, and the tracker holding one row for it.',
    caption:
      'A copy of an invoice already recorded is refused, so the sheet keeps one row per invoice.',
  },
]

const mailto =
  'mailto:info@futureagent.net?subject=Invoice%20batch&body=Here%20are%20two%20or%20three%20of%20my%20invoices.%20Please%20tell%20me%20whether%20they%20are%20in%20scope%20and%20which%20tier%20fits.'

export default function InvoiceAutomationPage() {
  return (
    <main className="min-h-screen bg-slate-950">
      <div className="mx-auto max-w-3xl px-5 sm:px-6 py-16 sm:py-20 md:py-28">
        {/* Headline */}
        <header className="mb-16 sm:mb-20">
          <h1 className="text-3xl sm:text-4xl md:text-5xl font-bold tracking-tight text-white leading-tight">
            Send PDF invoices. Get back a Google Sheet with every row checked
          </h1>
          <p className="mt-5 text-lg sm:text-xl text-cyan-400">
            From $20, back in one to three days
          </p>
        </header>

        {/* The problem */}
        <section className="mb-16 sm:mb-20">
          <p className="text-lg sm:text-xl text-slate-300 leading-relaxed">
            Copying invoices into a spreadsheet is slow. A wrong total can sit
            there for months before anyone notices.
          </p>
        </section>

        {/* What you get */}
        <section className="mb-16 sm:mb-20">
          <h2 className="text-2xl sm:text-3xl font-bold text-white mb-6">
            What you get
          </h2>
          <p className="text-lg text-slate-300 leading-relaxed mb-6">
            One row per invoice, with these fields:
          </p>
          <ul className="flex flex-wrap gap-x-2 gap-y-2 mb-8">
            {fields.map((field) => (
              <li
                key={field}
                className="rounded-md border border-slate-800 px-3 py-1.5 text-sm text-slate-300"
              >
                {field}
              </li>
            ))}
          </ul>
          <p className="text-lg text-slate-300 leading-relaxed">
            A Google Sheet, not a folder of files. In scope: born-digital PDFs,
            English, one currency per batch, from software, hosting and service
            vendors.
          </p>
        </section>

        {/* How it works */}
        <section className="mb-16 sm:mb-20">
          <h2 className="text-2xl sm:text-3xl font-bold text-white mb-8">
            How it works
          </h2>
          <ol className="space-y-8">
            {steps.map((step, i) => (
              <li key={step.title} className="flex gap-5">
                <span className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-slate-800 text-sm font-bold text-cyan-400">
                  {i + 1}
                </span>
                <div>
                  <h3 className="text-lg font-bold text-white mb-1.5">
                    {step.title}
                  </h3>
                  <p className="text-slate-400 leading-relaxed">{step.body}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        {/* When the numbers do not add up */}
        <section className="mb-16 sm:mb-20">
          <h2 className="text-2xl sm:text-3xl font-bold text-white mb-6">
            When an invoice&apos;s own numbers do not add up
          </h2>
          <p className="text-lg text-slate-300 leading-relaxed">
            It is held back. Not corrected, and not guessed at. You get the
            invoice, the figure it states and the figure its own lines come to,
            and you decide what happens to it.
          </p>
        </section>

        {/* Duplicates */}
        <section className="mb-16 sm:mb-20">
          <h2 className="text-2xl sm:text-3xl font-bold text-white mb-6">
            Duplicates
          </h2>
          <p className="text-lg text-slate-300 leading-relaxed">
            A copy of an invoice already in the sheet is refused. The row is not
            added a second time, so a vendor who bills you twice by mistake does
            not double in your totals.
          </p>
        </section>

        {/* Evidence figures */}
        <section className="mb-16 sm:mb-20 space-y-12">
          {figures.map((figure, i) => (
            <figure key={figure.src}>
              <a
                href={figure.src}
                target="_blank"
                rel="noopener noreferrer"
                className="block overflow-hidden rounded-lg border border-slate-800"
                aria-label="Open this figure at full size"
              >
                <Image
                  src={figure.src}
                  alt={figure.alt}
                  width={1280}
                  height={769}
                  className="w-full h-auto"
                  sizes="(max-width: 768px) 100vw, 768px"
                  priority={i === 0}
                />
              </a>
              <figcaption className="mt-3 text-sm text-slate-400 leading-relaxed">
                {figure.caption}{' '}
                <span className="text-slate-500">
                  Sample invoices, generated for this demo.
                </span>{' '}
                <a
                  href={figure.src}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-cyan-400 hover:text-cyan-300 transition-colors"
                >
                  Open full size
                </a>
              </figcaption>
            </figure>
          ))}
        </section>

        {/* Prices */}
        <section className="mb-16 sm:mb-20">
          <h2 className="text-2xl sm:text-3xl font-bold text-white mb-8">
            Prices
          </h2>
          <div className="space-y-4">
            {tiers.map((tier) => (
              <div
                key={tier.name}
                className="rounded-lg border border-slate-800 p-5 sm:p-6"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2 mb-2">
                  <h3 className="text-lg font-bold text-white">{tier.name}</h3>
                  <p className="text-2xl font-bold text-white">{tier.price}</p>
                </div>
                <p className="text-sm text-cyan-400 mb-3">
                  Back in {tier.turnaround}
                </p>
                <p className="text-slate-400 leading-relaxed">{tier.note}</p>
              </div>
            ))}
          </div>
          <p className="mt-6 text-sm text-slate-400 leading-relaxed">
            US dollars, one batch. A batch is one set of invoices sent in one go.
          </p>
        </section>

        {/* What it does not do */}
        <section className="mb-16 sm:mb-20">
          <h2 className="text-2xl sm:text-3xl font-bold text-white mb-6">
            What it does not do
          </h2>
          <ul className="space-y-3">
            {notIncluded.map((item) => (
              <li
                key={item}
                className="flex gap-3 text-lg text-slate-300 leading-relaxed"
              >
                <span aria-hidden="true" className="text-slate-600">
                  &ndash;
                </span>
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </section>

        {/* Close */}
        <section className="border-t border-slate-800 pt-12 sm:pt-16">
          <h2 className="text-2xl sm:text-3xl font-bold text-white mb-5">
            Start with two or three of your own
          </h2>
          <p className="text-lg text-slate-300 leading-relaxed mb-8">
            Send two or three of your own invoices first and I will tell you
            whether they are in scope and which tier fits.
          </p>
          <a
            href={mailto}
            className="inline-flex items-center rounded-md bg-cyan-500 px-6 py-3.5 text-base font-bold text-slate-950 hover:bg-cyan-400 transition-colors"
          >
            Email two or three invoices
          </a>
          <p className="mt-5 text-slate-400">
            info@futureagent.net, with the invoices attached.
          </p>
        </section>
      </div>
    </main>
  )
}
